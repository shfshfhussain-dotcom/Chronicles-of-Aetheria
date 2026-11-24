import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  evaluateServerJoin,
  filterRealUserServers,
  sanitizeServerPayload,
  toPublicServerInfo,
} from './src/game/serverLogic.ts';
import type { StoredRealmServer } from './src/game/serverLogic.ts';
import { COLISEUM_SPAWN_GATES } from './src/game/worlds.ts';
import {
  AGENT_RACE_PROFILES,
  computeAgentMaxHp,
  createWorldAgent,
} from './src/game/agentBrain.ts';
import type {
  AgentBrainMode,
  AgentRace,
  GameWorldId,
  PartyInvite,
  PartyMember,
  PartyRallyCoordination,
  PartyState,
  PvpKillfeedEntry,
  RealmServerInfo,
  RealmServerPayload,
  RealmServerPlayer,
  WorldAgentState,
} from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const SERVERS_FILE = path.join(DATA_DIR, 'realm-servers.json');
const AGENTS_FILE = path.join(DATA_DIR, 'world-agents.json');
const PORT = Number(process.env.PORT || 3000);
const TILE_SIZE_PX = 32;

interface ClientSession {
  ws: WebSocket;
  clientId: string;
  serverId: string | null;
  player: RealmServerPlayer | null;
}

const servers = new Map<string, StoredRealmServer>();
const rooms = new Map<string, Map<string, RealmServerPlayer>>();
const sessions = new Set<ClientSession>();
const parties = new Map<string, PartyState>();
const worldAgents = new Map<string, WorldAgentState>();

