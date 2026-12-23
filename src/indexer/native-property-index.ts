import { TFile, type App } from 'obsidian';
import type { IndexedTask, ParsedTask } from '../types/fields';
import type { OperonSettings } from '../types/settings';
import { readFileTaskPropertyDocument, fileTaskPropertyIdentityMatches } from '../core/file-task-property-draft';
import { readParsedInlinePropertyProjection, createInlinePropertyReadPlan, type InlinePropertyReadPlan, type InlinePropertySnapshot } from '../core/inline-property-source';
import { nativeEditorPropertyTypes, resolveEditorNativeProperty, nativePropertyReadOnlyReason, nativePropertyValueReadOnlyReason, type NativePropertyReadOnlyReason } from '../core/task-editor-native-properties';
import { isWritableRawYamlPropertyName } from '../core/raw-yaml-property';
import { resolveInlinePropertyDefinition, type InlinePropertyType } from '../core/inline-property-definitions';
import { decodeVaultPropertyValue, getVaultPropertyDateError } from '../core/vault-property-codec';
import { loadPropertyTypeRegistry, type ObsidianPropertyTypeId } from '../core/property-type-registry';
import { scanFileWithMappings } from './file-scanner';
import { getManagedYamlAliases, readYamlFields } from '../core/yaml-fields';
import { compactNativeInline, persistNativePropertySource, restoreNativePropertySource, NATIVE_SOURCE_RESCAN,
 type NativePropertySource, type PersistedNativePropertySource } from './native-property-persistence';
export type { NativePropertySource } from './native-property-persistence';

