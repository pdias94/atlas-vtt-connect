import { renderNoteMarkdown } from './noteMarkdown.mts';
import type { PublicNpc } from '../src/app/online/npcCatalog';

export class NpcCatalogView {
  private entries: readonly PublicNpc[] = [];
  private selected: string | null = null;
  private search = '';
  constructor(private readonly panel: HTMLElement, private readonly button: HTMLButtonElement, private readonly quests = false) {
    button.addEventListener('click', () => { panel.hidden = !panel.hidden; button.setAttribute('aria-expanded', String(!panel.hidden)); if (!panel.hidden) this.render(); });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !panel.hidden) { panel.hidden = true; button.setAttribute('aria-expanded', 'false'); button.focus(); } });
  }
  update(entries: readonly PublicNpc[]): void {
    this.entries = entries;
    if (!entries.some((entry) => entry.id === this.selected)) this.selected = null;
    this.render();
  }
  private status(status: string): string { return ({ open: 'Aberta', active: 'Em andamento', done: 'Concluída', failed: 'Fracassada' } as Record<string, string>)[status] ?? status; }
  private render(): void {
    const doc = this.panel.ownerDocument;
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string): HTMLElementTagNameMap[K] => { const el = doc.createElement(tag); if (text !== undefined) el.textContent = text; return el; };
    const header = make('div'); header.className = 'sheet-header'; header.append(make('h2', this.quests ? 'Missões' : 'Personagens'));
    const close = make('button', '×'); close.id = this.quests ? 'quest-catalog-close' : 'npc-catalog-close'; close.type = 'button'; close.className = 'icon-button'; close.setAttribute('aria-label', this.quests ? 'Fechar missões' : 'Fechar personagens'); close.onclick = () => { this.panel.hidden = true; this.button.setAttribute('aria-expanded', 'false'); this.button.focus(); }; header.append(close);
    const body = make('div'); body.className = 'npc-catalog-body';
    const selected = this.entries.find((entry) => entry.id === this.selected);
    if (!selected) {
      const search = make('input'); search.type = 'search'; search.placeholder = this.quests ? 'Buscar missão…' : 'Buscar personagem…'; search.setAttribute('aria-label', this.quests ? 'Buscar missão' : 'Buscar personagem'); search.value = this.search;
      const list = make('div'); list.className = 'npc-catalog-list';
      const paintList = (): void => {
        list.replaceChildren(); const matches = this.entries.filter((entry) => entry.name.toLocaleLowerCase().includes(this.search.toLocaleLowerCase()));
        if (!matches.length) list.append(make('p', this.entries.length ? (this.quests ? 'Nenhuma missão encontrada.' : 'Nenhum personagem encontrado.') : this.quests ? 'O mestre ainda não liberou missões.' : 'O mestre ainda não liberou personagens.'));
        for (const entry of matches) {
          const item = make('button'); item.type = 'button'; item.className = 'npc-catalog-item'; item.dataset.npcId = entry.id; item.setAttribute('aria-pressed', String(entry.id === this.selected));
          if (entry.portrait) { const img = make('img'); img.src = entry.portrait; img.alt = ''; item.append(img); }
          item.append(make('span', entry.name));
          if (entry.status) item.append(make('small', this.status(entry.status))); item.onclick = () => { this.selected = entry.id; this.render(); this.panel.querySelector<HTMLButtonElement>('.npc-catalog-back')?.focus(); }; list.append(item);
        }
      };
      search.oninput = () => { this.search = search.value; paintList(); }; paintList(); body.append(search, list);
    }
    if (selected) {
      const back = make('button', '← Voltar'); back.type = 'button'; back.className = 'npc-catalog-back';
      back.onclick = () => { const previous = selected.id; this.selected = null; this.render(); const items = this.panel.querySelectorAll<HTMLButtonElement>('.npc-catalog-item'); for (const item of items) if (item.dataset.npcId === previous) item.focus(); };
      body.append(back);
      const detail = make('article'); detail.className = 'npc-catalog-detail';
      if (selected.portrait) { const img = make('img'); img.src = selected.portrait; img.alt = selected.name; detail.append(img); }
      if (this.quests || selected.body === undefined) detail.append(make('h3', selected.name));
      if (selected.status) detail.append(make('p', this.status(selected.status)));
      if (selected.body !== undefined) { const note = make('div'); renderNoteMarkdown(selected.body, note); detail.append(note); if (selected.cut) detail.append(make('p', 'Texto limitado a 96 KB.')); }
      if (selected.body === undefined && !selected.fields.length) detail.append(make('p', 'Nenhuma informação adicional foi liberada.'));
      for (const field of selected.fields) { detail.append(make('h4', field.label), make('p', field.value)); }
      body.append(detail);
    }
    this.panel.replaceChildren(header, body);
  }
}