function loadServersFromDisk(): void {
  try {
    if (fs.existsSync(SERVERS_FILE)) {
      const raw = fs.readFileSync(SERVERS_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as StoredRealmServer[];
      if (Array.isArray(parsed)) {
        const realOnly = filterRealUserServers(parsed);
        for (const s of realOnly) {
          servers.set(s.id, s);
          if (!rooms.has(s.id)) rooms.set(s.id, new Map());
        }
        if (realOnly.length !== parsed.length) {
          persistServersToDisk();
        }
        return;
      }
    }
  } catch {
    // Empty user-hosted directory if file missing or unreadable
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

function loadAgentsFromDisk(): void {
  try {
    if (fs.existsSync(AGENTS_FILE)) {
      const raw = fs.readFileSync(AGENTS_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as WorldAgentState[];
      if (Array.isArray(parsed)) {
        for (const ag of parsed) {
          if (ag && typeof ag.id === 'string') {
            worldAgents.set(ag.id, {
              ...ag,
              hp: ag.hp > 0 ? ag.hp : ag.maxHp || computeAgentMaxHp(ag.level || 15, ag.race || 'human'),
              reviveTimer: 0,
            });
          }
        }
        return;
      }
    }
  } catch {
    // Initialize empty agents list if missing
  }
}

function persistAgentsToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(AGENTS_FILE, JSON.stringify(Array.from(worldAgents.values()), null, 2), 'utf-8');
  } catch {
    // Ignore disk write failure
  }
}

function broadcastAgents(): void {
  const list = Array.from(worldAgents.values());
  const msg = JSON.stringify({ type: 'agents:list', agents: list });
  for (const sess of sessions) {
    if (sess.ws.readyState === WebSocket.OPEN) {
      sess.ws.send(msg);
    }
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

function broadcastToRoom(serverId: string, payload: unknown): void {
  const msg = JSON.stringify(payload);
  for (const sess of sessions) {
    if (sess.serverId === serverId && sess.ws.readyState === WebSocket.OPEN) {
      sess.ws.send(msg);
    }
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
  broadcastToRoom(serverId, { type: 'room:players', serverId, players });
}

function broadcastToParty(partyId: string, payload: unknown): void {
  const party = parties.get(partyId);
  if (!party) return;
  const memberIds = new Set(party.members.map((m) => m.id));
  const msg = JSON.stringify(payload);
  for (const sess of sessions) {
    if (memberIds.has(sess.clientId) && sess.ws.readyState === WebSocket.OPEN) {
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
  loadAgentsFromDisk();

  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, serverCount: servers.size, activeSockets: sessions.size, agentCount: worldAgents.size });
  });

  app.get('/api/agents', (_req, res) => {
    res.json({ agents: Array.from(worldAgents.values()) });
  });

  app.post('/api/agents', (req, res) => {
    const body = (req.body || {}) as {
      name?: string;
      race?: AgentRace;
      brainMode?: AgentBrainMode;
      worldId?: GameWorldId;
      level?: number;
      x?: number;
      y?: number;
      guardOwnerId?: string | null;
      guardOwnerName?: string | null;
      createdBy?: string;
    };
    const race: AgentRace =
      body.race && body.race in AGENT_RACE_PROFILES ? body.race : 'human';
    const brainMode: AgentBrainMode =
      body.brainMode === 'pvp_hunt' || body.brainMode === 'mentor' ? body.brainMode : 'grind';
    const worldId: GameWorldId =
      body.worldId === 'inferno' ||
      body.worldId === 'abyss' ||
      body.worldId === 'celestial' ||
      body.worldId === 'chaos'
        ? body.worldId
        : 'mortal';

    const cleanGuardOwnerId =
      typeof body.guardOwnerId === 'string' && body.guardOwnerId.trim() ? body.guardOwnerId.trim() : null;
    if (cleanGuardOwnerId) {
      for (const existing of worldAgents.values()) {
        if (existing.guardOwnerId === cleanGuardOwnerId) {
          existing.guardOwnerId = null;
          existing.guardOwnerName = null;
          existing.combatState = existing.brainMode === 'mentor' ? 'teaching' : 'roaming';
        }
      }
    }

    const agent = createWorldAgent({
      name: body.name,
      race,
      brainMode,
      worldId,
      level: typeof body.level === 'number' ? body.level : 20,
      x: body.x,
      y: body.y,
      guardOwnerId: cleanGuardOwnerId,
      guardOwnerName: body.guardOwnerName,
      createdBy: body.createdBy,
    });
    worldAgents.set(agent.id, agent);
    persistAgentsToDisk();
    broadcastAgents();
    res.status(201).json({ agent });
  });

  app.patch('/api/agents/:id', (req, res) => {
    const existing = worldAgents.get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'World adventurer not found.' });
      return;
    }
    const body = (req.body || {}) as Partial<WorldAgentState>;
    const nextRace: AgentRace =
      body.race && body.race in AGENT_RACE_PROFILES ? body.race : existing.race;
    const nextLevel =
      typeof body.level === 'number' ? Math.max(1, Math.min(800, Math.round(body.level))) : existing.level;
    const nextMaxHp = computeAgentMaxHp(nextLevel, nextRace);
    const nextBrainMode: AgentBrainMode =
      body.brainMode === 'grind' || body.brainMode === 'pvp_hunt' || body.brainMode === 'mentor'
        ? body.brainMode
        : existing.brainMode;

    if (typeof body.guardOwnerId === 'string' && body.guardOwnerId.trim()) {
      for (const other of worldAgents.values()) {
        if (other.id !== existing.id && other.guardOwnerId === body.guardOwnerId.trim()) {
          other.guardOwnerId = null;
          other.guardOwnerName = null;
          other.combatState = other.brainMode === 'mentor' ? 'teaching' : 'roaming';
        }
      }
    }

    const nextGuardOwnerId = body.guardOwnerId !== undefined ? body.guardOwnerId : existing.guardOwnerId;
    const nextGuardOwnerName =
      body.guardOwnerName !== undefined ? body.guardOwnerName : existing.guardOwnerName;
    const nextX = typeof body.x === 'number' && Number.isFinite(body.x) ? body.x : existing.x;
    const nextY = typeof body.y === 'number' && Number.isFinite(body.y) ? body.y : existing.y;

    const updated: WorldAgentState = {
      ...existing,
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 22) : existing.name,
      race: nextRace,
      brainMode: nextBrainMode,
      worldId:
        body.worldId === 'mortal' ||
        body.worldId === 'inferno' ||
        body.worldId === 'abyss' ||
        body.worldId === 'celestial' ||
        body.worldId === 'chaos'
          ? body.worldId
          : existing.worldId,
      level: nextLevel,
      maxHp: nextMaxHp,
      hp: Math.min(nextMaxHp, typeof body.hp === 'number' ? Math.max(1, body.hp) : existing.hp),
      x: nextX,
      y: nextY,
      homeX: typeof body.x === 'number' ? nextX : existing.homeX,
      homeY: typeof body.y === 'number' ? nextY : existing.homeY,
      guardOwnerId: nextGuardOwnerId,
      guardOwnerName: nextGuardOwnerId ? nextGuardOwnerName : null,
      combatState: nextGuardOwnerId
        ? 'guarding'
        : nextBrainMode === 'mentor'
        ? 'teaching'
        : 'roaming',
      updatedAt: new Date().toISOString(),
    };
    worldAgents.set(updated.id, updated);
    persistAgentsToDisk();
    broadcastAgents();
    res.json({ agent: updated });
  });

  app.delete('/api/agents/:id', (req, res) => {
    if (!worldAgents.has(req.params.id)) {
      res.status(404).json({ error: 'World adventurer not found.' });
      return;
    }
    worldAgents.delete(req.params.id);
    persistAgentsToDisk();
    broadcastAgents();
    res.json({ ok: true });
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
    const cleanOwnerId = typeof body.ownerId === 'string' ? body.ownerId.trim().slice(0, 64) : '';
    if (!cleanOwnerId || cleanOwnerId === 'crown_registry' || cleanOwnerId === 'local') {
      res.status(401).json({ error: 'Please sign in with Google to clone and host a Realm Server.' });
      return;
    }
    const now = new Date().toISOString();
    const id = `realm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const copyName = (typeof body.name === 'string' && body.name.trim()) || `${source.name.slice(0, 32)} (Custom)`;
    const created: StoredRealmServer = {
      ...source,
      id,
      name: copyName.slice(0, 42),
      ownerId: cleanOwnerId,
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
    sendJson(ws, { type: 'agents:list', agents: Array.from(worldAgents.values()) });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          ts?: number;
          serverId?: string;
          password?: string;
          clientId?: string;
          player?: RealmServerPlayer;
          attack?: {
            x: number;
            y: number;
            facing: number;
            range: number;
            damage: number;
            isHeavy?: boolean;
            isAoE?: boolean;
            critChance?: number;
            critMult?: number;
            element?: string;
            weaponId?: string;
            isOwnerSkill?: 'justice' | 'nuke' | 'roar';
          };
          vfx?: {
            kind: string;
            x: number;
            y: number;
            angle: number;
            radius: number;
            color: string;
            color2: string;
            isHeavy?: boolean;
            label?: string;
          };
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

          // Place players at distinct cardinal Coliseum spawn gates when entering a PvP realm
          let spawnX = msg.player.x;
          let spawnY = msg.player.y;
          if (srv.rules.mode === 'pvp') {
            const gate = COLISEUM_SPAWN_GATES[room.size % COLISEUM_SPAWN_GATES.length];
            spawnX = gate.tx * TILE_SIZE_PX + 16;
            spawnY = gate.ty * TILE_SIZE_PX + 16;
          }

          const cleanPlayer: RealmServerPlayer = {
            ...msg.player,
            clientId: playerId,
            x: spawnX,
            y: spawnY,
            hp: msg.player.hp ?? 250,
            maxHp: msg.player.maxHp ?? 250,
            kills: msg.player.kills ?? 0,
            deaths: msg.player.deaths ?? 0,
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
            const existing = room.get(sess.clientId);
            const cleanPlayer: RealmServerPlayer = {
              ...msg.player,
              clientId: sess.clientId,
              kills: existing?.kills ?? msg.player.kills ?? 0,
              deaths: existing?.deaths ?? msg.player.deaths ?? 0,
              name: (msg.player.name || 'Traveler').slice(0, 24),
            };
            room.set(sess.clientId, cleanPlayer);
            sess.player = cleanPlayer;
            broadcastRoomPlayers(sess.serverId);
          }
          return;
        }

        if (msg.type === 'pvp:vfx' && sess.serverId && msg.vfx) {
          broadcastToRoom(sess.serverId, {
            type: 'pvp:vfx',
            senderId: sess.clientId,
            vfx: msg.vfx,
          });
          return;
        }

        if (msg.type === 'pvp:attack' && sess.serverId && msg.attack && sess.player) {
          const srv = servers.get(sess.serverId);
          const room = rooms.get(sess.serverId);
          const attacker = sess.player;
          const isOwnerAuth = Boolean(attacker.hasVoidPurpleAura && msg.attack.isOwnerSkill);
          if (!srv || !room || (!srv.rules.pvpEnabled && srv.rules.mode !== 'pvp' && !isOwnerAuth)) return;

          const atk = msg.attack;
          const maxRange = isOwnerAuth && atk.isOwnerSkill === 'nuke' ? 2400 : isOwnerAuth ? 420 : 260;
          const range = Math.min(maxRange, Math.max(24, Number(atk.range) || 54));
          const maxDmgCap = isOwnerAuth ? 999999 : 25000;
          const rawDmg = Math.max(1, Math.min(maxDmgCap, Number(atk.damage) || 25));

          for (const target of room.values()) {
            if (target.clientId === sess.clientId) continue;
            // Must be in the same world
            if ((target.worldId || 'mortal') !== (attacker.worldId || 'mortal')) continue;

            const dx = target.x - atk.x;
            const dy = target.y - atk.y;
            const dist = Math.hypot(dx, dy);
            if (dist > range + 16) continue;

            if (!atk.isAoE && dist > 26) {
              const targetAng = Math.atan2(dy, dx);
              const angDiff = Math.abs(
                Math.atan2(Math.sin(targetAng - atk.facing), Math.cos(targetAng - atk.facing))
              );
              if (angDiff > 1.38) continue;
            }

            const blocked = isOwnerAuth ? false : Boolean(target.isBlocking && !atk.isHeavy);
            const isCrit = Math.random() < (atk.critChance ?? 0.12);
            const critScale = isCrit ? (atk.critMult ?? 1.55) : 1;
            const finalDmg = isOwnerAuth && (atk.isOwnerSkill === 'justice' || atk.isOwnerSkill === 'nuke')
              ? Math.max(99999, rawDmg)
              : Math.max(
                  1,
                  Math.round(rawDmg * critScale * (atk.isHeavy ? 1.3 : 1) * (blocked ? 0.3 : 1))
                );
            const maxHp = Math.max(1, target.maxHp || 250);
            const curHp = Math.max(0, target.hp ?? maxHp);
            const remainingHp = Math.max(0, curHp - finalDmg);
            const killed = remainingHp <= 0;

            target.hp = killed ? maxHp : remainingHp;
            if (killed) {
              target.deaths = (target.deaths || 0) + 1;
              attacker.kills = (attacker.kills || 0) + 1;
              room.set(attacker.clientId, attacker);
              room.set(target.clientId, target);
            } else {
              room.set(target.clientId, target);
            }

            const knockAng = dist > 1 ? Math.atan2(dy, dx) : atk.facing;
            const knockMag = atk.isHeavy ? 28 : 16;

            broadcastToRoom(sess.serverId, {
              type: 'pvp:hit',
              hit: {
                attackerId: attacker.clientId,
                attackerName: attacker.name,
                targetId: target.clientId,
                targetName: target.name,
                damage: finalDmg,
                isCrit,
                blocked,
                remainingHp,
                maxHp,
                killed,
                knockX: Math.cos(knockAng) * knockMag,
                knockY: Math.sin(knockAng) * knockMag,
                element: atk.element || 'physical',
                ownerExecution: Boolean(isOwnerAuth && atk.isOwnerSkill === 'justice'),
              },
            });

            if (killed) {
              const entry: PvpKillfeedEntry = {
                id: `kf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                killerName: isOwnerAuth && atk.isOwnerSkill === 'justice' ? `OWNER (${attacker.name})` : attacker.name,
                victimName: target.name,
                weaponId: atk.weaponId,
                timestamp: Date.now(),
              };
              broadcastToRoom(sess.serverId, { type: 'pvp:killfeed', entry });
              broadcastRoomPlayers(sess.serverId);
            }
          }
          return;
        }

        if (msg.type === 'party:create' && (msg as { party?: PartyState }).party) {
          const p = (msg as { party: PartyState }).party;
          parties.set(p.partyId, p);
          broadcastToParty(p.partyId, { type: 'party:update', party: p });
          return;
        }

        if (msg.type === 'party:invite' && (msg as { invite?: PartyInvite & { toId: string } }).invite) {
          const inv = (msg as { invite: PartyInvite & { toId: string } }).invite;
          for (const s of sessions) {
            if (s.clientId === inv.toId && s.ws.readyState === WebSocket.OPEN) {
              sendJson(s.ws, { type: 'party:invite_received', invite: inv });
            }
          }
          return;
        }

        if (msg.type === 'party:invite_response') {
          const { partyId, accepted, member, fromId, fromName, fromClass, fromLevel } = msg as {
            partyId?: string;
            accepted?: boolean;
            member?: PartyMember;
            fromId?: string;
            fromName?: string;
            fromClass?: PartyMember['originClass'];
            fromLevel?: number;
          };
          if (partyId && member && accepted) {
            let party = parties.get(partyId);
            if (!party) {
              const leader: PartyMember = {
                id: fromId || sess.clientId,
                name: fromName || 'Party Leader',
                originClass: fromClass || 'knight',
                level: fromLevel || 1,
                hp: 250,
                maxHp: 250,
                mana: 80,
                maxMana: 80,
                biomeId: 'green_kingdom',
                worldId: 'mortal',
                x: 0,
                y: 0,
                isLeader: true,
                status: 'exploring',
              };
              party = {
                partyId,
                leaderId: leader.id,
                leaderName: leader.name,
                members: [leader],
              };
              parties.set(partyId, party);
            }
            if (!party.members.some((m) => m.id === member.id)) {
              party.members.push({ ...member, isLeader: false });
            }
            broadcastToParty(partyId, { type: 'party:update', party });
          }
          return;
        }

        if (msg.type === 'party:member_sync') {
          const { partyId, member } = msg as { partyId?: string; member?: PartyMember };
          if (partyId && member) {
            const party = parties.get(partyId);
            if (party) {
              const idx = party.members.findIndex((m) => m.id === member.id);
              if (idx >= 0) {
                party.members[idx] = { ...party.members[idx], ...member };
              } else {
                party.members.push(member);
              }
              broadcastToParty(partyId, { type: 'party:update', party });
            }
          }
          return;
        }

        if (msg.type === 'party:rally_start') {
          const { rally } = msg as { rally?: PartyRallyCoordination };
          if (rally && rally.partyId) {
            const party = parties.get(rally.partyId);
            if (party) {
              party.activeRally = rally;
              broadcastToParty(rally.partyId, { type: 'party:rally_prompt', rally, party });
            }
          }
          return;
        }

        if (msg.type === 'party:rally_clear') {
          const { partyId } = msg as { partyId?: string };
          if (partyId) {
            const party = parties.get(partyId);
            if (party) {
              party.activeRally = null;
              broadcastToParty(partyId, { type: 'party:update', party });
            }
          }
          return;
        }

        if (msg.type === 'party:leave') {
          const { partyId, memberId } = msg as { partyId?: string; memberId?: string };
          if (partyId && memberId) {
            const party = parties.get(partyId);
            if (party) {
              party.members = party.members.filter((m) => m.id !== memberId);
              if (party.members.length <= 1 && !party.members.some((m) => m.isCompanion)) {
                parties.delete(partyId);
                broadcastToParty(partyId, { type: 'party:disbanded', partyId });
              } else {
                if (party.leaderId === memberId && party.members.length > 0) {
                  party.leaderId = party.members[0].id;
                  party.leaderName = party.members[0].name;
                  party.members[0].isLeader = true;
                }
                broadcastToParty(partyId, { type: 'party:update', party });
              }
            }
          }
          return;
        }

        if (msg.type === 'agent:sync' && (msg as { agents?: WorldAgentState[] }).agents) {
          const incoming = (msg as { agents: WorldAgentState[] }).agents;
          let changed = false;
          let progressed = false;
          for (const ag of incoming) {
            if (ag && worldAgents.has(ag.id)) {
              const prev = worldAgents.get(ag.id)!;
              const nextLevel = Math.max(prev.level, ag.level);
              const nextKills = Math.max(prev.kills, ag.kills);
              if (nextLevel > prev.level || nextKills > prev.kills) {
                progressed = true;
              }
              worldAgents.set(ag.id, {
                ...prev,
                x: ag.x,
                y: ag.y,
                worldId: ag.worldId || prev.worldId,
                hp: ag.hp,
                maxHp: Math.max(prev.maxHp, ag.maxHp),
                level: nextLevel,
                xp: nextLevel > prev.level ? ag.xp : Math.max(prev.xp, ag.xp),
                facing: ag.facing,
                kills: nextKills,
                combatState: prev.guardOwnerId ? 'guarding' : ag.combatState,
                guardOwnerId: prev.guardOwnerId,
                guardOwnerName: prev.guardOwnerName,
                updatedAt: new Date().toISOString(),
              });
              changed = true;
            }
          }
          if (changed) {
            persistAgentsToDisk();
            if (progressed) broadcastAgents();
          }
          return;
        }

        if (msg.type === 'agent:pvp_attack' && sess.serverId) {
          const payload = msg as {
            agentId?: string;
            targetClientId?: string;
            damage?: number;
            weaponId?: string;
          };
          const room = rooms.get(sess.serverId);
          const attackerAgent = payload.agentId ? worldAgents.get(payload.agentId) : undefined;
          const target = payload.targetClientId && room ? room.get(payload.targetClientId) : undefined;
          if (room && attackerAgent && target && (target.worldId || 'mortal') === attackerAgent.worldId) {
            const rawDmg = Math.max(5, Math.min(25000, Number(payload.damage) || 25));
            const blocked = Boolean(target.isBlocking);
            const isCrit = Math.random() < 0.16;
            const finalDmg = Math.max(1, Math.round(rawDmg * (isCrit ? 1.45 : 1) * (blocked ? 0.35 : 1)));
            const maxHp = Math.max(1, target.maxHp || 250);
            const curHp = Math.max(0, target.hp ?? maxHp);
            const remainingHp = Math.max(0, curHp - finalDmg);
            const killed = remainingHp <= 0;

            target.hp = killed ? maxHp : remainingHp;
            if (killed) {
              target.deaths = (target.deaths || 0) + 1;
              attackerAgent.kills = (attackerAgent.kills || 0) + 1;
              worldAgents.set(attackerAgent.id, attackerAgent);
              persistAgentsToDisk();
              broadcastAgents();
            }
            room.set(target.clientId, target);

            const knockAng = Math.atan2(target.y - attackerAgent.y, target.x - attackerAgent.x);
            broadcastToRoom(sess.serverId, {
              type: 'pvp:hit',
              hit: {
                attackerId: attackerAgent.id,
                attackerName: attackerAgent.name,
                targetId: target.clientId,
                targetName: target.name,
                damage: finalDmg,
                isCrit,
                blocked,
                remainingHp,
                maxHp,
                killed,
                knockX: Math.cos(knockAng) * 18,
                knockY: Math.sin(knockAng) * 18,
                element: 'physical',
              },
            });

            if (killed) {
              const entry: PvpKillfeedEntry = {
                id: `kf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                killerName: attackerAgent.name,
                victimName: target.name,
                weaponId: payload.weaponId || attackerAgent.weaponId,
                timestamp: Date.now(),
              };
              broadcastToRoom(sess.serverId, { type: 'pvp:killfeed', entry });
              broadcastRoomPlayers(sess.serverId);
            }
          }
          return;
        }

        if (msg.type === 'agent:guard_claim') {
          const { agentId, ownerId, ownerName } = msg as {
            agentId?: string;
            ownerId?: string | null;
            ownerName?: string | null;
          };
          if (agentId && worldAgents.has(agentId)) {
            if (ownerId) {
              for (const existing of worldAgents.values()) {
                if (existing.guardOwnerId === ownerId && existing.id !== agentId) {
                  existing.guardOwnerId = null;
                  existing.guardOwnerName = null;
                  existing.combatState = existing.brainMode === 'mentor' ? 'teaching' : 'roaming';
                }
              }
            }
            const target = worldAgents.get(agentId)!;
            target.guardOwnerId = ownerId || null;
            target.guardOwnerName = ownerName || null;
            target.combatState = ownerId ? 'guarding' : target.brainMode === 'mentor' ? 'teaching' : 'roaming';
            target.updatedAt = new Date().toISOString();
            persistAgentsToDisk();
            broadcastAgents();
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