type Settings = Pick<OperonSettings, 'keyMappings' | 'inlinePropertyDefinitions'>;
export function captureNativePropertySource(content: string, inline: readonly ParsedTask[], fileTask = true): NativePropertySource {
 const document = fileTask ? readFileTaskPropertyDocument(content) : null;
 return { frontmatter: document?.frontmatter ?? null, order: document?.order ?? [], inline: inline.map(compactNativeInline) };
}
function automaticKanbanType(value: unknown, inline: boolean): InlinePropertyType | null {
 if (typeof value === 'number') return Number.isFinite(value) ? 'number' : null;
 if (typeof value === 'boolean') return 'checkbox';
 if (typeof value !== 'string') return Array.isArray(value) && !nativePropertyValueReadOnlyReason(value) ? 'list' : null;
 if (value.length >= 10 && value[4] === '-' && value[7] === '-') {
  const datetime = value[10] === 'T';
  if (!getVaultPropertyDateError(value, datetime)) return datetime ? 'datetime' : 'date';
 }
 if (inline) {
  if (value === 'true' || value === 'false') return 'checkbox';
  // Preserve zero-padded identifiers while accepting the same decimals and exponents as a typed field.
  if (Number.isFinite(Number(value)) && !/^[+-]?0\d/u.test(value)) {
   try { decodeVaultPropertyValue(value, 'number'); return 'number'; }
   catch { return 'text'; }
  }
 }
 return 'text';
}
export interface NativePropertyRecord {
 sourceName: string;
 type?: InlinePropertyType;
 present: boolean;
 value: unknown;
 reason?: NativePropertyReadOnlyReason;
 inline?: InlinePropertySnapshot;
}
export interface NativeTaskProperties {
 properties: ReadonlyMap<string, NativePropertyRecord>;
 available: boolean;
 revision: string;
}
export function sameSourceValue(left: unknown, right: unknown, seen = new WeakMap<object, object>()): boolean {
 if (Object.is(left, right)) return true;
 if (!left || !right || typeof left !== 'object' || typeof right !== 'object' || Array.isArray(left) !== Array.isArray(right)) return false;
 if (seen.has(left)) return seen.get(left) === right;
 seen.set(left, right);
 if (left instanceof Date || right instanceof Date) return left instanceof Date && right instanceof Date && left.getTime() === right.getTime();
 const a = Object.keys(left), b = Object.keys(right);
 return a.length === b.length && a.every((key, index) => key === b[index]
  && sameSourceValue((left as Record<string, unknown>)[key], (right as Record<string, unknown>)[key], seen));
}
interface SourceEntry {
 raw?: NativePropertySource;
 persisted?: PersistedNativePropertySource;
 hydrated?: boolean;
 inlineById?: Map<string | null, NativePropertySource['inline'][number] | null>;
 revision: number;
 stamp: string;
 error: boolean;
 rows: Map<string, NativeTaskProperties>;
}
interface Job { path: string; epoch: number; promise: Promise<void>; resolve: () => void; }
const indexes = new WeakMap<App, NativePropertyIndex>();
export function getNativePropertyIndex(app: App): NativePropertyIndex {
 let index = indexes.get(app);
 if (!index) { index = new NativePropertyIndex(app); indexes.set(app, index); }
 return index;
}
/** Shared source projection backed by the primary index snapshot; absent from public Runtime DTOs. */
export class NativePropertyIndex {
 private sources = new Map<string, SourceEntry>();
 private epochs = new Map<string, number>();
 private jobs = new Map<string, Job>();
 private pending = new Map<string, { promise: Promise<void>; resolve: () => void }>();
 private queue: Job[] = [];
 private active = 0;
 private disposed = false;
 private settings: Settings = { keyMappings: [] };
 private settingsKey = '';
 private declarations: Record<string, ObsidianPropertyTypeId> = {};
 private registryState: 'pending' | 'ready' | 'error' = 'pending';
 private registryJob: Promise<void> | null = null;
 private registryEpoch = 0;
 private types: Record<string, InlinePropertyType> = {};
 private typeCache = new Map<string, InlinePropertyType | undefined>();
 private reasonCache = new Map<string, NativePropertyReadOnlyReason | undefined>();
 private inclusionCache = new Map<string, boolean>();
 private readPlans = new Map<string, InlinePropertyReadPlan>();
 private aliasCache = new Map<string, string[]>();
 private listeners = new Set<() => void>();
 private sourceListeners = new Set<(path: string) => void>();
 private revision = 0;
 private interpretationRevision = 0;
 private known: Map<string, IndexedTask> | null = null;
 private indexedStamps = new Map<string, string>();
 private tasksByPath = new Map<string, IndexedTask[]>();
 private refreshSource?: (path: string) => Promise<void>;
 private duplicateIds = new Set<string>();
 private notifyQueued = false;
 private dirty = false;
 readonly counters = { reads: 0, scans: 0, projections: 0, maxConcurrentReads: 0 };
 constructor(private readonly app: App) {}
 configure(settings: Settings): void {
  const key = JSON.stringify([settings.keyMappings, settings.inlinePropertyDefinitions]);
  if (this.settingsKey === key) return;
  // Restored fragments omit fields owned by canonical/legacy mappings. A settings
  // transition may change that ownership, so reacquire those sources before use.
  for (const [path, source] of this.sources) if (source.hydrated) {
   this.sources.delete(path); this.epochs.set(path, (this.epochs.get(path) ?? 0) + 1);
  }
  this.settingsKey = key;
  this.settings = { keyMappings: settings.keyMappings.map(mapping => ({ ...mapping })), inlinePropertyDefinitions: settings.inlinePropertyDefinitions };
  this.reinterpret();
  for (const source of this.sources.values()) if (source.raw) source.persisted = this.persistSource(source.raw);
 }
 setTypes(types: Record<string, ObsidianPropertyTypeId> | null): void {
  this.registryEpoch++;
  const state = types === null ? 'error' : 'ready';
  if (this.registryState === state && (!types || JSON.stringify(types) === JSON.stringify(this.declarations))) return;
  this.registryState = state;
  if (types) this.declarations = { ...types };
  this.reinterpret();
 }
 getTypes(): Readonly<Record<string, ObsidianPropertyTypeId>> { return this.declarations; }
 getNativeTypes(): Readonly<Record<string, InlinePropertyType>> { return this.types; }
 getRevision(): number { return this.revision; }
 isActive(): boolean { return !this.disposed; }
 private usageRevision = -1;
 private usageNames: ReadonlySet<string> = new Set();
 private draftReaders = new Set<() => readonly string[]>();
 observeDraftProperties(read: () => readonly string[]): () => void {
  this.draftReaders.add(read);
  return () => { this.draftReaders.delete(read); };
 }
 draftPropertyNames(): readonly string[] {
  return [...new Set([...this.draftReaders].flatMap(read => read()).map(name => name.trim().toLowerCase()))].sort();
 }
 usedPropertyNames(): ReadonlySet<string> {
  if (this.usageRevision === this.revision) return this.usageNames;
  const names = new Set<string>();
  for (const source of this.sources.values()) {
   for (const name of source.raw?.order ?? []) names.add(name.toLowerCase());
   for (const task of source.raw?.inline ?? []) for (const field of task.fields) names.add(field.sourceKey.toLowerCase());
  }
  this.usageRevision = this.revision; this.usageNames = names;
  return names;
 }
 private automaticRevision = -1;
 private automaticTextCompatible = new Set<string>();
 /** A legacy Auto Text axis may keep reading date-shaped strings and inline tokens. */
 isAutomaticKanbanTextCompatible(name: string): boolean {
  this.getAutomaticKanbanTypes();
  return this.registryState === 'ready' && this.automaticTextCompatible.has(name.toLowerCase());
 }
 private automaticTypes: Readonly<Record<string, InlinePropertyType>> = {};
 /** Infer Kanban candidates from the in-memory task sources, once per index revision. */
 getAutomaticKanbanTypes(): Readonly<Record<string, InlinePropertyType>> {
  if (this.registryState !== 'ready') return {};
  if (this.automaticRevision === this.revision) return this.automaticTypes;
  const authoritative = new Set(Object.keys(this.declarations).map(name => name.toLowerCase()));
  const candidates = new Map<string, { name: string; type: InlinePropertyType | null; stringsOnly: boolean }>();
  const observe = (name: string, type: InlinePropertyType | null, stringSample = false) => {
   const key = name.toLowerCase();
   if (authoritative.has(key)) return;
   const prior = candidates.get(key);
   if (!prior) candidates.set(key, { name, type, stringsOnly: stringSample });
   else {
    prior.stringsOnly &&= stringSample;
    if (prior.type !== type) prior.type = prior.stringsOnly ? 'text' : null;
   }
  };
  for (const entry of this.settings.inlinePropertyDefinitions?.entries ?? []) {
   if (entry.encoding === 'vault-v1') {
    observe(entry.sourceName, entry.type);
    authoritative.add(entry.sourceName.toLowerCase());
   }
  }
  const emptyNames = new Set<string>();
  for (const source of this.sources.values()) {
   if (source.error || !source.raw?.frontmatter) continue;
   for (const name of source.raw.order) {
    const value = source.raw.frontmatter[name];
    if (value == null) continue;
    if (value === '') emptyNames.add(name);
    else observe(name, automaticKanbanType(value, false), typeof value === 'string');
   }
  }
  // Typed YAML is stronger evidence than inline tokens, which are always strings.
  for (const key of candidates.keys()) authoritative.add(key);
  for (const source of this.sources.values()) {
   if (source.error || !source.raw) continue;
   for (const row of source.raw.inline) for (const field of row.fields) {
    if (authoritative.has(field.sourceKey.toLowerCase())) continue;
    if (!field.rawValue.trim()) emptyNames.add(field.sourceKey);
    else observe(field.sourceKey, automaticKanbanType(field.rawValue.trim(), true), true);
   }
  }
  for (const name of emptyNames) if (!candidates.has(name.toLowerCase())) observe(name, 'text');
  this.automaticTextCompatible = new Set([...candidates].filter(([, candidate]) => candidate.stringsOnly).map(([key]) => key));
  this.automaticTypes = Object.fromEntries([...candidates.values()].flatMap(({ name, type }) => type ? [[name, type]] : []));
  this.automaticRevision = this.revision;
  return this.automaticTypes;
 }
 typesAvailable(): boolean { return this.registryState === 'ready'; }
 private reinterpret(): void {
  this.interpretationRevision++;
  this.typeCache.clear(); this.reasonCache.clear(); this.inclusionCache.clear(); this.readPlans.clear(); this.aliasCache.clear();
  this.types = nativeEditorPropertyTypes(this.declarations, this.settings.keyMappings, this.settings.inlinePropertyDefinitions);
  for (const source of this.sources.values()) source.rows.clear();
  this.prepare([...(this.known?.values() ?? [])]);
  this.changed();
 }
 subscribeSource(listener: (path: string) => void): () => void { this.sourceListeners.add(listener); return () => { this.sourceListeners.delete(listener); }; }
 subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
 private changed(notify = true): void {
  this.revision++; this.dirty = true;
  if (notify) this.publish();
 }
 publish(): void {
  if (!this.dirty) return;
  this.dirty = false;
  if (this.notifyQueued || this.disposed) return;
  this.notifyQueued = true;
  queueMicrotask(() => {
   this.notifyQueued = false;
   if (!this.disposed) for (const listener of this.listeners) listener();
  });
 }
 /** Canonical membership is committed before native consumers are notified. */
 reconcile(tasks: readonly IndexedTask[], duplicates: ReadonlySet<string>, stamps?: ReadonlyMap<string, string>): void {
  if (stamps) this.indexedStamps = new Map(stamps);
  this.known = new Map(tasks.map(task => [task.operonId, task]));
  this.tasksByPath.clear();
  for (const task of tasks) { const group = this.tasksByPath.get(task.primary.filePath) ?? []; group.push(task); this.tasksByPath.set(task.primary.filePath, group); }
  const paths = new Set(tasks.map(task => task.primary.filePath));
  for (const path of this.sources.keys()) if (!paths.has(path)) this.remove(path);
  for (const path of this.jobs.keys()) if (!paths.has(path)) this.remove(path);
  for (const path of this.pending.keys()) if (!paths.has(path)) this.remove(path);
  if (JSON.stringify([...duplicates].sort()) !== JSON.stringify([...this.duplicateIds].sort())) {
   this.duplicateIds = new Set(duplicates); this.changed();
  }
 }
 /** An ordinary edit can replace one source without rebuilding unrelated membership. */
 reconcileEdit(path: string, tasks: IndexedTask[], stamp: string): boolean {
  const known = this.known, previous = this.tasksByPath.get(path);
  if (!known || this.duplicateIds.size || !tasks.length || previous?.length !== tasks.length
   || tasks.some((task, i) => known.get(task.operonId) !== previous[i])) return false;
  this.indexedStamps.set(path, stamp);
  this.tasksByPath.set(path, tasks);
  for (const task of tasks) known.set(task.operonId, task);
  this.finishPending(path);
  this.prepare(tasks);
  return true;
 }
 /** The old source has been retired. Keep the new path pending until its normal scan publishes. */
 reconcileRename(from: string, to: string, tasks: IndexedTask[], stamp: string): boolean {
  // An observer can request the old path again between removal and publication.
  // Full reconciliation invalidates that read even when the replacement has the same stamp.
  if (this.jobs.has(from) || this.sources.has(from) || this.pending.has(from)) return false;
  const known = this.known, previous = this.tasksByPath.get(from);
  if (!known || previous?.length !== tasks.length || this.tasksByPath.has(to) || !this.pending.has(to)
   || tasks.some((task, i) => known.get(task.operonId) !== previous[i] || this.duplicateIds.has(task.operonId))) return false;
  this.tasksByPath.delete(from);
  this.tasksByPath.set(to, tasks);
  this.indexedStamps.delete(from);
  this.indexedStamps.set(to, stamp);
  for (const task of tasks) known.set(task.operonId, task);
  return true;
 }
 /** Join normal indexing instead of racing it with a second property-only read. */
 markPending(path: string): void {
  if (this.pending.has(path) || this.disposed) return;
  this.epochs.set(path, (this.epochs.get(path) ?? 0) + 1);
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  this.pending.set(path, { promise, resolve });
 }
 finishPending(path: string): void {
  const pending = this.pending.get(path);
  this.pending.delete(path); pending?.resolve();
 }
 bindSourceRefresh(refresh: (path: string) => Promise<void>): void { this.refreshSource = refresh; }
 private stamp(path: string): string {
  const file = this.app.vault.getAbstractFileByPath(path);
  return file instanceof TFile ? `${file.stat.mtime}:${file.stat.size}` : 'missing';
 }
 accept(path: string, raw: NativePropertySource, notify = true, stamp = this.stamp(path)): void {
  if (this.disposed) return;
  this.epochs.set(path, (this.epochs.get(path) ?? 0) + 1);
  const previous = this.sources.get(path);
  // Unrelated file-body changes do not invalidate decoded task values or trigger another sort.
  if (previous?.raw && !previous.error && sameSourceValue(previous.raw, raw)) {
   previous.stamp = stamp; return;
  }
  const persisted = this.persistSource(raw);
  this.sources.set(path, { raw, persisted, stamp, error: false, revision: this.revision + 1, rows: new Map() });
  this.prepare(this.tasksByPath.get(path) ?? []);
  this.changed(notify);
  // An independent native-source refresh can finish without another task reconciliation.
  if (notify) for (const listener of this.sourceListeners) listener(path);
 }
 /** Cache hydration uses the saved stamp, never the current file's possibly newer stamp. */
 restore(path: string, persisted: PersistedNativePropertySource, stamp: string): void {
  this.epochs.set(path, (this.epochs.get(path) ?? 0) + 1);
  const raw = restoreNativePropertySource(persisted);
  if (!raw) { this.sources.delete(path); return; }
  this.sources.set(path, { raw, persisted, hydrated: true, stamp, error: false, revision: this.revision + 1, rows: new Map() });
  this.changed(false);
 }
 persistSource(raw: NativePropertySource): PersistedNativePropertySource {
  // A hidden managed alias may still be the evidence for a visible field's
  // ambiguity. Retain its group without changing which fields the UI exposes.
  const retained = new Set<string>();
  const names = new Set([...raw.order, ...raw.inline.flatMap(task => task.fields.map(field => field.sourceKey))]);
  for (const name of names) if (this.includes(name)) for (const alias of this.aliasesFor(name)) retained.add(alias);
  return persistNativePropertySource(raw, name => retained.has(name.toLowerCase()), new Set(getManagedYamlAliases('operonId', this.settings.keyMappings).map(name => name.toLowerCase())));
 }
 snapshot(stamps: ReadonlyMap<string, { mtimeMs: number; sizeBytes: number }>): ReadonlyMap<string, PersistedNativePropertySource> {
  return new Map([...stamps].map(([path, stat]) => {
   const entry = this.sources.get(path);
   return [path, entry && !entry.error && entry.stamp === `${stat.mtimeMs}:${stat.sizeBytes}`
    ? entry.persisted ?? NATIVE_SOURCE_RESCAN : NATIVE_SOURCE_RESCAN];
  }));
 }
 fail(path: string): void {
  this.epochs.set(path, (this.epochs.get(path) ?? 0) + 1);
  const previous = this.sources.get(path);
  if (previous?.error) return;
  this.sources.set(path, { ...previous, stamp: this.stamp(path), error: true, revision: this.revision + 1, rows: new Map() });
  this.changed();
 }
 remove(path: string): void {
  this.finishPending(path);
  this.epochs.set(path, (this.epochs.get(path) ?? 0) + 1);
  if (this.sources.delete(path)) this.changed();
 }
 private async ensureTypes(): Promise<void> {
  if (this.registryState !== 'pending') return;
  if (!this.registryJob) {
   const epoch = this.registryEpoch;
   this.registryJob = loadPropertyTypeRegistry(this.app).then(types => {
    if (!this.disposed && this.registryEpoch === epoch) this.setTypes(types);
   }, () => { if (!this.disposed && this.registryEpoch === epoch) this.setTypes(null); });
  }
  await this.registryJob;
 }
 isReady(tasks: readonly IndexedTask[]): boolean {
  return this.registryState !== 'pending' && tasks.every(task => this.sourceReady(task));
 }
 private sourceReady(task: IndexedTask): boolean {
  if (this.pending.has(task.primary.filePath)) return false;
  if (this.known && !this.matchesKnown(task)) return true;
  const source = this.sources.get(task.primary.filePath);
  return !!source && source.stamp === this.stamp(task.primary.filePath) && !this.pending.has(task.primary.filePath)
   && (source.error || !this.indexedStamps.has(task.primary.filePath) || this.indexedStamps.get(task.primary.filePath) === source.stamp);
 }
 private matchesKnown(task: IndexedTask): boolean {
  const known = this.known?.get(task.operonId);
  return !!known && known.primary.filePath === task.primary.filePath && known.primary.format === task.primary.format;
 }
 async ensure(tasks: readonly IndexedTask[], priority = true): Promise<void> {
  if (this.disposed) return;
  // Queue the whole required set before starting workers, so concurrency stays bounded.
  const waits = tasks.filter(task => !this.sourceReady(task)).map(task => {
   const path = task.primary.filePath;
   const pending = this.pending.get(path);
   if (pending) return pending.promise;
   if (this.refreshSource && this.indexedStamps.has(path) && this.indexedStamps.get(path) !== this.stamp(path)) return this.refreshSource(path);
   return this.enqueue(path, priority);
  });
  this.pump();
  await Promise.all([this.ensureTypes(), ...waits]);
 }
 private enqueue(path: string, priority: boolean): Promise<void> {
  const existing = this.jobs.get(path);
  if (existing) {
   if (priority && this.queue.includes(existing)) { this.queue = this.queue.filter(job => job !== existing); this.queue.unshift(existing); }
   return existing.promise;
  }
  let resolve!: () => void;
  const job: Job = { path, epoch: this.epochs.get(path) ?? 0, promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() };
  this.jobs.set(path, job);
  if (priority) this.queue.unshift(job); else this.queue.push(job);
  return job.promise;
 }
 private pump(): void {
  while (!this.disposed && this.active < 2 && this.queue.length) {
   const job = this.queue.shift()!;
   this.active++;
   void this.run(job).finally(() => {
    this.active--; if (this.jobs.get(job.path) === job) this.jobs.delete(job.path);
    job.resolve(); this.pump();
   });
  }
 }
 private async run(job: Job): Promise<void> {
  const stamp = this.stamp(job.path);
  const current = () => !this.disposed && (this.epochs.get(job.path) ?? 0) === job.epoch && this.stamp(job.path) === stamp;
  try {
   const file = this.app.vault.getAbstractFileByPath(job.path);
   if (!(file instanceof TFile)) throw new Error('Missing native source');
   this.counters.reads++; this.counters.scans++;
   this.counters.maxConcurrentReads = Math.max(this.counters.maxConcurrentReads, this.active);
   const result = await scanFileWithMappings(this.app, file, this.settings.keyMappings);
   if (current()) this.accept(job.path, result.nativeProperties);
  } catch { if (current()) this.fail(job.path); }
 }
 prepare(tasks: readonly IndexedTask[]): void {
  for (const task of tasks) if (this.sourceReady(task)) this.getTask(task);
 }
 /** File-stat fallbacks do not represent edits to stored task dates. Hydrated fragments can omit managed keys. */
 storedTaskDates(task: IndexedTask): string | undefined {
  const source = this.sources.get(task.primary.filePath);
  if (!source || source.error) return undefined;
  const file = this.app.vault.getAbstractFileByPath(task.primary.filePath);
  const frontmatter = source.hydrated && file instanceof TFile
   ? this.app.metadataCache.getFileCache(file)?.frontmatter : source.raw?.frontmatter;
  if (!frontmatter) return undefined;
  const fields = readYamlFields(frontmatter, this.settings.keyMappings);
  return JSON.stringify([fields.datetimeCreated, fields.datetimeModified]);
 }
 private inlineTaskSource(source: SourceEntry, id: string) {
  if (!source.inlineById) {
   source.inlineById = new Map();
   for (const row of source.raw?.inline ?? []) source.inlineById.set(row.operonId, source.inlineById.has(row.operonId) ? null : row);
  }
  const row = source.inlineById.get(id);
  return row && row.fields.filter(field => field.key === 'operonId').length === 1 ? row : null;
 }
 /** Read the raw tokens with the mapping's declared list type, including after cache hydration. */
 readMappedInlineList(task: IndexedTask, name: string): (string | number)[] | null {
  const source = this.sources.get(task.primary.filePath);
  if (task.primary.format !== 'inline' || !source?.raw || source.error || !this.sourceReady(task)
   || this.duplicateIds.has(task.operonId) || (this.known && !this.matchesKnown(task))) return null;
  const row = this.inlineTaskSource(source, task.operonId);
  if (!row) return null;
  const [property] = readParsedInlinePropertyProjection(row, { [name]: 'list' }, this.settings.keyMappings, this.settings.inlinePropertyDefinitions).properties;
  if (property.state === 'missing') return [];
  return property.state === 'valid' && Array.isArray(property.value) ? property.value : null;
 }
 getTask(task: IndexedTask, editorSamples?: Readonly<Record<string, string>>): NativeTaskProperties {
  const source = this.sources.get(task.primary.filePath);
  const available = !!source?.raw && !source.error && this.registryState === 'ready'
   && (!this.known || this.matchesKnown(task)) && !this.duplicateIds.has(task.operonId)
   && source.stamp === this.stamp(task.primary.filePath) && !this.pending.has(task.primary.filePath)
   && (!this.indexedStamps.has(task.primary.filePath) || this.indexedStamps.get(task.primary.filePath) === source.stamp);
  const key = `${task.primary.format}:${task.operonId}:${available}`;
  const cached = editorSamples ? undefined : source?.rows.get(key);
  if (cached) return cached;
  const properties = new Map<string, NativePropertyRecord>();
  const raw = source?.raw;
  let identity = false;
  if (raw && task.primary.format === 'inline') {
   const parsed = this.inlineTaskSource(source, task.operonId);
   if (parsed) {
    identity = true;
    const types: Record<string, InlinePropertyType> = {};
    const editorReasons = new Map<string, NativePropertyReadOnlyReason | undefined>();
    for (const field of parsed.fields) if (this.includes(field.sourceKey)) {
     const name = field.sourceKey;
     const resolved = editorSamples && resolveEditorNativeProperty(name, field.rawValue.trim(), this.declarations,
      this.settings.keyMappings, this.types, this.settings.inlinePropertyDefinitions, editorSamples, true);
     types[name] = resolved ? resolved.type : this.typeFor(name) ?? 'text';
     if (resolved) editorReasons.set(name, resolved.reason);
    }
    const projection = readParsedInlinePropertyProjection(parsed, types, this.settings.keyMappings, this.settings.inlinePropertyDefinitions, (name, type) => {
     if (editorSamples) return createInlinePropertyReadPlan(name, type, this.settings.keyMappings, this.settings.inlinePropertyDefinitions, true);
     let plan = this.readPlans.get(name);
     if (!plan) { plan = createInlinePropertyReadPlan(name, type, this.settings.keyMappings, this.settings.inlinePropertyDefinitions); this.readPlans.set(name, plan); }
     return plan;
    });
    for (const property of projection.properties) {
     const value = property.state === 'valid' ? property.value : property.rawValue;
     properties.set(property.sourceName.toLowerCase(), { sourceName: property.sourceName, present: property.present, value,
      type: editorSamples ? property.type : this.typeFor(property.sourceName), inline: property,
      reason: property.state === 'valid' ? editorSamples ? editorReasons.get(property.sourceName) : this.reason(property.sourceName, value) : 'type-conflict' });
    }
   }
  } else if (raw?.frontmatter && fileTaskPropertyIdentityMatches(raw.frontmatter, task.operonId, this.settings.keyMappings)) {
   identity = true;
   const names = new Map<string, number>();
   for (const name of raw.order) names.set(name.toLowerCase(), (names.get(name.toLowerCase()) ?? 0) + 1);
   for (const name of raw.order) if (this.includes(name)) {
    const value = raw.frontmatter[name];
    const duplicate = this.aliasesFor(name).reduce((count, alias) => count + (names.get(alias) ?? 0), 0) > 1;
    const resolved = editorSamples ? resolveEditorNativeProperty(name, value, this.declarations,
     this.settings.keyMappings, this.types, this.settings.inlinePropertyDefinitions, editorSamples)
     : { type: this.typeFor(name), reason: this.reason(name, value) };
    properties.set(name.toLowerCase(), { sourceName: name, present: true, value, ...resolved,
     reason: duplicate ? 'type-conflict' : resolved.reason });
   }
  }
  this.counters.projections++;
  const result = { properties, available: available && identity, revision: `${source?.revision ?? this.revision}:${this.interpretationRevision}` };
  if (!editorSamples) source?.rows.set(key, result);
  return result;
 }
 typeFor(name: string): InlinePropertyType | undefined {
  if (this.typeCache.has(name)) return this.typeCache.get(name);
  const aliases = this.aliasesFor(name);
  const key = Object.keys(this.types).find(key => aliases.includes(key.toLowerCase()));
  const type = key ? this.types[key] : undefined;
  this.typeCache.set(name, type);
  return type;
 }
 private aliasesFor(name: string): string[] {
  let aliases = this.aliasCache.get(name);
  if (!aliases) {
   const mapping = this.settings.keyMappings.find(item => [item.canonicalKey, item.visiblePropertyName].some(alias => alias.toLowerCase() === name.toLowerCase()));
   aliases = [...new Set([name, ...(mapping ? [mapping.canonicalKey, mapping.visiblePropertyName] : [])].map(alias => alias.toLowerCase()))];
   this.aliasCache.set(name, aliases);
  }
  return aliases;
 }
 reason(name: string, value?: unknown): NativePropertyReadOnlyReason | undefined {
  if (this.registryState !== 'ready') return 'unavailable';
  if (!this.reasonCache.has(name)) this.reasonCache.set(name, nativePropertyReadOnlyReason(name, undefined, this.declarations, this.settings.keyMappings, this.types));
  return nativePropertyValueReadOnlyReason(value, this.typeFor(name), this.reasonCache.get(name));
 }
 private includes(name: string): boolean {
  if (!this.inclusionCache.has(name)) this.inclusionCache.set(name, this.includesUncached(name));
  return this.inclusionCache.get(name)!;
 }
 private includesUncached(name: string): boolean {
  if (isWritableRawYamlPropertyName(name, this.settings.keyMappings)) return true;
  const mapping = this.settings.keyMappings.find(item => item.isSystem === false && [item.canonicalKey, item.visiblePropertyName].some(alias => alias.toLowerCase() === name.toLowerCase()));
  try { return !!mapping && resolveInlinePropertyDefinition(mapping.visiblePropertyName, mapping.type, this.settings.keyMappings, this.settings.inlinePropertyDefinitions).encoding === 'vault-v1'; }
  catch { return false; }
 }
 dispose(): void {
  this.draftReaders.clear(); this.usageNames = new Set(); this.usageRevision = -1;
  this.disposed = true; this.listeners.clear(); this.sourceListeners.clear(); this.sources.clear(); this.known = null; this.indexedStamps.clear(); this.tasksByPath.clear(); this.refreshSource = undefined;
  for (const job of this.jobs.values()) job.resolve();
  for (const pending of this.pending.values()) pending.resolve();
  this.pending.clear();
  this.jobs.clear(); this.queue = [];
  if (indexes.get(this.app) === this) indexes.delete(this.app);
 }
}
