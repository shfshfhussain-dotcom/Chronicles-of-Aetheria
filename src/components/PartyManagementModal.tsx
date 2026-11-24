import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  Crown,
  Compass,
  MapPin,
  Shield,
  Swords,
  Sparkles,
  UserPlus,
  UserMinus,
  Check,
  X,
  Clock,
  Coins,
  Navigation,
  Flame,
  AlertCircle,
} from 'lucide-react';
import {
  KINGDOM_DESTINATIONS,
  KingdomDestination,
  TAVERN_COMPANIONS,
  TavernCompanionDef,
  BIOME_META,
} from '../game/data';
import { GameEngine } from '../game/engine';
import { getClientOwnerId } from '../game/serverClient';
import { PartyMember, PartyState, RealmServerPlayer } from '../game/types';
import { audioManager } from '../game/audio';

interface PartyManagementModalProps {
  engine: GameEngine;
  onClose: () => void;
  onRefresh: () => void;
}

export const PartyManagementModal: React.FC<PartyManagementModalProps> = ({
  engine,
  onClose,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'roster' | 'coordinate' | 'invite' | 'companions'>('roster');
  const [marchNote, setMarchNote] = useState('');
  const [selectedDestId, setSelectedDestId] = useState<string>('elderwood');

  const myId = getClientOwnerId();
  const party: PartyState | null = engine.party;
  const isLeader = party ? party.leaderId === myId : true;
  const activeRally = engine.activePartyRally || party?.activeRally || null;

  // Find remote players in room not yet in party
  const partyMemberIds = new Set(party?.members.map((m) => m.id) || [myId]);
  const availableOnlinePlayers: RealmServerPlayer[] = (engine.remotePlayers || []).filter(
    (rp) => rp.clientId !== myId && !partyMemberIds.has(rp.clientId)
  );

  const handleCreateParty = () => {
    audioManager.playPickupOrLevel(false);
    engine.createParty();
    onRefresh();
  };

  const handleLeaveParty = () => {
    audioManager.playPickupOrLevel(false);
    engine.leaveParty();
    onRefresh();
  };

  const handleInvitePlayer = (targetId: string, targetName: string) => {
    audioManager.playPickupOrLevel(false);
    engine.invitePlayerToParty(targetId, targetName);
    onRefresh();
  };

  const handleRecruitCompanion = (companionId: string) => {
    engine.recruitCompanionToParty(companionId);
    onRefresh();
  };

  const handleDismissCompanion = (companionId: string) => {
    audioManager.playPickupOrLevel(false);
    engine.dismissCompanionFromParty(companionId);
    onRefresh();
  };

  const handleDeclareMarch = (dest: KingdomDestination) => {
    engine.initiateKingdomMarch(dest.id, marchNote);
    onRefresh();
  };

  const handleJoinMarch = () => {
    engine.acceptKingdomMarch();
    onClose();
  };

  const handleCancelMarch = () => {
    audioManager.playPickupOrLevel(false);
    engine.cancelKingdomMarch();
    onRefresh();
  };

  const selectedDestination = KINGDOM_DESTINATIONS.find((d) => d.id === selectedDestId) || KINGDOM_DESTINATIONS[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 md:p-4 animate-fadeIn pointer-events-auto">
      <div className="relative w-full max-w-3xl bg-[#0f141f] border-2 border-[#c89d54] rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-[#f1f5f9]">
        {/* Ornate Header */}
        <div className="relative bg-gradient-to-r from-[#172033] via-[#1e293b] to-[#172033] px-5 py-3.5 border-b-2 border-[#c89d54]/70 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#c89d54]/15 border border-[#c89d54]/60 rounded-md shadow-inner text-[#fde047]">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold font-serif text-[#fef08a] tracking-wide">
                  Party Management & Kingdom March
                </h2>
                {party && (
                  <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-[#0369a1]/70 border border-[#38bdf8]/60 text-[#bae6fd]">
                    {party.members.length} / 4 Members
                  </span>
                )}
              </div>
              <p className="text-xs text-[#94a3b8]">
                {party
                  ? `Leader: ${party.leaderName} · Coordinate movements and explore the Seven Kingdoms`
                  : 'Assemble your fellowship with adventurers and companions across Aetheria'}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              audioManager.playPickupOrLevel(false);
              onClose();
            }}
            className="p-1.5 bg-[#1e293b] hover:bg-[#334155] text-[#94a3b8] hover:text-white border border-[#475569] rounded transition cursor-pointer"
            title="Close [Esc]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Coordinated Movement Alert Ribbon (if active rally) */}
        {activeRally && (
          <div className="bg-gradient-to-r from-[#0369a1] via-[#0284c7] to-[#0369a1] px-5 py-2.5 border-b border-[#38bdf8]/60 flex items-center justify-between text-xs text-white">
            <div className="flex items-center gap-2.5">
              <Navigation className="w-5 h-5 text-[#fde047] animate-pulse" />
              <div>
                <span className="font-bold text-[#fef08a]">Kingdom March Active:</span>{' '}
                <span>Rally point set to <strong>{activeRally.targetKingdom}</strong> by {activeRally.leaderName}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleJoinMarch}
                className="px-3 py-1 bg-[#16a34a] hover:bg-[#22c55e] text-white font-bold rounded shadow-sm border border-[#4ade80] transition flex items-center gap-1 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                Join March Now
              </button>
              {isLeader && (
                <button
                  onClick={handleCancelMarch}
                  className="px-2.5 py-1 bg-[#7f1d1d] hover:bg-[#991b1b] text-[#fca5a5] border border-[#ef4444]/60 rounded text-[11px] transition cursor-pointer"
                >
                  Cancel March
                </button>
              )}
            </div>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex border-b border-[#334155] bg-[#0b0f19] px-4 pt-2 gap-2 text-xs font-semibold">
          <button
            onClick={() => setTab('roster')}
            className={`px-4 py-2 border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
              tab === 'roster'
                ? 'border-[#c89d54] text-[#fde047] bg-[#1e293b]/60 rounded-t'
                : 'border-transparent text-[#94a3b8] hover:text-[#e2e8f0]'
            }`}
          >
            <Users className="w-4 h-4" />
            Party Roster ({party?.members.length || 0})
          </button>
          <button
            onClick={() => setTab('coordinate')}
            className={`px-4 py-2 border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
              tab === 'coordinate'
                ? 'border-[#c89d54] text-[#fde047] bg-[#1e293b]/60 rounded-t'
                : 'border-transparent text-[#94a3b8] hover:text-[#e2e8f0]'
            }`}
          >
            <Navigation className="w-4 h-4" />
            Coordinate Kingdom March
          </button>
          <button
            onClick={() => setTab('invite')}
            className={`px-4 py-2 border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
              tab === 'invite'
                ? 'border-[#c89d54] text-[#fde047] bg-[#1e293b]/60 rounded-t'
                : 'border-transparent text-[#94a3b8] hover:text-[#e2e8f0]'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            Invite Players ({availableOnlinePlayers.length})
          </button>
          <button
            onClick={() => setTab('companions')}
            className={`px-4 py-2 border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
              tab === 'companions'
                ? 'border-[#c89d54] text-[#fde047] bg-[#1e293b]/60 rounded-t'
                : 'border-transparent text-[#94a3b8] hover:text-[#e2e8f0]'
            }`}
          >
            <Shield className="w-4 h-4" />
            Tavern Companions
          </button>
        </div>

        {/* Content Area */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {/* TAB 1: ROSTER */}
          {tab === 'roster' && (
            <div className="space-y-4">
              {!party ? (
                <div className="p-8 text-center bg-[#131b2e]/60 border border-[#334155] rounded-lg space-y-4">
                  <div className="w-14 h-14 mx-auto rounded-full bg-[#1e293b] border border-[#c89d54]/50 flex items-center justify-center text-[#c89d54]">
                    <Users className="w-7 h-7" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-[#fef08a]">No Active Party</h3>
                    <p className="text-xs text-[#94a3b8] max-w-md mx-auto mt-1">
                      Form an adventuring party to coordinate shared movements between kingdoms, track health bars in real-time on your HUD, and embark on boss raids together.
                    </p>
                  </div>
                  <button
                    onClick={handleCreateParty}
                    className="px-5 py-2.5 bg-gradient-to-r from-[#b45309] to-[#d97706] hover:from-[#d97706] hover:to-[#f59e0b] text-[#1c1917] font-bold text-xs uppercase tracking-wider rounded border border-[#fde047] shadow-lg transition cursor-pointer"
                  >
                    Form Adventuring Party
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between pb-2 border-b border-[#1e293b]">
                    <div className="text-xs text-[#cbd5e1]">
                      Party Leader:{' '}
                      <strong className="text-[#fde047]">{party.leaderName}</strong>
                      {isLeader && <span className="ml-2 text-[10px] text-[#4ade80]">(You)</span>}
                    </div>
                    <button
                      onClick={handleLeaveParty}
                      className="px-3 py-1 bg-[#7f1d1d]/80 hover:bg-[#991b1b] text-[#fca5a5] border border-[#ef4444]/50 rounded text-xs transition cursor-pointer flex items-center gap-1"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      Leave Party
                    </button>
                  </div>

                  {/* Members Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {party.members.map((member: PartyMember) => {
                      const hpPct = Math.max(0, Math.min(100, (member.hp / Math.max(1, member.maxHp)) * 100));
                      const manaPct = Math.max(0, Math.min(100, (member.mana / Math.max(1, member.maxMana)) * 100));
                      const isMe = member.id === myId;
                      const biomeName = BIOME_META[member.biomeId]?.name || 'High Dawnkeep';

                      return (
                        <div
                          key={member.id}
                          className={`p-3.5 rounded-lg border transition ${
                            member.isLeader
                              ? 'bg-[#1e2433] border-[#c89d54]/70 shadow-md'
                              : 'bg-[#141b29] border-[#334155]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <div className="flex items-center gap-2.5">
                              <div className="relative">
                                <div className="w-9 h-9 rounded bg-[#1e293b] border border-[#475569] flex items-center justify-center font-bold text-[#fde047] text-xs">
                                  {member.name.slice(0, 2).toUpperCase()}
                                </div>
                                {member.isLeader && (
                                  <Crown className="w-3.5 h-3.5 text-[#eab308] absolute -top-1.5 -right-1.5 drop-shadow" />
                                )}
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-sm text-[#f1f5f9]">
                                    {member.name}
                                  </span>
                                  {isMe && (
                                    <span className="text-[10px] px-1.5 py-0.2 bg-[#0284c7]/40 text-[#7dd3fc] rounded border border-[#38bdf8]/40">
                                      YOU
                                    </span>
                                  )}
                                  {member.isCompanion && (
                                    <span className="text-[10px] px-1.5 py-0.2 bg-[#7e22ce]/40 text-[#d8b4fe] rounded border border-[#a855f7]/40">
                                      COMPANION
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[#94a3b8] capitalize">
                                  Level {member.level} {member.originClass}
                                </div>
                              </div>
                            </div>

                            {/* Dismiss button if leader & companion */}
                            {isLeader && member.isCompanion && (
                              <button
                                onClick={() => handleDismissCompanion(member.id)}
                                className="text-[10px] text-[#fca5a5] hover:text-white px-2 py-0.5 rounded bg-[#450a0a]/60 hover:bg-[#7f1d1d] border border-[#ef4444]/40 transition cursor-pointer"
                              >
                                Dismiss
                              </button>
                            )}
                          </div>

                          {/* Bars */}
                          <div className="space-y-1.5 mb-2.5">
                            <div>
                              <div className="flex justify-between text-[10px] text-[#cbd5e1] mb-0.5 font-mono">
                                <span className="text-[#fca5a5]">HP</span>
                                <span>{member.hp} / {member.maxHp}</span>
                              </div>
                              <div className="h-1.5 bg-[#1e1b22] rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-gradient-to-r from-[#dc2626] to-[#ef4444] transition-all"
                                  style={{ width: `${hpPct}%` }}
                                />
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between text-[10px] text-[#cbd5e1] mb-0.5 font-mono">
                                <span className="text-[#93c5fd]">MANA</span>
                                <span>{member.mana} / {member.maxMana}</span>
                              </div>
                              <div className="h-1.5 bg-[#111726] rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-gradient-to-r from-[#2563eb] to-[#3b82f6] transition-all"
                                  style={{ width: `${manaPct}%` }}
                                />
                              </div>
                            </div>
                          </div>

                          {/* Location & Status */}
                          <div className="pt-2 border-t border-[#1e293b] flex items-center justify-between text-[11px] text-[#94a3b8]">
                            <div className="flex items-center gap-1 truncate max-w-[170px]" title={biomeName}>
                              <MapPin className="w-3 h-3 text-[#38bdf8] shrink-0" />
                              <span className="truncate">{biomeName}</span>
                            </div>
                            <span className="capitalize px-1.5 py-0.5 bg-[#0f172a] rounded text-[10px] text-[#cbd5e1]">
                              {member.status || 'Ready'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: COORDINATE KINGDOM MARCH */}
          {tab === 'coordinate' && (
            <div className="space-y-4">
              <div className="bg-[#131b2e] p-4 rounded-lg border border-[#1e293b] space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#fef08a]">
                  <Navigation className="w-4 h-4 text-[#38bdf8]" />
                  <span>Coordinated Kingdom Movement</span>
                </div>
                <p className="text-xs text-[#94a3b8]">
                  Select a target kingdom destination to rally all party members. Declaring a march sets a shared waypoint and initiates a countdown allowing every adventurer to warp directly to the staging grounds together.
                </p>
              </div>

              {/* Destination selector grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {KINGDOM_DESTINATIONS.map((dest) => {
                  const isSelected = dest.id === selectedDestId;
                  return (
                    <div
                      key={dest.id}
                      onClick={() => setSelectedDestId(dest.id)}
                      className={`p-3 rounded-lg border text-left cursor-pointer transition ${
                        isSelected
                          ? 'bg-[#1e293b] border-[#c89d54] shadow-md ring-1 ring-[#c89d54]'
                          : 'bg-[#111726] border-[#1e293b] hover:border-[#475569]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-2">
                          <div
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: dest.bannerColor }}
                          />
                          <span className="font-bold text-xs text-[#f1f5f9]">{dest.name}</span>
                        </div>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#0f172a] text-[#fde047] font-mono shrink-0">
                          Lv {dest.recommendedLevel}+
                        </span>
                      </div>
                      <p className="text-[11px] text-[#94a3b8] line-clamp-2">{dest.description}</p>
                    </div>
                  );
                })}
              </div>

              {/* Action Box */}
              <div className="p-4 bg-[#141d2e] rounded-lg border border-[#c89d54]/40 flex flex-col md:flex-row items-center justify-between gap-3">
                <div className="space-y-1 text-center md:text-left">
                  <div className="text-xs text-[#94a3b8]">Selected Target:</div>
                  <div className="text-sm font-bold text-[#fde047]">
                    {selectedDestination.name} (Recommended Lv {selectedDestination.recommendedLevel}+)
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full md:w-auto">
                  <button
                    onClick={() => handleDeclareMarch(selectedDestination)}
                    className="w-full md:w-auto px-5 py-2.5 bg-gradient-to-r from-[#0369a1] to-[#0284c7] hover:from-[#0284c7] hover:to-[#38bdf8] text-white font-bold text-xs uppercase tracking-wider rounded border border-[#7dd3fc] shadow-lg transition cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Compass className="w-4 h-4" />
                    Declare Kingdom March
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: INVITE PLAYERS */}
          {tab === 'invite' && (
            <div className="space-y-4">
              <div className="bg-[#131b2e] p-4 rounded-lg border border-[#1e293b]">
                <h3 className="text-sm font-bold text-[#fef08a] mb-1">Invite Active Session Adventurers</h3>
                <p className="text-xs text-[#94a3b8]">
                  Invite other players currently connected to this realm server into your party. They will receive an invitation prompt on their screen.
                </p>
              </div>

              {availableOnlinePlayers.length === 0 ? (
                <div className="p-8 text-center bg-[#111726] border border-[#1e293b] rounded-lg space-y-2">
                  <AlertCircle className="w-8 h-8 text-[#94a3b8] mx-auto" />
                  <div className="text-sm font-semibold text-[#cbd5e1]">No Other Players in Session</div>
                  <p className="text-xs text-[#94a3b8] max-w-sm mx-auto">
                    You are currently the only player in this realm, or all other players are already in your party. You can hire powerful <strong>Tavern Companions</strong> to accompany you!
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {availableOnlinePlayers.map((player) => (
                    <div
                      key={player.clientId}
                      className="p-3 bg-[#141b29] border border-[#334155] rounded-lg flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded bg-[#1e293b] border border-[#475569] flex items-center justify-center font-bold text-[#38bdf8] text-xs">
                          {player.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-bold text-xs text-[#f1f5f9]">{player.name}</div>
                          <div className="text-[11px] text-[#94a3b8]">
                            Class: {player.customization?.originClass || 'Knight'} · Level {player.level || 1}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => handleInvitePlayer(player.clientId, player.name)}
                        className="px-3 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold rounded border border-[#38bdf8] transition cursor-pointer flex items-center gap-1"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Invite
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: TAVERN COMPANIONS */}
          {tab === 'companions' && (
            <div className="space-y-4">
              <div className="bg-[#131b2e] p-4 rounded-lg border border-[#1e293b] flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#fef08a] mb-0.5">Golden Tankard Mercenary Guild</h3>
                  <p className="text-xs text-[#94a3b8]">
                    Hire legendary veteran companions to join your party. They fight at your side, bolster party attributes, and join kingdom marches.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1e293b] border border-[#c89d54]/60 rounded text-xs font-mono text-[#fde047] shrink-0">
                  <Coins className="w-4 h-4" />
                  <span>{Math.round(engine.state.gold)} Gold</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {TAVERN_COMPANIONS.map((comp: TavernCompanionDef) => {
                  const alreadyInParty = party?.members.some((m) => m.id === comp.id);
                  const canAfford = engine.state.gold >= comp.costGold;
                  const isFull = party ? party.members.length >= 4 : false;

                  return (
                    <div
                      key={comp.id}
                      className={`p-3.5 rounded-lg border flex flex-col justify-between gap-3 transition ${
                        alreadyInParty
                          ? 'bg-[#1a2333] border-[#38bdf8]/70 shadow-md'
                          : 'bg-[#111726] border-[#334155]'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-1.5">
                          <div>
                            <div className="font-bold text-sm text-[#f1f5f9] flex items-center gap-1.5">
                              <span>{comp.name}</span>
                              {alreadyInParty && (
                                <span className="text-[10px] px-1.5 py-0.2 bg-[#0284c7]/40 text-[#7dd3fc] rounded border border-[#38bdf8]/40">
                                  IN PARTY
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#c89d54] font-medium">{comp.title}</div>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-[#1e293b] text-[#fde047] font-mono border border-[#475569]">
                            Lv {comp.level} {comp.originClass}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#94a3b8] italic">"{comp.quote}"</p>
                        <div className="mt-2 text-[10px] text-[#cbd5e1] font-mono flex items-center gap-3">
                          <span className="text-[#fca5a5]">HP: {comp.hp}</span>
                          <span className="text-[#93c5fd]">MANA: {comp.mana}</span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#1e293b] flex items-center justify-between">
                        <div className="flex items-center gap-1 text-xs font-mono text-[#fde047]">
                          <Coins className="w-3.5 h-3.5" />
                          <span>{comp.costGold} Gold</span>
                        </div>

                        {alreadyInParty ? (
                          <button
                            onClick={() => handleDismissCompanion(comp.id)}
                            className="px-3 py-1 bg-[#450a0a] hover:bg-[#7f1d1d] text-[#fca5a5] border border-[#ef4444]/60 rounded text-xs transition cursor-pointer"
                          >
                            Dismiss
                          </button>
                        ) : (
                          <button
                            onClick={() => handleRecruitCompanion(comp.id)}
                            disabled={!canAfford || isFull}
                            className={`px-3 py-1 text-xs font-bold rounded transition flex items-center gap-1 cursor-pointer ${
                              !canAfford || isFull
                                ? 'bg-[#334155] text-[#94a3b8] border border-[#475569] cursor-not-allowed opacity-60'
                                : 'bg-gradient-to-r from-[#b45309] to-[#d97706] hover:from-[#d97706] hover:to-[#f59e0b] text-[#1c1917] border border-[#fde047]'
                            }`}
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            {isFull ? 'Party Full' : !canAfford ? 'Need Gold' : 'Recruit'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-[#0b0f19] px-5 py-3 border-t border-[#334155] flex items-center justify-between text-xs text-[#94a3b8]">
          <div className="flex items-center gap-2">
            <span className="text-[#c89d54] font-semibold">Hotkey:</span>
            <span>Press [P] anytime during gameplay to open Party Management</span>
          </div>
          <button
            onClick={() => {
              audioManager.playPickupOrLevel(false);
              onClose();
            }}
            className="px-4 py-1.5 bg-[#1e293b] hover:bg-[#334155] text-[#f1f5f9] rounded border border-[#475569] transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
