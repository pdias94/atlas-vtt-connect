import { describe, expect, it, vi } from 'vitest';
import type { Plugin } from 'obsidian';
import { OnlineSessionService } from '../../../src/app/online/OnlineSessionService';
import type { GmSession } from '../../../src/app/online/GmSession';
import { NpcCatalogManager } from '../../../src/connect/npcCatalogManager';
import { createInMemoryApp } from '../../mocks/inMemoryVault';

const entry = { id: 'npc-test', name: 'Mira', notePath: 'personagens/Mira.md', published: true, portraitPath: '', showPortrait: false };
const registry = 'atlas-vtt/npc-catalog.json';
function setup(version: number) {
  const memory = createInMemoryApp({ files: {
    [registry]: JSON.stringify({ version, entries: [{ ...entry, values: { description: 'Old public summary' }, shown: {} }] }),
    [entry.notePath]: '---\nprivate: SECRET_YAML\n---\n**Ferreira**\n%%SECRET_GM%%',
  } });
  const plugin = { app: memory.app, registerEvent: vi.fn() } as unknown as Plugin;
  return { ...memory, manager: new NpcCatalogManager(plugin) };
}
describe('note-based NPC catalogue', () => {
  it('preserves registrations but revokes old summaries until the GM reviews the note', async () => {
    const { manager, files } = setup(1);
    await manager.load();
    expect(manager.entries()[0]).toEqual({ ...entry, published: false });
    expect(JSON.parse(files.get(registry)!).version).toBe(2);
    expect(JSON.parse(files.get(registry + '.bak')!).version).toBe(1);
    expect(files.get(entry.notePath)).toContain('SECRET_GM');
    manager.dispose();
  });
  it('reads current note text, strips secrets before transmission and hides missing notes', async () => {
    const { manager, files } = setup(2);
    await manager.load();
    expect((await manager.preview(entry))?.body).toBe('**Ferreira**');
    files.set(entry.notePath, 'Updated %%NEW_SECRET%%');
    expect((await manager.preview(entry))?.body).toBe('Updated');
    files.delete(entry.notePath);
    expect(await manager.preview(entry)).toBeNull();
    manager.dispose();
  });
  it('uses the linked note image unless explicitly overridden or hidden', async () => {
    const { manager, files } = setup(2);
    files.set('portrait.png', 'image'); files.set('other.png', 'other');
    files.set(entry.notePath, '---\nimage: portrait.png\n---\nPublic');
    const portrait = vi.spyOn(manager as unknown as { portrait(path: string): Promise<string> }, 'portrait').mockResolvedValue('data:image/png;base64,AAAA');
    await manager.preview({ ...entry, showPortrait: true });
    expect(portrait).toHaveBeenLastCalledWith('portrait.png');
    await manager.preview({ ...entry, showPortrait: true, portraitPath: 'other.png' });
    expect(portrait).toHaveBeenLastCalledWith('other.png');
    portrait.mockClear();
    await manager.preview({ ...entry, showPortrait: false });
    expect(portrait).not.toHaveBeenCalled();
    manager.dispose();
  });
  it('uses visible image embeds but never comments or remote images', async () => {
    const { manager, files } = setup(2);
    files.set('portrait.png', 'image');
    const portrait = vi.spyOn(manager as unknown as { portrait(path: string): Promise<string> }, 'portrait').mockResolvedValue('data:image/png;base64,AAAA');
    files.set(entry.notePath, '%% ![[secret.png]] %%\n![[portrait.png|200]]');
    expect((await manager.preview({ ...entry, showPortrait: true }))?.portrait).toBeDefined();
    expect(portrait).toHaveBeenCalledWith('portrait.png');
    portrait.mockClear(); files.set(entry.notePath, '%% ![[portrait.png]] %%');
    await manager.preview({ ...entry, showPortrait: true });
    files.set(entry.notePath, '![](https://example.com/image.png)');
    await manager.preview({ ...entry, showPortrait: true });
    expect(portrait).not.toHaveBeenCalled();
    manager.dispose();
  });

  it('keeps quest publication separate and strips GM comments while reading status', async () => {
    const { app, files } = setup(2);
    const plugin = { app, registerEvent: vi.fn() } as unknown as Plugin;
    const manager = new NpcCatalogManager(plugin, true);
    files.set(entry.notePath, '---\natlas-type: quest\nkind: main\nstatus: done\n---\nPublic objective.\n%% SECRET %%');
    await manager.load();
    expect(manager.entries()).toEqual([]);
    await manager.save({ ...entry, showPortrait: false });
    expect(files.has('atlas-vtt/quest-catalog.json')).toBe(true);
    const quest = await manager.preview(entry);
    expect(quest?.status).toBe('done');
    expect(quest?.kind).toBe('main');
    expect(quest?.createdAt).toEqual(expect.any(Number));
    expect(quest?.body).toBe('Public objective.');
    expect(JSON.parse(files.get(registry)!).version).toBe(2);
    manager.dispose();
  });

  it('reloads quests added externally while the plugin is already running', async () => {
    const { app, files } = setup(2);
    const plugin = { app, registerEvent: vi.fn() } as unknown as Plugin;
    const manager = new NpcCatalogManager(plugin, true);
    await manager.load();
    expect(manager.entries()).toEqual([]);
    files.set('atlas-vtt/quest-catalog.json', JSON.stringify({ version: 2, entries: [entry] }));
    await (manager as unknown as { reloadRegistry(): Promise<void> }).reloadRegistry();
    expect(manager.entries()).toEqual([entry]);
    manager.dispose();
  });

  it('shares only letters from the cartas folder and keeps comments and properties private', async () => {
    const { app, files } = setup(2);
    files.set('cartas/Letter.md', '---\nprivate: SECRET_PROPERTY\n---\nDear Mira.\n%% SECRET_COMMENT %%');
    const manager = new NpcCatalogManager({ app, registerEvent: vi.fn() } as unknown as Plugin, 'letters');
    await manager.load();
    expect(manager.entries()).toEqual([]);
    const letter = { ...entry, notePath: 'cartas/Letter.md', name: 'Letter', showPortrait: false };
    await manager.save(letter);
    expect(files.has('atlas-vtt/letter-catalog.json')).toBe(true);
    expect((await manager.preview(letter))?.body).toBe('Dear Mira.');
    expect(await manager.preview(entry)).toBeNull();
    await expect(manager.save(entry)).rejects.toThrow('pasta cartas');
    manager.dispose();
  });

  it('reloads externally published letters when a player joins without a vault event', async () => {
    const { app, files } = setup(2);
    let admitted: ((player: { playerId: string }) => void) | undefined;
    const send = vi.fn();
    const session = { use: vi.fn((hooks) => { admitted = hooks.onAdmitted; return () => {}; }), getPlayers: () => [], send } as unknown as GmSession;
    const service = vi.spyOn(OnlineSessionService, 'forApp').mockReturnValue({ session } as OnlineSessionService);
    const manager = new NpcCatalogManager({ app, registerEvent: vi.fn() } as unknown as Plugin, 'letters');
    try {
      await manager.load();
      const letter = { ...entry, notePath: 'cartas/Letter.md', name: 'Letter' };
      files.set(letter.notePath, 'Public letter. %% SECRET %%');
      files.set('atlas-vtt/letter-catalog.json', JSON.stringify({ version: 2, entries: [letter] }));
      admitted!({ playerId: 'reader' });
      await vi.waitFor(() => expect(send).toHaveBeenCalledWith('reader', expect.objectContaining({ type: 'letter-catalog', entries: [expect.objectContaining({ name: 'Letter', body: 'Public letter.' })] })));
    } finally { manager.dispose(); service.mockRestore(); }
  });

  it('links quest parents using only IDs of published quests and removes revoked parent links', async () => {
    const { app, files } = setup(2);
    const parent = { ...entry, id: 'parent', notePath: 'quests/Parent.md', name: 'Parent' };
    const child = { ...entry, id: 'child', notePath: 'quests/Child.md', name: 'Child' };
    files.set(parent.notePath, 'Parent quest');
    files.set(child.notePath, '---\nparent: "[[Parent|Secret alias]]"\n---\nChild quest %% SECRET %%');
    files.set('atlas-vtt/quest-catalog.json', JSON.stringify({ version: 2, entries: [parent, child] }));
    const manager = new NpcCatalogManager({ app, registerEvent: vi.fn() } as unknown as Plugin, true);
    try {
      await manager.load();
      const snapshot = (): unknown => (manager as unknown as { published: unknown }).published;
      await vi.waitFor(() => expect(snapshot()).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'child', parentId: 'parent', body: 'Child quest' })])));
      expect(JSON.stringify(snapshot())).not.toMatch(/Secret alias|SECRET|quests\//);
      await manager.save({ ...parent, published: false });
      expect(snapshot()).toEqual([expect.objectContaining({ id: 'child' })]);
      expect(JSON.stringify(snapshot())).not.toContain('parentId');
    } finally { manager.dispose(); }
  });

});
