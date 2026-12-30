import { describe, expect, it } from 'vitest';
import { NpcCatalogView } from '../../../online-client/npcCatalogView.mts';

describe('NPC player menu', () => {
  it('lists released profiles without map tokens, opens details and removes revoked data', () => {
    document.body.innerHTML = '<button id="open">Personagens</button><aside id="catalog" hidden></aside>';
    const panel = document.getElementById('catalog')!; const button = document.getElementById('open') as HTMLButtonElement;
    const view = new NpcCatalogView(panel, button);
    view.update([{ id: 'npc-1', name: 'Mira', fields: [], body: '# Mira\n## Ofício\n**Ferreira**' }]);
    button.click(); expect(panel.hidden).toBe(false);
    (panel.querySelector('.npc-catalog-item') as HTMLButtonElement).click();
    expect(panel.querySelector('article strong')?.textContent).toBe('Ferreira');
    expect(panel.querySelector('article h3')?.textContent).toBe('Mira');
    expect(panel.querySelector('article > h3')).toBeNull();
    expect(panel.querySelector('input')).toBeNull();
    expect(panel.querySelector('.npc-catalog-list')).toBeNull();
    (panel.querySelector('.npc-catalog-back') as HTMLButtonElement).click();
    expect(panel.querySelector('article')).toBeNull();
    expect(panel.querySelector('input')).not.toBeNull();
    expect(document.activeElement).toBe(panel.querySelector('.npc-catalog-item'));
    (panel.querySelector('.npc-catalog-item') as HTMLButtonElement).click();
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
  it('shows quest status and note content with back navigation', () => {
    document.body.innerHTML = '<button id="open"></button><aside id="quests"></aside>';
    const panel = document.getElementById('quests')!;
    const view = new NpcCatalogView(panel, document.getElementById('open') as HTMLButtonElement, true);
    view.update([{ id: 'quest-1', name: 'Where is Mira?', body: '### Objetivos\nFind Mira.', fields: [], status: 'done' }]);
    expect(panel.textContent).toContain('Concluída');
    (panel.querySelector('.npc-catalog-item') as HTMLButtonElement).click();
    expect(panel.querySelector('article')?.textContent).toContain('Find Mira.');
    expect(panel.querySelector('#quest-catalog-close')).not.toBeNull();
    (panel.querySelector('.npc-catalog-back') as HTMLButtonElement).click();
    expect(panel.querySelector('input')?.getAttribute('placeholder')).toBe('Buscar missão…');
  });

  it('groups finished quests in a collapsed section and hides open status labels', () => {
    document.body.innerHTML = '<button id="open"></button><aside id="quests"></aside>';
    const panel = document.getElementById('quests')!;
    const view = new NpcCatalogView(panel, document.getElementById('open') as HTMLButtonElement, true);
    view.update([
      { id: 'open', name: 'Find Mira', fields: [], status: 'open', kind: 'main' },
      { id: 'done', name: 'Delivered', fields: [], status: 'done' },
      { id: 'failed', name: 'Lost shipment', fields: [], status: 'failed' },
    ]);
    const group = panel.querySelector('details')!;
    expect(group.open).toBe(false);
    expect(group.querySelectorAll('button')).toHaveLength(2);
    expect(group.textContent).toContain('Concluída');
    expect(group.textContent).toContain('Falhada');
    expect(panel.textContent).not.toContain('Aberta');
    expect(panel.querySelector('.npc-catalog-list > button')?.textContent).toBe('Find Mira (principal)');
    group.open = true; group.dispatchEvent(new Event('toggle'));
    (group.querySelector('button') as HTMLButtonElement).click();
    (panel.querySelector('.npc-catalog-back') as HTMLButtonElement).click();
    expect(panel.querySelector('details')?.open).toBe(true);
  });

});
