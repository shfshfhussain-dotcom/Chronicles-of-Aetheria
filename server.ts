import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  createSeedServers,
  evaluateServerJoin,
  sanitizeServerPayload,
  toPublicServerInfo,
} from './src/game/serverLogic.ts';
import type { StoredRealmServer } from './src/game/serverLogic.ts';
import type { RealmServerInfo, RealmServerPayload, RealmServerPlayer } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const SERVERS_FILE = path.join(DATA_DIR, 'realm-servers.json');
const PORT = Number(process.env.PORT || 3000);

interface ClientSession {
  ws: WebSocket;
  clientId: string;
  serverId: string | null;
  player: RealmServerPlayer | null;
}

const servers = new Map<string, StoredRealmServer>();
const rooms = new Map<string, Map<string, RealmServerPlayer>>();
const sessions = new Set<ClientSession>();

function loadServersFromDisk(): void {
  try {
    if (fs.existsSync(SERVERS_FILE)) {
      const raw = fs.readFileSync(SERVERS_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as StoredRealmServer[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        for (const s of parsed) {
          servers.set(s.id, s);
          if (!rooms.has(s.id)) rooms.set(s.id, new Map());
        }
        return;
      }
    }
  } catch {
    // Fallback to seed servers if file unreadable
  }
  for (const s of createSeedServers()) {
    servers.set(s.id, s);
    rooms.set(s.id, new Map());
  }
  persistServersToDisk();
}

function persistServersToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(SERVERS_FILE, JSON.stringify(Array.from(servers.values()), null, 2), 'utf-8');
  } catch {
    // Ignore disk write failure in constrained environments
  }
}

function getPublicServerList(): RealmServerInfo[] {
  return Array.from(servers.values())
    .map((s) => {
      const liveMap = rooms.get(s.id);
      const livePlayers = liveMap ? Array.from(liveMap.values()) : [];
      return toPublicServerInfo(s, livePlayers);
    })
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'online' ? -1 : 1;
      if (a.canJoin !== b.canJoin) return a.canJoin ? -1 : 1;
      return b.currentPlayers - a.currentPlayers;
    });
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastServerList(): void {
  const list = getPublicServerList();
  const msg = JSON.stringify({ type: 'servers:list', servers: list });
  for (const sess of sessions) {
    if (sess.ws.readyState === WebSocket.OPEN) {
      sess.ws.send(msg);
    }
  }
}

function broadcastRoomPlayers(serverId: string): void {
  const room = rooms.get(serverId);
  const players = room ? Array.from(room.values()) : [];
  const msg = JSON.stringify({ type: 'room:players', serverId, players });
  for (const sess of sessions) {
    if (sess.serverId === serverId && sess.ws.readyState === WebSocket.OPEN) {
      sess.ws.send(msg);
    }
  }
}

function removeSessionFromRoom(sess: ClientSession): void {
  if (!sess.serverId) return;
  const prevId = sess.serverId;
  const room = rooms.get(prevId);
  if (room) {
    room.delete(sess.clientId);
  }
  sess.serverId = null;
  sess.player = null;
  broadcastRoomPlayers(prevId);
  broadcastServerList();
}

