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

it('keeps quests and characters open together while settings replaces only the right panel', () => {
  document.body.innerHTML = '<button id="quest-catalog-button"></button><aside id="quest-catalog-panel" hidden></aside><button id="npc-catalog-button"></button><aside id="npc-catalog-panel" hidden></aside><button id="menu-button"></button><aside id="menu" hidden><button id="menu-close"></button></aside>';
  const get = (id: string): HTMLElement => document.getElementById(id)!;
  exclusiveTopPanels(document);
  new NpcCatalogView(get('quest-catalog-panel'), get('quest-catalog-button') as HTMLButtonElement, true);
  new NpcCatalogView(get('npc-catalog-panel'), get('npc-catalog-button') as HTMLButtonElement);
  new Menu(get('menu-button') as HTMLButtonElement, get('menu'), get('menu-close') as HTMLButtonElement);
  get('quest-catalog-button').click(); get('npc-catalog-button').click();
  expect(get('quest-catalog-panel').hidden).toBe(false);
  expect(get('npc-catalog-panel').hidden).toBe(false);
  get('menu-button').click();
  expect(get('npc-catalog-panel').hidden).toBe(true);
  expect(get('menu').hidden).toBe(false);
  expect(get('quest-catalog-panel').hidden).toBe(false);
  get('npc-catalog-button').click();
  expect(get('menu').hidden).toBe(true);
  expect(get('npc-catalog-panel').hidden).toBe(false);
  expect(get('quest-catalog-panel').hidden).toBe(false);
  get('quest-catalog-button').click();
  expect(get('quest-catalog-panel').hidden).toBe(true);
  expect(get('npc-catalog-panel').hidden).toBe(false);
});
