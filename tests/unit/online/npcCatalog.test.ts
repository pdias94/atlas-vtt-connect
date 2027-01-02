import { describe, expect, it } from 'vitest';
import { catalogParts, isNpcCatalogPart, NpcCatalogInbox, publicNpc, type NpcDraft, type PublicNpc } from '../../../src/app/online/npcCatalog';
import { decodeControl, encodeControl, PLAYER_MESSAGE_TYPES } from '../../../src/app/online/protocol';

const draft = (): NpcDraft => ({ id: 'npc-example', notePath: 'secret/GM-only.md', name: 'Mira', published: true, portraitPath: 'private/portrait.png', showPortrait: false,
  values: { occupation: 'Ferreira', location: 'Aldeia', appearance: 'Cabelos claros.', description: 'SECRET_NOT_RELEASED' },
  shown: { occupation: true, location: false, appearance: true, description: false } });
describe('NPC catalogue', () => {
  it('publishes the existing note without comments, properties or embedded notes', () => {
    const source = '\uFEFF---\nprivate: SECRET_YAML\n---\n# Mira\nFerreira. %% SECRET_INLINE %%\n%%\nSECRET_MULTILINE\n%%\n<!-- SECRET_HTML -->\n![[private.md]]\n**Amigável**.\n%% SECRET_UNCLOSED';
    const entry = publicNpc(draft(), source, 'data:image/png;base64,AAAA');
    expect(entry?.body).toBe('# Mira\nFerreira. \n\n**Amigável**.');
    expect(JSON.stringify(entry)).not.toMatch(/SECRET|private|secret|notePath|portraitPath/);
    expect(entry?.fields).toEqual([]);
    expect(publicNpc({ ...draft(), published: false }, source)).toBeNull();
    expect(publicNpc(draft(), '---\nprivate: unfinished')).toBeNull();
  });
  it('transports bounded parts and rejects remote images, extra private fields and invalid sizes', () => {
    const entry = publicNpc(draft())!; const part = catalogParts([entry], 2)[0]!;
    expect(isNpcCatalogPart(part)).toBe(true);
    expect(decodeControl(encodeControl({ v: 1, type: 'npc-catalog', ...part })).kind).toBe('message');
    expect(PLAYER_MESSAGE_TYPES.has('npc-catalog')).toBe(false);
    expect(isNpcCatalogPart({ ...part, entries: [{ ...entry, notePath: 'private.md' }] })).toBe(false);
    expect(isNpcCatalogPart({ ...part, entries: [{ ...entry, portrait: 'https://example.com/tracker.png' }] })).toBe(false);
    expect(isNpcCatalogPart({ ...part, parts: 100000 })).toBe(false);
    expect(isNpcCatalogPart({ ...part, entries: [{ ...entry, fields: [{ label: 'Ocupação', value: 'x'.repeat(3001) }] }] })).toBe(false);
  });
  it('assembles reordered snapshots and clears revoked or disconnected profiles', () => {
    const first = publicNpc(draft())!; const second = { ...first, id: 'npc-second', name: 'Aster' };
    let shown: readonly PublicNpc[] = []; const inbox = new NpcCatalogInbox((entries) => { shown = entries; });
    const parts = catalogParts([first, second], 10);
    inbox.receive(parts[1]!); expect(shown).toEqual([]);
    inbox.receive(parts[0]!); expect(shown).toEqual([first, second]);
    inbox.receive(catalogParts([second], 11)[0]!); expect(shown).toEqual([second]);
    inbox.receive(parts[0]!); expect(shown).toEqual([second]);
    inbox.receive(catalogParts([], 12)[0]!); expect(shown).toEqual([]);
    inbox.receive(catalogParts([first], 13)[0]!); inbox.clear(); expect(shown).toEqual([]);
  });
  it('never exceeds the control message limit, even with a portrait and all fields', () => {
    const d = draft(); d.showPortrait = true;
    const entry = publicNpc(d, 'é'.repeat(100000), 'data:image/webp;base64,' + 'A'.repeat(48000))!;
    expect(entry.cut).toBe(true);
    const entries = Array.from({ length: 50 }, (_, i) => ({ ...entry, id: `npc-${i}` }));
    for (const part of catalogParts(entries, 1)) expect(new TextEncoder().encode(encodeControl({ v: 1, type: 'npc-catalog', ...part })).length).toBeLessThan(256 * 1024);
  });
  it('accepts public quest parent IDs but rejects private paths and self references', () => {
    const entry = publicNpc(draft())!;
    const part = catalogParts([{ ...entry, parentId: 'public-parent' }], 3)[0]!;
    expect(isNpcCatalogPart(part)).toBe(true);
    expect(decodeControl(encodeControl({ v: 1, type: 'quest-catalog', ...part })).kind).toBe('message');
    expect(isNpcCatalogPart({ ...part, entries: [{ ...entry, parentId: 'secret/Parent.md' }] })).toBe(false);
    expect(isNpcCatalogPart({ ...part, entries: [{ ...entry, parentId: entry.id }] })).toBe(false);
  });

});
