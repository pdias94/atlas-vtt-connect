import { FuzzySuggestModal, Modal, Notice, Setting, TFile, parseYaml, type App, type Plugin } from 'obsidian';
import { OnlineSessionService } from '../app/online/OnlineSessionService';
import { onlineSessionStore } from '../app/online/onlineSessionStore';
import type { GmSession } from '../app/online/GmSession';
import { catalogParts, NPC_LIMITS, publicNpc, type NpcDraft, type PublicNpc } from '../app/online/npcCatalog';

import { withoutComments, withoutFrontmatter } from '../app/online/tools/pinNotes';
import { renderNoteMarkdown } from '../../online-client/noteMarkdown.mts';


const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
function newDraft(note: TFile): NpcDraft {
  return { id: crypto.randomUUID(), notePath: note.path, name: note.basename, published: false, portraitPath: '', showPortrait: true };
}
function validDraft(value: unknown): value is NpcDraft {
  if (!value || typeof value !== 'object') return false;
  const d = value as NpcDraft;
  return typeof d.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(d.id) && typeof d.name === 'string' && d.name.length <= NPC_LIMITS.name
    && typeof d.notePath === 'string' && typeof d.portraitPath === 'string' && typeof d.published === 'boolean' && typeof d.showPortrait === 'boolean';
}
class FilePicker extends FuzzySuggestModal<TFile> {
  constructor(app: App, private readonly images: boolean, private readonly choose: (file: TFile) => void, private readonly quests = false, private readonly letters = false) { super(app); this.setPlaceholder(images ? 'Escolha um retrato do cofre' : this.letters ? 'Escolha uma carta' : this.quests ? 'Escolha uma missão' : 'Escolha a nota do NPC'); }
  getItems(): TFile[] { return this.app.vault.getFiles().filter((file) => this.images ? /^(png|jpg|jpeg|webp)$/i.test(file.extension) : file.extension === 'md' && (!this.letters || file.path.startsWith('cartas/')) && (!this.quests || this.app.metadataCache.getFileCache(file)?.frontmatter?.['atlas-type'] === 'quest')); }
  getItemText(file: TFile): string { return file.path; }
  onChooseItem(file: TFile): void { this.choose(file); }
}

