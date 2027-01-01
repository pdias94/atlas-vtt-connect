import { describe, expect, it } from 'vitest';
import { exclusiveTopPanels } from '../../../online-client/topPanels.mts';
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

  it('opens available character links from quests and characters without closing the quest', () => {
    document.body.innerHTML = '<button id="quest-catalog-button"></button><aside id="quest-catalog-panel" hidden></aside><button id="npc-catalog-button"></button><aside id="npc-catalog-panel" hidden></aside><button id="menu-button"></button><aside id="menu"><button id="menu-close"></button></aside>';
    const get = (id: string): HTMLElement => document.getElementById(id)!;
    get('menu-close').onclick = () => { get('menu').hidden = true; };
    exclusiveTopPanels(document);
    const quests = new NpcCatalogView(get('quest-catalog-panel'), get('quest-catalog-button') as HTMLButtonElement, true);
    const characters = new NpcCatalogView(get('npc-catalog-panel'), get('npc-catalog-button') as HTMLButtonElement);
    quests.setLinkResolver((target) => characters.linkAction(target));
    characters.setLinkResolver((target) => characters.linkAction(target));
    characters.update([
      { id: 'mira', name: 'Mira', body: '# Mira\nSee [[Aster]].', fields: [] },
      { id: 'aster', name: 'Aster', body: '# Aster\nAn artisan.', fields: [] },
    ]);
    quests.update([{ id: 'quest', name: 'Search', body: 'Ask **[[personagens/Mira.md|the smith]]** or [[Private]]. [Aster](personagens/Aster.md).', fields: [] }]);
    get('quest-catalog-button').click();
    (get('quest-catalog-panel').querySelector('.npc-catalog-item') as HTMLButtonElement).click();
    const links = get('quest-catalog-panel').querySelectorAll('a');
    expect([...links].map((a) => a.textContent)).toEqual(['the smith', 'Aster']);
    links[0]!.click();
    expect(get('quest-catalog-panel').hidden).toBe(false);
    expect(get('npc-catalog-panel').hidden).toBe(false);
    expect(get('menu').hidden).toBe(true);
    expect(get('npc-catalog-panel').querySelector('h3')?.textContent).toBe('Mira');
    (get('npc-catalog-panel').querySelector('a') as HTMLAnchorElement).click();
    expect(get('npc-catalog-panel').querySelector('h3')?.textContent).toBe('Aster');
    expect(characters.linkAction('javascript:alert(1)')).toBeUndefined();
    expect(characters.linkAction('https://example.com/Mira')).toBeUndefined();
    expect(characters.linkAction('Private')).toBeUndefined();
    const revoked = characters.linkAction('Mira')!;
    characters.update([]); revoked(); quests.refreshLinks();
    expect(get('quest-catalog-panel').querySelector('a')).toBeNull();
    expect(get('npc-catalog-panel').textContent).not.toContain('An artisan.');
  });

  it('lists and opens letters with search, back navigation and revocation', () => {
    document.body.innerHTML = '<button id="open"></button><aside id="letters" hidden></aside>';
    const panel = document.getElementById('letters')!;
    const view = new NpcCatalogView(panel, document.getElementById('open') as HTMLButtonElement, 'letters');
    view.update([{ id: 'letter', name: 'A letter', body: 'Dear Mira, **thank you**.', fields: [] }]);
    document.getElementById('open')!.click();
    expect(panel.querySelector('h2')?.textContent).toBe('Cartas');
    expect(panel.querySelector('input')?.placeholder).toBe('Buscar carta…');
    (panel.querySelector('.npc-catalog-item') as HTMLButtonElement).click();
    expect(panel.querySelector('article strong')?.textContent).toBe('thank you');
    expect(panel.querySelector('#letter-catalog-close')).not.toBeNull();
    (panel.querySelector('.npc-catalog-back') as HTMLButtonElement).click();
    expect(panel.querySelector('input')).not.toBeNull();
    view.update([]);
    expect(panel.textContent).toContain('O mestre ainda não liberou cartas.');
  });

});
