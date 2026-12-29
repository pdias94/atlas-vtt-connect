import { expect, it } from 'vitest';
import { exclusiveTopPanels } from '../../../online-client/topPanels.mts';
import { NpcCatalogView } from '../../../online-client/npcCatalogView.mts';
import { Menu } from '../../../online-client/menu.mts';

it('switches panels through their close controls and keeps repeated toggles working', () => {
  document.body.innerHTML = '<button id="npc-catalog-button"></button><aside id="npc-catalog-panel" hidden></aside><button id="menu-button"></button><aside id="menu" hidden><button id="menu-close"></button></aside>';
  const get = (id: string): HTMLElement => document.getElementById(id)!;
  exclusiveTopPanels(document);
  new NpcCatalogView(get('npc-catalog-panel'), get('npc-catalog-button') as HTMLButtonElement);
  new Menu(get('menu-button') as HTMLButtonElement, get('menu'), get('menu-close') as HTMLButtonElement);
  get('npc-catalog-button').click();
  expect(get('npc-catalog-panel').hidden).toBe(false);
  get('menu-button').click();
  expect(get('npc-catalog-panel').hidden).toBe(true);
  expect(get('npc-catalog-button').getAttribute('aria-expanded')).toBe('false');
  expect(get('menu').hidden).toBe(false);
  get('npc-catalog-button').click();
  expect(get('menu').hidden).toBe(true);
  expect(get('menu-button').getAttribute('aria-expanded')).toBe('false');
  expect(get('npc-catalog-panel').hidden).toBe(false);
  get('npc-catalog-button').click();
  expect(get('npc-catalog-panel').hidden).toBe(true);
  get('menu-button').click();
  expect(get('menu').hidden).toBe(false);
});
