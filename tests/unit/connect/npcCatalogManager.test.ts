import { describe, expect, it, vi } from 'vitest';
import type { Plugin } from 'obsidian';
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
});
