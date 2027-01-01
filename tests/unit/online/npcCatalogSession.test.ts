import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GmSession, type SessionPlayer } from '../../../src/app/online/GmSession';
import { PlayerSession } from '../../../src/app/online/PlayerSession';
import { catalogParts, type PublicNpc } from '../../../src/app/online/npcCatalog';
import { MemoryNetwork } from '../../fake/MemoryTransport';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });
it('delivers profiles only after admission, updates them live and clears them on session end', async () => {
  const network = new MemoryNetwork(); const requests: SessionPlayer[] = [];
  const gm = new GmSession(network.host('gm'), { title: 'Example', onJoinRequest: (p) => requests.push(p), onRequestClosed: () => {}, onPlayersChanged: () => {} });
  const entry: PublicNpc = { id: 'mira', name: 'Mira', fields: [{ label: 'Ocupação', value: 'Ferreira' }] };
  gm.use({ onAdmitted: (player) => { for (const part of catalogParts([entry], 1)) gm.send(player.playerId, { v: 1, type: 'npc-catalog', ...part }); } });
  let shown: readonly PublicNpc[] = [];
  const player = new PlayerSession({ hostId: 'gm', name: 'Test', playerKey: 'test-player', clientVersion: 'test', transport: network.client(), onChange: () => {}, onNpcCatalog: (entries) => { shown = entries; } });
  gm.start(); player.start(); await vi.advanceTimersByTimeAsync(0);
  expect(player.state.status).toBe('waiting'); expect(shown).toEqual([]);
  gm.allow(requests[0]!.playerId); expect(shown).toEqual([entry]);
  for (const part of catalogParts([], 2)) gm.send(requests[0]!.playerId, { v: 1, type: 'npc-catalog', ...part });
  expect(shown).toEqual([]);
  for (const part of catalogParts([entry], 3)) gm.send(requests[0]!.playerId, { v: 1, type: 'npc-catalog', ...part });
  expect(shown).toEqual([entry]); gm.stop(); expect(shown).toEqual([]); player.stop();
});

it('delivers quests independently after admission and clears the quest log on session end', async () => {
  const network = new MemoryNetwork(); const requests: SessionPlayer[] = [];
  const gm = new GmSession(network.host('gm'), { title: 'Example', onJoinRequest: (p) => requests.push(p), onRequestClosed: () => {}, onPlayersChanged: () => {} });
  const entry: PublicNpc = { id: 'mira', name: 'Mira', fields: [], body: 'Find the missing artisan.', status: 'open' };
  gm.use({ onAdmitted: (player) => { for (const part of catalogParts([entry], 1)) gm.send(player.playerId, { v: 1, type: 'quest-catalog', ...part }); } });
  let shown: readonly PublicNpc[] = [];
  const player = new PlayerSession({ hostId: 'gm', name: 'Test', playerKey: 'test-player', clientVersion: 'test', transport: network.client(), onChange: () => {}, onQuestCatalog: (entries) => { shown = entries; } });
  gm.start(); player.start(); await vi.advanceTimersByTimeAsync(0);
  expect(player.state.status).toBe('waiting'); expect(shown).toEqual([]);
  gm.allow(requests[0]!.playerId); expect(shown).toEqual([entry]);
  for (const part of catalogParts([], 2)) gm.send(requests[0]!.playerId, { v: 1, type: 'quest-catalog', ...part });
  expect(shown).toEqual([]);
  for (const part of catalogParts([entry], 3)) gm.send(requests[0]!.playerId, { v: 1, type: 'quest-catalog', ...part });
  expect(shown).toEqual([entry]); gm.stop(); expect(shown).toEqual([]); player.stop();
});

it('delivers letters only after admission and clears them when the session ends', async () => {
  const network = new MemoryNetwork(); const requests: SessionPlayer[] = [];
  const gm = new GmSession(network.host('gm'), { title: 'Example', onJoinRequest: (p) => requests.push(p), onRequestClosed: () => {}, onPlayersChanged: () => {} });
  const entry: PublicNpc = { id: 'mira', name: 'Mira', fields: [], body: 'Find the missing artisan.', status: 'open' };
  gm.use({ onAdmitted: (player) => { for (const part of catalogParts([entry], 1)) gm.send(player.playerId, { v: 1, type: 'letter-catalog', ...part }); } });
  let shown: readonly PublicNpc[] = [];
  const player = new PlayerSession({ hostId: 'gm', name: 'Test', playerKey: 'test-player', clientVersion: 'test', transport: network.client(), onChange: () => {}, onLetterCatalog: (entries) => { shown = entries; } });
  gm.start(); player.start(); await vi.advanceTimersByTimeAsync(0);
  expect(player.state.status).toBe('waiting'); expect(shown).toEqual([]);
  gm.allow(requests[0]!.playerId); expect(shown).toEqual([entry]);
  for (const part of catalogParts([], 2)) gm.send(requests[0]!.playerId, { v: 1, type: 'letter-catalog', ...part });
  expect(shown).toEqual([]);
  for (const part of catalogParts([entry], 3)) gm.send(requests[0]!.playerId, { v: 1, type: 'letter-catalog', ...part });
  expect(shown).toEqual([entry]); gm.stop(); expect(shown).toEqual([]); player.stop();
});
