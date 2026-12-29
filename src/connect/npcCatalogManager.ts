import { FuzzySuggestModal, Modal, Notice, Setting, TFile, type App, type Plugin } from 'obsidian';
import { OnlineSessionService } from '../app/online/OnlineSessionService';
import { onlineSessionStore } from '../app/online/onlineSessionStore';
import type { GmSession } from '../app/online/GmSession';
import { catalogParts, NPC_FIELDS, NPC_LABELS, NPC_LIMITS, publicNpc, type NpcDraft, type PublicNpc } from '../app/online/npcCatalog';

const CATALOG_FILE = 'atlas-vtt/npc-catalog.json';
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
function newDraft(note: TFile): NpcDraft {
  return { id: crypto.randomUUID(), notePath: note.path, name: note.basename, published: false, portraitPath: '', showPortrait: true,
    values: { occupation: '', location: '', appearance: '', description: '' }, shown: { occupation: true, location: true, appearance: true, description: true } };
}
function validDraft(value: unknown): value is NpcDraft {
  if (!value || typeof value !== 'object') return false;
  const d = value as NpcDraft;
  return typeof d.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(d.id) && typeof d.name === 'string' && d.name.length <= NPC_LIMITS.name
    && typeof d.notePath === 'string' && typeof d.portraitPath === 'string' && typeof d.published === 'boolean' && typeof d.showPortrait === 'boolean'
    && !!d.values && !!d.shown && NPC_FIELDS.every((key) => typeof d.values[key] === 'string' && d.values[key].length <= NPC_LIMITS.value && typeof d.shown[key] === 'boolean');
}
class FilePicker extends FuzzySuggestModal<TFile> {
  constructor(app: App, private readonly images: boolean, private readonly choose: (file: TFile) => void) { super(app); this.setPlaceholder(images ? 'Escolha um retrato do cofre' : 'Escolha a nota do NPC'); }
  getItems(): TFile[] { return this.app.vault.getFiles().filter((file) => this.images ? /^(png|jpg|jpeg|webp)$/i.test(file.extension) : file.extension === 'md'); }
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
  constructor(private readonly plugin: Plugin) {}
  get app(): App { return this.plugin.app; }
  entries(): NpcDraft[] { return copy(this.drafts); }
  async load(): Promise<void> {
    try {
      if (await this.app.vault.adapter.exists(CATALOG_FILE)) {
        const raw: unknown = JSON.parse(await this.app.vault.adapter.read(CATALOG_FILE));
        const data = raw as { version?: unknown; entries?: unknown } | null;
        if (data?.version !== 1 || !Array.isArray(data.entries) || data.entries.length > NPC_LIMITS.entries || !data.entries.every(validDraft)
          || new Set(data.entries.map((entry: NpcDraft) => entry.id)).size !== data.entries.length) throw new Error('Formato de catálogo inválido.');
        this.drafts = data.entries;
      }
      await this.refresh();
    } catch (error) { this.loadError = true; new Notice(`Não foi possível ler ${CATALOG_FILE}. Restaure o arquivo antes de salvar o catálogo. ${String(error)}`, 10000); }
    this.stopStore = onlineSessionStore.subscribe(() => this.syncSession()); this.syncSession();
  }
  open(): void { new CatalogModal(this).open(); }
  private syncSession(): void {
    const current = OnlineSessionService.forApp(this.app)?.session ?? null;
    if (current === this.session) return;
    this.detach?.(); this.detach = null; this.session = current;
    if (current) { this.detach = current.use({ onAdmitted: (player) => this.send(player.playerId) }); this.broadcast(); }
  }
  private send(playerId: string): void { for (const part of catalogParts(this.published, this.revision)) this.session?.send(playerId, { v: 1, type: 'npc-catalog', ...part }); }
  private broadcast(): void { for (const player of this.session?.getPlayers() ?? []) if (player.status === 'admitted') this.send(player.playerId); }
  private nextRevision(): void { this.revision = Math.max(Date.now(), this.revision + 1); }
  private async refresh(): Promise<void> {
    const generation = ++this.generation;
    // Immediately remove revoked data while any new portraits are being prepared.
    this.published = []; this.nextRevision(); this.broadcast();
    const next: PublicNpc[] = [];
    for (const draft of copy(this.drafts)) {
      if (!draft.published) continue;
      const portrait = draft.showPortrait && draft.portraitPath ? await this.portrait(draft.portraitPath) : undefined;
      const entry = publicNpc(draft, portrait); if (entry) next.push(entry);
    }
    if (generation !== this.generation) return;
    this.published = next.sort((a, b) => a.name.localeCompare(b.name)); this.nextRevision(); this.broadcast();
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
    if (!validDraft(draft) || !draft.name.trim()) throw new Error('Confira o nome e os campos públicos.');
    const next = this.drafts.filter((entry) => entry.id !== draft.id); next.push(copy(draft));
    if (next.length > NPC_LIMITS.entries) throw new Error(`Limite de ${NPC_LIMITS.entries} personagens no catálogo.`);
    await this.persist(next); await this.refresh();
  }
  async remove(id: string): Promise<void> { if (this.loadError) throw new Error('Restaure o catálogo antes de alterá-lo.'); await this.persist(this.drafts.filter((entry) => entry.id !== id)); await this.refresh(); }
  private async persist(next: NpcDraft[]): Promise<void> {
    if (!await this.app.vault.adapter.exists('atlas-vtt')) await this.app.vault.adapter.mkdir('atlas-vtt');
    const json = JSON.stringify({ version: 1, entries: next }, null, 2) + '\n';
    if (await this.app.vault.adapter.exists(CATALOG_FILE)) await this.app.vault.adapter.write(CATALOG_FILE + '.bak', await this.app.vault.adapter.read(CATALOG_FILE));
    await this.app.vault.adapter.write(CATALOG_FILE, json); this.drafts = copy(next);
  }
  dispose(): void { this.generation++; this.stopStore?.(); this.detach?.(); this.session = null; }
}