/** Drafts stay in the vault. Only publicNpc's explicit projection reaches admitted players. */
export class NpcCatalogManager {
  private drafts: NpcDraft[] = [];
  private published: PublicNpc[] = [];
  private revision = Date.now();
  private generation = 0;
  private session: GmSession | null = null;
  private detach: (() => void) | null = null;
  private stopStore: (() => void) | null = null;
  private loadError = false;
  readonly quests: boolean;
  readonly letters: boolean;
  constructor(private readonly plugin: Plugin, mode: boolean | 'letters' = false) { this.quests = mode === true; this.letters = mode === 'letters'; }
  private get catalogFile(): string { return this.letters ? 'atlas-vtt/letter-catalog.json' : this.quests ? 'atlas-vtt/quest-catalog.json' : 'atlas-vtt/npc-catalog.json'; }
  get app(): App { return this.plugin.app; }
  entries(): NpcDraft[] { return copy(this.drafts); }
  async load(): Promise<void> {
    try {
      if (await this.app.vault.adapter.exists(this.catalogFile)) {
        const raw: unknown = JSON.parse(await this.app.vault.adapter.read(this.catalogFile));
        const data = raw as { version?: unknown; entries?: unknown } | null;
        if ((data?.version !== 1 && data?.version !== 2) || !Array.isArray(data.entries) || data.entries.length > NPC_LIMITS.entries || !data.entries.every(validDraft)
          || new Set(data.entries.map((entry: NpcDraft) => entry.id)).size !== data.entries.length) throw new Error('Formato de catálogo inválido.');
        this.drafts = data.entries.map((entry: NpcDraft) => ({ id: entry.id, notePath: entry.notePath, name: entry.name, published: data.version === 2 && entry.published, portraitPath: entry.portraitPath, showPortrait: entry.showPortrait }));
        if (data.version === 1) {
          await this.persist(this.drafts);
          new Notice('O catálogo agora usa as notas. Confira a prévia e libere novamente os personagens; esconda os segredos entre %% e %%.', 15000);
        }
      }
      await this.refresh();
    } catch (error) { this.loadError = true; new Notice(`Não foi possível ler ${this.catalogFile}. Restaure o arquivo antes de salvar o catálogo. ${String(error)}`, 10000); }
    this.plugin.registerEvent(this.app.vault.on('create', (file) => {
      if (file.path === this.catalogFile) void this.reloadRegistry();
    }));
    this.plugin.registerEvent(this.app.vault.on('modify', (file) => {
      if (file.path === this.catalogFile) { void this.reloadRegistry(); return; }
      if (this.drafts.some((entry) => entry.notePath === file.path || entry.portraitPath === file.path)) void this.refresh();
    }));
    this.plugin.registerEvent(this.app.vault.on('delete', (file) => {
      if (this.drafts.some((entry) => entry.notePath === file.path)) void this.refresh();
    }));
    this.plugin.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
      if (!this.drafts.some((entry) => entry.notePath === oldPath || entry.portraitPath === oldPath)) return;
      const next = this.entries();
      for (const entry of next) {
        if (entry.notePath === oldPath) { entry.notePath = file.path; if (file instanceof TFile) entry.name = file.basename; }
        if (entry.portraitPath === oldPath) entry.portraitPath = file.path;
      }
      void this.persist(next).then(() => this.refresh()).catch((error: unknown) => new Notice(String(error)));
    }));
    this.app.workspace.onLayoutReady(() => { void this.refresh(); });
    this.stopStore = onlineSessionStore.subscribe(() => this.syncSession()); this.syncSession();
  }
  open(): void { void this.reloadRegistry().then(() => new CatalogModal(this).open()); }
  private async reloadRegistry(): Promise<void> {
    try {
      if (!await this.app.vault.adapter.exists(this.catalogFile)) return;
      const data: unknown = JSON.parse(await this.app.vault.adapter.read(this.catalogFile));
      if (!data || typeof data !== 'object' || !('version' in data) || data.version !== 2 || !('entries' in data) || !Array.isArray(data.entries)
        || data.entries.length > NPC_LIMITS.entries || !data.entries.every(validDraft)
        || new Set(data.entries.map((entry: NpcDraft) => entry.id)).size !== data.entries.length) throw new Error('Formato de catálogo inválido.');
      this.drafts = copy(data.entries); this.loadError = false;
      await this.refresh();
    } catch (error) { new Notice(`Não foi possível atualizar o catálogo: ${String(error)}`, 10000); }
  }
  private syncSession(): void {
    const current = OnlineSessionService.forApp(this.app)?.session ?? null;
    if (current === this.session) return;
    this.detach?.(); this.detach = null; this.session = current;
    if (current) {
      this.detach = current.use({ onAdmitted: (player) => {
        // JSON changes made outside Obsidian may not emit vault events.
        void this.reloadRegistry().then(() => { if (this.session === current) this.send(player.playerId); });
      } });
      void this.reloadRegistry();
    }
  }
  private send(playerId: string): void { for (const part of catalogParts(this.published, this.revision)) this.session?.send(playerId, { v: 1, type: this.letters ? 'letter-catalog' : this.quests ? 'quest-catalog' : 'npc-catalog', ...part }); }
  private broadcast(): void { for (const player of this.session?.getPlayers() ?? []) if (player.status === 'admitted') this.send(player.playerId); }
  private nextRevision(): void { this.revision = Math.max(Date.now(), this.revision + 1); }
  private async refresh(): Promise<void> {
    const generation = ++this.generation;
    // Immediately remove revoked data while any new portraits are being prepared.
    this.published = []; this.nextRevision(); this.broadcast();
    const next: PublicNpc[] = [];
    for (const draft of copy(this.drafts)) {
      if (!draft.published) continue;
      const entry = await this.preview(draft); if (entry) next.push(entry);
    }
    if (generation !== this.generation) return;
    if (this.quests) await this.linkQuestParents(next);
    if (generation !== this.generation) return;
    this.published = next.sort((a, b) => (this.letters ? (b.createdAt ?? 0) - (a.createdAt ?? 0) : this.quests ? (a.createdAt ?? 0) - (b.createdAt ?? 0) : 0) || a.name.localeCompare(b.name)); this.nextRevision(); this.broadcast();
  }
  private async linkQuestParents(entries: PublicNpc[]): Promise<void> {
    const publicIds = new Set(entries.map((entry) => entry.id));
    const publishedDrafts = this.drafts.filter((draft) => publicIds.has(draft.id));
    for (const entry of entries) {
      const draft = publishedDrafts.find((item) => item.id === entry.id);
      const file = draft && this.app.vault.getAbstractFileByPath(draft.notePath);
      if (!(file instanceof TFile)) continue;
      try {
        const markdown = await this.app.vault.read(file);
        const header = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown.replace(/^\uFEFF/, ''));
        const properties: unknown = header ? parseYaml(header[1]!) : null;
        if (!properties || typeof properties !== 'object' || !('parent' in properties) || typeof properties.parent !== 'string') continue;
        const reference = properties.parent.trim().replace(/^\[\[|\]\]$/g, '').split('|')[0]!.split('#')[0]!.trim();
        if (!reference || /^(?:[a-z]+:|\/\/)/i.test(reference)) continue;
        const resolved = this.app.metadataCache.getFirstLinkpathDest(reference, file.path);
        const normalize = (path: string): string => path.replace(/\\/g, '/').replace(/\.md$/i, '').normalize('NFC');
        const candidates = resolved instanceof TFile
          ? publishedDrafts.filter((item) => item.notePath === resolved.path)
          : publishedDrafts.filter((item) => normalize(item.notePath) === normalize(reference)
            || (!reference.includes('/') && normalize(item.notePath).split('/').pop() === normalize(reference)));
        const parent = candidates.length === 1 ? candidates[0] : undefined;
        // Send only public catalogue IDs: no paths or unpublished parent titles.
        if (parent && parent.id !== entry.id) entry.parentId = parent.id;
      } catch { /* An invalid link must not hide the quest itself. */ }
    }
  }

  async preview(draft: NpcDraft): Promise<PublicNpc | null> {
    const file = this.app.vault.getAbstractFileByPath(draft.notePath);
    if (!(file instanceof TFile) || file.extension !== 'md' || (this.letters && !file.path.startsWith('cartas/'))) return null;
    try {
      const markdown = await this.app.vault.read(file);
      const portraitPath = draft.portraitPath || this.notePortrait(file, markdown);
      const portrait = draft.showPortrait && portraitPath ? await this.portrait(portraitPath) : undefined;
      const entry = publicNpc({ ...draft, name: file.basename }, markdown, portrait);
      if (entry && (this.quests || this.letters)) entry.createdAt = Math.max(0, Math.trunc(file.stat.ctime));
      if (entry && this.quests) {
        const header = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown.replace(/^\uFEFF/, ''));
        const properties: unknown = header ? parseYaml(header[1]!) : null;
        if (properties && typeof properties === 'object' && 'kind' in properties && (properties.kind === 'main' || properties.kind === 'side')) entry.kind = properties.kind;
        if (properties && typeof properties === 'object' && 'status' in properties && ['open', 'active', 'done', 'failed'].includes(String(properties.status))) entry.status = properties.status as 'open' | 'active' | 'done' | 'failed';
      }
      return entry;
    } catch { return null; }
  }
  private notePortrait(file: TFile, markdown: string): string {
    const source = markdown.replace(/^\uFEFF/, '');
    let image = '';
    const header = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source);
    if (header) {
      try {
        const properties: unknown = parseYaml(header[1]!);
        if (properties && typeof properties === 'object' && 'image' in properties && typeof properties.image === 'string') image = properties.image;
      } catch { /* Invalid properties must not prevent publishing the public note. */ }
    }
    if (!image) {
      const visible = withoutComments(withoutFrontmatter(source));
      image = /!\[\[([^\]\n]+)\]\]/.exec(visible)?.[1]?.split('|')[0] ?? /!\[[^\]\n]*\]\(([^)\n]+)\)/.exec(visible)?.[1] ?? '';
    }
    image = image.trim().replace(/^!?(?:\[\[)(.*?)\]\]$/, '$1').split('|')[0]?.trim() ?? '';
    if (!image || /^(?:[a-z]+:|\/\/)/i.test(image)) return '';
    try { image = decodeURIComponent(image.replace(/^<|>$/g, '')); } catch { return ''; }
    const direct = this.app.vault.getAbstractFileByPath(image);
    const resolved = direct instanceof TFile ? direct : this.app.metadataCache.getFirstLinkpathDest(image, file.path);
    return resolved instanceof TFile && /^(png|jpg|jpeg|webp)$/i.test(resolved.extension) ? resolved.path : '';
  }
  private async portrait(filePath: string): Promise<string | undefined> {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile) || !/^(png|jpg|jpeg|webp)$/i.test(file.extension) || file.stat.size > 10 * 1024 * 1024) return undefined;
    let image: ImageBitmap | null = null;
    try {
      image = await createImageBitmap(new Blob([await this.app.vault.readBinary(file)]));
      const canvas = createEl('canvas'); const scale = Math.min(1, 192 / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext('2d'); if (!ctx) return undefined; ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/webp', 0.75); return url.length <= NPC_LIMITS.portrait ? url : undefined;
    } catch { return undefined; } finally { image?.close(); }
  }
  async save(draft: NpcDraft): Promise<void> {
    if (this.loadError) throw new Error('O catálogo original não pôde ser lido; ele não será sobrescrito.');
    if (this.letters && !(this.app.vault.getAbstractFileByPath(draft.notePath) instanceof TFile && draft.notePath.startsWith('cartas/') && draft.notePath.endsWith('.md'))) throw new Error('Selecione uma nota .md na pasta cartas.');
    if (!validDraft(draft) || !draft.name.trim()) throw new Error('Confira o nome e os campos públicos.');
    const next = this.drafts.filter((entry) => entry.id !== draft.id); next.push(copy(draft));
    if (next.length > NPC_LIMITS.entries) throw new Error(`Limite de ${NPC_LIMITS.entries} personagens no catálogo.`);
    await this.persist(next); await this.refresh();
  }
  async remove(id: string): Promise<void> { if (this.loadError) throw new Error('Restaure o catálogo antes de alterá-lo.'); await this.persist(this.drafts.filter((entry) => entry.id !== id)); await this.refresh(); }
  private async persist(next: NpcDraft[]): Promise<void> {
    if (!await this.app.vault.adapter.exists('atlas-vtt')) await this.app.vault.adapter.mkdir('atlas-vtt');
    const json = JSON.stringify({ version: 2, entries: next }, null, 2) + '\n';
    if (await this.app.vault.adapter.exists(this.catalogFile)) await this.app.vault.adapter.write(this.catalogFile + '.bak', await this.app.vault.adapter.read(this.catalogFile));
    await this.app.vault.adapter.write(this.catalogFile, json); this.drafts = copy(next);
  }
  dispose(): void { this.generation++; this.stopStore?.(); this.detach?.(); this.session = null; }
}