async function startServer(): Promise<void> {
  loadServersFromDisk();

  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, serverCount: servers.size, activeSockets: sessions.size });
  });

  app.get('/api/servers', (_req, res) => {
    res.json({ servers: getPublicServerList() });
  });

  app.post('/api/servers', (req, res) => {
    const body = (req.body || {}) as Partial<RealmServerPayload>;
    const checked = sanitizeServerPayload(body);
    if (!checked.ok) {
      res.status(400).json({ error: checked.error });
      return;
    }
    const now = new Date().toISOString();
    const id = `realm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const created: StoredRealmServer = {
      id,
      ...checked.record,
      reservedPlayers: 0,
      createdAt: now,
      updatedAt: now,
    };
    servers.set(id, created);
    rooms.set(id, new Map());
    persistServersToDisk();
    broadcastServerList();
    res.status(201).json({ server: toPublicServerInfo(created, []) });
  });

  app.patch('/api/servers/:id', (req, res) => {
    const { id } = req.params;
    const existing = servers.get(id);
    if (!existing) {
      res.status(404).json({ error: 'Realm server not found.' });
      return;
    }
    const body = (req.body || {}) as Partial<RealmServerPayload>;
    if (existing.ownerId === 'crown_registry') {
      res.status(403).json({ error: 'Official Crown servers cannot be edited directly. Duplicate it to create your own customizable realm.' });
      return;
    }
    if (body.ownerId && existing.ownerId !== body.ownerId) {
      res.status(403).json({ error: 'Only the realm creator can modify this server.' });
      return;
    }
    const checked = sanitizeServerPayload(body, existing);
    if (!checked.ok) {
      res.status(400).json({ error: checked.error });
      return;
    }
    const updated: StoredRealmServer = {
      ...existing,
      ...checked.record,
      updatedAt: new Date().toISOString(),
    };
    servers.set(id, updated);
    persistServersToDisk();

    if (updated.status === 'offline' || updated.accessMode === 'private') {
      for (const sess of sessions) {
        if (sess.serverId === id) {
          sendJson(sess.ws, {
            type: 'server:kicked',
            serverId: id,
            reason: updated.status === 'offline' ? 'Realm went offline.' : 'Realm was locked to private.',
          });
          removeSessionFromRoom(sess);
        }
      }
    }

    const livePlayers = Array.from(rooms.get(id)?.values() || []);
    broadcastServerList();
    res.json({ server: toPublicServerInfo(updated, livePlayers) });
  });

  app.post('/api/servers/:id/duplicate', (req, res) => {
    const source = servers.get(req.params.id);
    if (!source) {
      res.status(404).json({ error: 'Source server not found.' });
      return;
    }
    const body = (req.body || {}) as { ownerId?: string; ownerName?: string; name?: string };
    const now = new Date().toISOString();
    const id = `realm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const copyName = (typeof body.name === 'string' && body.name.trim()) || `${source.name.slice(0, 32)} (Custom)`;
    const created: StoredRealmServer = {
      ...source,
      id,
      name: copyName.slice(0, 42),
      ownerId: typeof body.ownerId === 'string' && body.ownerId.trim() ? body.ownerId.trim().slice(0, 64) : 'local',
      ownerName: typeof body.ownerName === 'string' && body.ownerName.trim() ? body.ownerName.trim().slice(0, 24) : 'Sovereign',
      status: 'online',
      accessMode: source.accessMode === 'private' ? 'public' : source.accessMode,
      password: null,
      reservedPlayers: 0,
      rules: { ...source.rules },
      createdAt: now,
      updatedAt: now,
    };
    servers.set(id, created);
    rooms.set(id, new Map());
    persistServersToDisk();
    broadcastServerList();
    res.status(201).json({ server: toPublicServerInfo(created, []) });
  });

  app.delete('/api/servers/:id', (req, res) => {
    const existing = servers.get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Realm server not found.' });
      return;
    }
    if (existing.ownerId === 'crown_registry') {
      res.status(403).json({ error: 'Official Crown servers cannot be deleted.' });
      return;
    }
    const reqOwner = typeof req.query.ownerId === 'string' ? req.query.ownerId : (req.body?.ownerId as string | undefined);
    if (reqOwner && existing.ownerId !== reqOwner) {
      res.status(403).json({ error: 'Only the realm creator can delete this server.' });
      return;
    }
    for (const sess of sessions) {
      if (sess.serverId === existing.id) {
        sendJson(sess.ws, { type: 'server:kicked', serverId: existing.id, reason: 'Realm was disbanded by host.' });
        removeSessionFromRoom(sess);
      }
    }
    servers.delete(existing.id);
    rooms.delete(existing.id);
    persistServersToDisk();
    broadcastServerList();
    res.json({ ok: true });
  });

  app.post('/api/servers/:id/verify-join', (req, res) => {
    const server = servers.get(req.params.id);
    if (!server) {
      res.status(404).json({ canJoin: false, reason: 'not_found', error: 'Realm server not found.' });
      return;
    }
    const liveCount = rooms.get(server.id)?.size || 0;
    const password = typeof req.body?.password === 'string' ? req.body.password : undefined;
    const result = evaluateServerJoin(server, liveCount, password);
    if (!result.canJoin) {
      const messages: Record<string, string> = {
        offline: 'This realm server is currently offline for maintenance.',
        private: 'This realm is locked as private.',
        full: 'This realm server has reached maximum player capacity.',
        invalid_password: 'Incorrect realm passcode.',
      };
      res.status(403).json({
        canJoin: false,
        reason: result.reason,
        error: messages[result.reason || 'offline'],
      });
      return;
    }
    const livePlayers = Array.from(rooms.get(server.id)?.values() || []);
    res.json({ canJoin: true, server: toPublicServerInfo(server, livePlayers) });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws) => {
    const sess: ClientSession = {
      ws,
      clientId: `sock_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      serverId: null,
      player: null,
    };
    sessions.add(sess);

    sendJson(ws, { type: 'servers:list', servers: getPublicServerList() });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          ts?: number;
          serverId?: string;
          password?: string;
          clientId?: string;
          player?: RealmServerPlayer;
        };

        if (msg.type === 'ping') {
          sendJson(ws, { type: 'pong', ts: msg.ts || Date.now() });
          return;
        }

        if (msg.type === 'server:join' && msg.serverId && msg.player) {
          const srv = servers.get(msg.serverId);
          if (!srv) {
            sendJson(ws, { type: 'server:join_error', error: 'Realm server no longer exists.' });
            return;
          }
          if (sess.serverId && sess.serverId !== srv.id) {
            removeSessionFromRoom(sess);
          }
          const room = rooms.get(srv.id) || new Map<string, RealmServerPlayer>();
          rooms.set(srv.id, room);

          const playerId = msg.player.clientId || sess.clientId;
          sess.clientId = playerId;

          const alreadyInRoom = room.has(playerId);
          if (!alreadyInRoom) {
            const evalRes = evaluateServerJoin(srv, room.size, msg.password);
            if (!evalRes.canJoin) {
              sendJson(ws, { type: 'server:join_error', reason: evalRes.reason, error: `Cannot join (${evalRes.reason}).` });
              return;
            }
          }

          const cleanPlayer: RealmServerPlayer = {
            ...msg.player,
            clientId: playerId,
            name: (msg.player.name || 'Traveler').slice(0, 24),
          };
          room.set(playerId, cleanPlayer);
          sess.serverId = srv.id;
          sess.player = cleanPlayer;

          const livePlayers = Array.from(room.values());
          sendJson(ws, {
            type: 'server:joined',
            server: toPublicServerInfo(srv, livePlayers),
          });
          broadcastRoomPlayers(srv.id);
          broadcastServerList();
          return;
        }

        if (msg.type === 'player:sync' && sess.serverId && msg.player) {
          const room = rooms.get(sess.serverId);
          if (room) {
            const cleanPlayer: RealmServerPlayer = {
              ...msg.player,
              clientId: sess.clientId,
              name: (msg.player.name || 'Traveler').slice(0, 24),
            };
            room.set(sess.clientId, cleanPlayer);
            sess.player = cleanPlayer;
            broadcastRoomPlayers(sess.serverId);
          }
          return;
        }

        if (msg.type === 'server:leave') {
          removeSessionFromRoom(sess);
        }
      } catch {
        // Ignore malformed websocket packets
      }
    });

    ws.on('close', () => {
      removeSessionFromRoom(sess);
      sessions.delete(sess);
    });
  });

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '/';
    if (reqUrl.startsWith('/ws')) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Chronicles of Aetheria server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
