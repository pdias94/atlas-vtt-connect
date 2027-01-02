import { pinNote, withoutFrontmatter, PIN_NOTE_LIMITS } from './tools/pinNotes';
/** Public NPC data only. No note paths, frontmatter, statblocks or GM text cross the wire. */
export const NPC_LIMITS = { entries: 50, name: 100, value: 3000, portrait: 50000 } as const;
export const NPC_FIELDS = ['occupation', 'location', 'appearance', 'description'] as const;
export type NpcField = typeof NPC_FIELDS[number];
export const NPC_LABELS: Record<NpcField, string> = { occupation: 'Ocupação', location: 'Localização', appearance: 'Aparência', description: 'O que sabemos' };
export interface NpcDraft {
  id: string; notePath: string; name: string; published: boolean;
  portraitPath: string; showPortrait: boolean;
  values?: Record<NpcField, string>; shown?: Record<NpcField, boolean>;
}
export interface PublicNpc { id: string; name: string; parentId?: string; createdAt?: number; kind?: 'main' | 'side'; status?: 'open' | 'active' | 'done' | 'failed'; portrait?: string; body?: string; cut?: true; fields: Array<{ label: string; value: string }> }
export interface NpcCatalogPart { revision: number; part: number; parts: number; entries: PublicNpc[] }
export function publicNpc(draft: NpcDraft, markdown = '', portrait?: string): PublicNpc | null {
  if (!draft.published || !draft.name.trim()) return null;
  const source = markdown.replace(/^\uFEFF/, '');
  const stripped = withoutFrontmatter(source);
  // An unfinished properties block must never become player text.
  if (/^---\r?\n/.test(stripped)) return null;
  const note = pinNote(draft.name, stripped);
  return {
    id: draft.id, name: draft.name.trim().slice(0, NPC_LIMITS.name), body: note.body,
    ...(note.cut ? { cut: true as const } : {}),
    ...(draft.showPortrait && portrait && validPortrait(portrait) ? { portrait } : {}),
    fields: [],
  };
}
export function validPortrait(value: unknown): value is string {
  return typeof value === 'string' && value.length <= NPC_LIMITS.portrait && /^data:image\/(?:webp|png|jpeg);base64,[a-zA-Z0-9+/=]+$/.test(value);
}
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
function validNpc(value: unknown): value is PublicNpc {
  if (!record(value) || Object.keys(value).some((key) => !['id', 'name', 'portrait', 'fields', 'body', 'cut', 'status', 'kind', 'createdAt', 'parentId'].includes(key))) return false;
  return typeof value.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value.id)
    && typeof value.name === 'string' && value.name.length > 0 && value.name.length <= NPC_LIMITS.name
    && (value.parentId === undefined || (typeof value.parentId === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value.parentId) && value.parentId !== value.id))
    && (value.createdAt === undefined || (Number.isSafeInteger(value.createdAt) && (value.createdAt as number) >= 0))
    && (value.kind === undefined || value.kind === 'main' || value.kind === 'side')
    && (value.status === undefined || ['open', 'active', 'done', 'failed'].includes(value.status as string))
    && (value.portrait === undefined || validPortrait(value.portrait))
    && (value.body === undefined || (typeof value.body === 'string' && new TextEncoder().encode(value.body).length <= PIN_NOTE_LIMITS.bodyBytes))
    && (value.cut === undefined || value.cut === true)
    && Array.isArray(value.fields) && value.fields.length <= NPC_FIELDS.length
    && value.fields.every((field: unknown) => record(field) && Object.keys(field).every((key) => key === 'label' || key === 'value')
      && typeof field.label === 'string' && Object.values(NPC_LABELS).includes(field.label)
      && typeof field.value === 'string' && field.value.length <= NPC_LIMITS.value);
}
export function isNpcCatalogPart(value: unknown): value is NpcCatalogPart {
  if (!record(value)) return false;
  return Number.isSafeInteger(value.revision) && (value.revision as number) >= 0
    && Number.isInteger(value.parts) && (value.parts as number) >= 1 && (value.parts as number) <= NPC_LIMITS.entries
    && Number.isInteger(value.part) && (value.part as number) >= 0 && (value.part as number) < (value.parts as number)
    && Array.isArray(value.entries) && value.entries.length <= 1 && value.entries.every(validNpc)
    && (value.entries.length > 0 || (value.parts === 1 && value.part === 0));
}
export function catalogParts(entries: readonly PublicNpc[], revision: number): NpcCatalogPart[] {
  if (!entries.length) return [{ revision, part: 0, parts: 1, entries: [] }];
  const visible = entries.slice(0, NPC_LIMITS.entries);
  return visible.map((entry, part) => ({ revision, part, parts: visible.length, entries: [entry] }));
}
/** Replace as a complete snapshot; a revoked or disconnected character is never left open. */
export class NpcCatalogInbox {
  private revision = -1;
  private expected = 0;
  private received = new Map<number, PublicNpc[]>();
  constructor(private readonly show: (entries: readonly PublicNpc[]) => void) {}
  receive(message: NpcCatalogPart): void {
    if (!isNpcCatalogPart(message) || message.revision < this.revision) return;
    if (message.revision > this.revision) { this.revision = message.revision; this.expected = message.parts; this.received.clear(); this.show([]); }
    if (message.parts !== this.expected) return;
    this.received.set(message.part, message.entries);
    if (this.received.size !== this.expected) return;
    const entries = Array.from({ length: this.expected }, (_, i) => this.received.get(i) ?? []).flat();
    if (new Set(entries.map((entry) => entry.id)).size !== entries.length) return;
    this.show(entries);
  }
  clear(): void { this.revision = -1; this.expected = 0; this.received.clear(); this.show([]); }
}