class CatalogModal extends Modal {
  private draft: NpcDraft | null = null;
  private saving = false;
  constructor(private readonly manager: NpcCatalogManager) { super(manager.app); }
  onOpen(): void { this.modalEl.addClass('connect-npc-manager'); this.draw(); }
  private draw(): void {
    const el = this.contentEl; el.empty(); el.createEl('h2', { text: this.manager.letters ? 'Cartas para os jogadores' : this.manager.quests ? 'Missões para os jogadores' : 'Personagens para os jogadores' });
    el.createEl('p', { text: 'Escolha quais notas os jogadores podem abrir. O texto da própria nota será exibido; esconda suas anotações entre %% e %%. As propriedades YAML ficam ocultas. Alterações nas notas são atualizadas automaticamente.' });
    const entries = this.manager.entries().sort((a, b) => a.name.localeCompare(b.name));
    new Setting(el).setName(this.manager.letters ? 'Carta cadastrada' : this.manager.quests ? 'Missão cadastrada' : 'Personagem cadastrado').addDropdown((drop) => {
      drop.addOption('', this.manager.letters ? 'Selecione uma carta…' : this.manager.quests ? 'Selecione uma missão…' : 'Selecione um personagem…'); for (const entry of entries) drop.addOption(entry.id, `${entry.published ? '●' : '○'} ${entry.name}`);
      drop.setValue(this.draft?.id ?? '').onChange((id) => { this.draft = entries.find((entry) => entry.id === id) ?? null; this.draw(); });
    }).addButton((button) => button.setButtonText(this.manager.letters ? 'Adicionar carta' : this.manager.quests ? 'Adicionar missão' : 'Adicionar personagem').onClick(() => new FilePicker(this.app, false, (file) => { this.draft = newDraft(file); if (this.manager.quests || this.manager.letters) this.draft.showPortrait = false; this.draw(); }, this.manager.quests, this.manager.letters).open()));
    const d = this.draft; if (!d) return;
    el.createEl('p', { text: `Nota vinculada (somente para o mestre): ${d.notePath}` });
    new Setting(el).setName(this.manager.letters ? 'Editar a carta original' : 'Editar a ficha original').addButton((button) => button.setButtonText('Abrir nota').onClick(() => { void this.app.workspace.openLinkText(d.notePath, '', true); }));
    new Setting(el).setName('Disponível aos jogadores').setDesc('Desative para retirar este conteúdo do catálogo. Salve para aplicar.').addToggle((toggle) => toggle.setValue(d.published).onChange((value) => { d.published = value; }));
    if (!this.manager.quests && !this.manager.letters) {
    new Setting(el).setName('Exibir retrato').addToggle((toggle) => toggle.setValue(d.showPortrait).onChange((value) => { d.showPortrait = value; }));
    new Setting(el).setName('Imagem do retrato').setDesc(d.portraitPath || 'Usa a imagem da ficha ou da parte visível da nota.').addButton((button) => button.setButtonText('Escolher imagem').onClick(() => new FilePicker(this.app, true, (file) => { d.portraitPath = file.path; this.draw(); }).open()));
    }
    el.createEl('h3', { text: 'Prévia para os jogadores' });
    const preview = el.createDiv();
    preview.setText('Carregando…');
    void this.manager.preview({ ...d, published: true }).then((entry) => {
      if (!preview.isConnected) return;
      preview.empty();
      if (!entry) { preview.setText('Nota indisponível ou propriedades incompletas.'); return; }
      if (entry.portrait) preview.createEl('img', { attr: { src: entry.portrait, alt: entry.name, width: '160' } });
      renderNoteMarkdown(entry.body ?? '', preview);
      if (entry.cut) preview.createEl('p', { text: 'Texto limitado a 96 quilobytes.' });
    });
    new Setting(el).addButton((button) => button.setButtonText('Salvar e atualizar jogadores').setCta().onClick(() => { void this.perform(() => this.manager.save(d)); }))
      .addButton((button) => button.setButtonText('Remover do catálogo').onClick(() => { void this.perform(async () => { await this.manager.remove(d.id); this.draft = null; }); }));
    el.createEl('p', { text: 'Os perfis ficam neste cofre, não na página web. Uma cópia anterior do catálogo é preservada em npc-catalog.json.bak.' });
  }
  private async perform(action: () => Promise<void>): Promise<void> {
    if (this.saving) return; this.saving = true;
    try { await action(); new Notice('Catálogo atualizado.'); this.draw(); } catch (error) { new Notice(String(error), 10000); } finally { this.saving = false; }
  }
}
