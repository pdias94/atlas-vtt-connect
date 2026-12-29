import { describe, expect, it } from 'vitest';
import { NpcCatalogView } from '../../../online-client/npcCatalogView.mts';

describe('NPC player menu', () => {
  it('lists released profiles without map tokens, opens details and removes revoked data', () => {
    document.body.innerHTML = '<button id="open">Personagens</button><aside id="catalog" hidden></aside>';
    const panel = document.getElementById('catalog')!; const button = document.getElementById('open') as HTMLButtonElement;
    const view = new NpcCatalogView(panel, button);
    view.update([{ id: 'npc-1', name: 'Mira', fields: [{ label: 'Ocupação', value: 'Ferreira' }] }]);
    button.click(); expect(panel.hidden).toBe(false);
    (panel.querySelector('.npc-catalog-item') as HTMLButtonElement).click();
    expect(panel.querySelector('article')?.textContent).toContain('Ferreira');
    view.update([]); expect(panel.textContent).not.toContain('Ferreira'); expect(panel.textContent).not.toContain('Mira');
  });
  it('renders public text literally rather than executing HTML or resolving note embeds', () => {
    document.body.innerHTML = '<button id="open"></button><aside id="catalog" hidden></aside>';
    const panel = document.getElementById('catalog')!; const view = new NpcCatalogView(panel, document.getElementById('open') as HTMLButtonElement);
    view.update([{ id: 'npc-1', name: '<img src=x onerror=alert(1)>', fields: [{ label: 'Aparência', value: '<script>secret()</script> ![[private.md]]' }] }]);
    (panel.querySelector('.npc-catalog-item') as HTMLButtonElement).click();
    expect(panel.querySelector('script')).toBeNull(); expect(panel.querySelector('img')).toBeNull();
    expect(panel.textContent).toContain('![[private.md]]');
  });
});
