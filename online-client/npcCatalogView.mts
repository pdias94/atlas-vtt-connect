import { renderNoteMarkdown, type NoteLinkResolver } from './noteMarkdown.mts';
import type { PublicNpc } from '../src/app/online/npcCatalog';

export class NpcCatalogView {
  private entries: readonly PublicNpc[] = [];
  private selected: string | null = null;
  private search = '';
  private closedQuestsOpen = false;
  private resolveLink: NoteLinkResolver | undefined;
  private readonly quests: boolean;
  private readonly letters: boolean;
  constructor(private readonly panel: HTMLElement, private readonly button: HTMLButtonElement, mode: boolean | 'letters' = false) {
    this.quests = mode === true; this.letters = mode === 'letters';
    button.addEventListener('click', () => { panel.hidden = !panel.hidden; button.setAttribute('aria-expanded', String(!panel.hidden)); if (!panel.hidden) this.render(); });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !panel.hidden) { panel.hidden = true; button.setAttribute('aria-expanded', 'false'); button.focus(); } });
  }
  update(entries: readonly PublicNpc[]): void {
    this.entries = entries;
    if (!entries.some((entry) => entry.id === this.selected)) this.selected = null;
    this.render();
  }
  setLinkResolver(resolve: NoteLinkResolver): void { this.resolveLink = resolve; this.render(); }
  refreshLinks(): void { this.render(); }
  linkAction(target: string): (() => void) | undefined {
    if (this.quests || this.letters || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(target.trim())) return undefined;
    let name: string;
    try { name = decodeURIComponent(target.trim().replace(/^<|>$/g, '')).split('#')[0]!.replace(/\\/g, '/').split('/').pop()!.replace(/\.md$/i, '').normalize('NFC').toLocaleLowerCase(); } catch { return undefined; }
    const matches = this.entries.filter((entry) => entry.name.normalize('NFC').toLocaleLowerCase() === name);
    const entry = matches.length === 1 ? matches[0] : undefined;
    return entry ? () => this.openEntry(entry.id) : undefined;
  }
  private openEntry(id: string): void {
    if (!this.entries.some((entry) => entry.id === id)) return;
    if (this.panel.hidden) this.button.click();
    this.selected = id; this.render();
    this.panel.querySelector<HTMLButtonElement>('.npc-catalog-back')?.focus();
  }
  private status(status: string): string { return ({ open: 'Aberta', active: 'Em andamento', done: 'Concluída', failed: 'Falhada' } as Record<string, string>)[status] ?? status; }
  private render(): void {
    const doc = this.panel.ownerDocument;
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string): HTMLElementTagNameMap[K] => { const el = doc.createElement(tag); if (text !== undefined) el.textContent = text; return el; };
    const header = make('div'); header.className = 'sheet-header'; header.append(make('h2', this.letters ? 'Cartas' : this.quests ? 'Missões' : 'Personagens'));
    const close = make('button', '×'); close.id = this.letters ? 'letter-catalog-close' : this.quests ? 'quest-catalog-close' : 'npc-catalog-close'; close.type = 'button'; close.className = 'icon-button'; close.setAttribute('aria-label', this.letters ? 'Fechar cartas' : this.quests ? 'Fechar missões' : 'Fechar personagens'); close.onclick = () => { this.panel.hidden = true; this.button.setAttribute('aria-expanded', 'false'); this.button.focus(); }; header.append(close);
    const body = make('div'); body.className = 'npc-catalog-body';
    const selected = this.entries.find((entry) => entry.id === this.selected);
    if (!selected) {
      const search = make('input'); search.type = 'search'; search.placeholder = this.letters ? 'Buscar carta…' : this.quests ? 'Buscar missão…' : 'Buscar personagem…'; search.setAttribute('aria-label', this.letters ? 'Buscar carta' : this.quests ? 'Buscar missão' : 'Buscar personagem'); search.value = this.search;
      const list = make('div'); list.className = 'npc-catalog-list';
      const paintList = (): void => {
        list.replaceChildren(); const matches = this.entries.filter((entry) => entry.name.toLocaleLowerCase().includes(this.search.toLocaleLowerCase()));
        if (!matches.length) list.append(make('p', this.entries.length ? (this.letters ? 'Nenhuma carta encontrada.' : this.quests ? 'Nenhuma missão encontrada.' : 'Nenhum personagem encontrado.') : this.letters ? 'O mestre ainda não liberou cartas.' : this.quests ? 'O mestre ainda não liberou missões.' : 'O mestre ainda não liberou personagens.'));
        const appendItem = (entry: PublicNpc, parent: HTMLElement): void => {
          const item = make('button'); item.type = 'button'; item.className = (this.quests || this.letters) ? 'npc-catalog-item quest-catalog-item' : 'npc-catalog-item'; item.dataset.npcId = entry.id; item.setAttribute('aria-pressed', String(entry.id === this.selected));
          if (entry.portrait) { const img = make('img'); img.src = entry.portrait; img.alt = ''; item.append(img); }
          item.append(make('span', entry.name + (this.quests && entry.kind === 'main' ? ' (principal)' : '')));
          if (entry.status === 'done' || entry.status === 'failed') item.append(make('small', this.status(entry.status)));
          item.onclick = () => { this.selected = entry.id; this.render(); this.panel.querySelector<HTMLButtonElement>('.npc-catalog-back')?.focus(); }; parent.append(item);
        };
        if (!this.quests) { for (const entry of matches) appendItem(entry, list); return; }
        const closed = matches.filter((entry) => entry.status === 'done' || entry.status === 'failed');
        for (const entry of matches) if (entry.status !== 'done' && entry.status !== 'failed') appendItem(entry, list);
        if (closed.length) {
          const group = make('details'); group.className = 'quest-catalog-closed'; group.open = this.closedQuestsOpen;
          group.append(make('summary', `Concluídas e falhadas (${closed.length})`));
          const archived = make('div'); archived.className = 'npc-catalog-list';
          for (const entry of closed) appendItem(entry, archived);
          group.append(archived); group.ontoggle = () => { this.closedQuestsOpen = group.open; }; list.append(group);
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
      if (this.quests || this.letters || selected.body === undefined) detail.append(make('h3', selected.name + (this.quests && selected.kind === 'main' ? ' (principal)' : '')));
      if (selected.status === 'done' || selected.status === 'failed') detail.append(make('p', this.status(selected.status)));
      if (selected.body !== undefined) { const note = make('div'); renderNoteMarkdown(selected.body, note, this.resolveLink); detail.append(note); if (selected.cut) detail.append(make('p', 'Texto limitado a 96 KB.')); }
      if (selected.body === undefined && !selected.fields.length) detail.append(make('p', 'Nenhuma informação adicional foi liberada.'));
      for (const field of selected.fields) { detail.append(make('h4', field.label), make('p', field.value)); }
      body.append(detail);
    }
    this.panel.replaceChildren(header, body);
  }
}