class CatalogModal extends Modal {
  private draft: NpcDraft | null = null;
  private saving = false;
  constructor(private readonly manager: NpcCatalogManager) { super(manager.app); }
  onOpen(): void { this.modalEl.addClass('connect-npc-manager'); this.draw(); }
  private draw(): void {
    const el = this.contentEl; el.empty(); el.createEl('h2', { text: 'Personagens para os jogadores' });
    el.createEl('p', { text: 'Escolha os NPCs e escreva somente o que o grupo pode saber. O texto das notas do mestre nunca é copiado automaticamente. Use o menu de personagens na página dos jogadores para consultar o catálogo.' });
    const entries = this.manager.entries().sort((a, b) => a.name.localeCompare(b.name));
    new Setting(el).setName('Personagem cadastrado').addDropdown((drop) => {
      drop.addOption('', 'Selecione um personagem…'); for (const entry of entries) drop.addOption(entry.id, `${entry.published ? '●' : '○'} ${entry.name}`);
      drop.setValue(this.draft?.id ?? '').onChange((id) => { this.draft = entries.find((entry) => entry.id === id) ?? null; this.draw(); });
    }).addButton((button) => button.setButtonText('Adicionar personagem').onClick(() => new FilePicker(this.app, false, (file) => { this.draft = newDraft(file); this.draw(); }).open()));
    const d = this.draft; if (!d) return;
    el.createEl('p', { text: `Nota vinculada (somente para o mestre): ${d.notePath}` });
    new Setting(el).setName('Nome público').addText((text) => { text.setValue(d.name).onChange((value) => { d.name = value.slice(0, NPC_LIMITS.name); }); text.inputEl.maxLength = NPC_LIMITS.name; });
    new Setting(el).setName('Disponível aos jogadores').setDesc('Desative para retirar este personagem do catálogo. Salve para aplicar.').addToggle((toggle) => toggle.setValue(d.published).onChange((value) => { d.published = value; }));
    new Setting(el).setName('Exibir retrato').addToggle((toggle) => toggle.setValue(d.showPortrait).onChange((value) => { d.showPortrait = value; }));
    new Setting(el).setName('Imagem do retrato').setDesc(d.portraitPath || 'Nenhuma imagem selecionada.').addButton((button) => button.setButtonText('Escolher imagem').onClick(() => new FilePicker(this.app, true, (file) => { d.portraitPath = file.path; this.draw(); }).open()));
    for (const key of NPC_FIELDS) {
      new Setting(el).setName(NPC_LABELS[key]).setDesc('Somente o conteúdo escrito aqui será enviado, e apenas se a chave estiver ligada.').addToggle((toggle) => toggle.setValue(d.shown[key]).onChange((value) => { d.shown[key] = value; }))
        .addTextArea((text) => { text.setValue(d.values[key]).onChange((value) => { d.values[key] = value.slice(0, NPC_LIMITS.value); }); text.inputEl.rows = key === 'description' ? 5 : 2; text.inputEl.maxLength = NPC_LIMITS.value; });
    }
    new Setting(el).addButton((button) => button.setButtonText('Salvar e atualizar jogadores').setCta().onClick(() => { void this.perform(() => this.manager.save(d)); }))
      .addButton((button) => button.setButtonText('Remover do catálogo').onClick(() => { void this.perform(async () => { await this.manager.remove(d.id); this.draft = null; }); }));
    el.createEl('p', { text: 'Os perfis ficam neste cofre, não na página web. Uma cópia anterior do catálogo é preservada em npc-catalog.json.bak.' });
  }
  private async perform(action: () => Promise<void>): Promise<void> {
    if (this.saving) return; this.saving = true;
    try { await action(); new Notice('Catálogo atualizado.'); this.draw(); } catch (error) { new Notice(String(error), 10000); } finally { this.saving = false; }
  }
}
