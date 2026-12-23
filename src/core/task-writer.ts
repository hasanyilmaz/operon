import { dateNeedsConsent, inspectEditorDate, matchesScheduledEdit, type ScheduledEdit } from './editor-scheduled';
import { prepareFileTaskPropertyWrite, type PropertyEditorChange } from './property-editor-document';
import { encodeVaultPropertyValue } from './vault-property-codec';
import { MarkdownSourceBusy, type TaskMarkdownSource } from './task-markdown-source';
import { getOwnerWindow } from './dom-compat';
/**
 * Direct task writer for Operon.
 * Writes field values directly to a task's source file (inline or YAML).
 * No sync, no locks, no debounce — just a clean write to the single task instance.
 *
 * Replaces SyncEngine.scheduleSync() for systems that need to update
 * other tasks' files (dependency manager, AggregateCoordinator, etc.).
 */

import { App, normalizePath, parseYaml, stringifyYaml, TFile, TFolder } from 'obsidian';
import { OperonIndexer } from '../indexer/indexer';

import { createInlinePropertyReadPlan, findInlinePropertyTask, patchInlineProperties, readInlinePropertyProjection, readParsedInlinePropertyProjection, type InlinePropertyProjection, type InlinePropertyChange } from './inline-property-source';
import { resolveInlinePropertyDefinition, type InlinePropertyDefinition, type InlinePropertyDefinitions } from './inline-property-definitions';
import { parseListValue, parseTaskLine } from './parser';
import { serializeTask } from './serializer';
import { IndexedTask, OperonField } from '../types/fields';
import { KeyMapping } from '../types/settings';
import {
	applyYamlTaskFieldValues,
	normalizeYamlFrontmatterFormatting,
	tryPatchAggregateYamlFrontmatter,
	YamlFrontmatterFormattingPlan,
} from './task-writer-yaml';
import { getManagedYamlAliases, getVisiblePropertyName, normalizeLegacyCreatedDatetime, readLosslessYamlListField } from './yaml-fields';
import { resolveYamlTaskCreatedBackfillValue, resolveYamlTaskEffectiveTimestamps } from './yaml-task-file-stat-sync';
import { WriteQueue } from '../storage/write-queue';
import { enginePerfLog, enginePerfNow } from './engine-perf';
import { getManagedTaskFieldType, isManagedTaskFieldCanonicalKey } from './managed-task-fields';
import { normalizeTaskMediaReferenceList } from './task-media-reference';
import { normalizeTaskColorValue } from './task-color-value';
import { normalizeTaskIconValue } from './task-icon-value';
import { parseDependencyIdList } from './dependency-graph';
import {
	analyzeTaskSourceRelationshipAuthority,
	type TaskSourceRelationshipRecord,
} from './task-source-relationship-authority';
import { CANONICAL_KEY_MAP, CANONICAL_KEYS, isInternalCanonicalKey } from '../types/keys';
import {
    isWritableRawYamlPropertyName,
    rawYamlPropertyExpectationsEqual,
    readRawYamlPropertyExpectation,
    type RawYamlPropertyExpectation,
    type RawYamlPropertyMutation,
    type RawYamlPropertyWriteResult,
} from './raw-yaml-property';

import { canApplyFileTaskPropertyChanges, readFileTaskPropertyDocument, fileTaskPropertyIdentityMatches, type FileTaskPropertyChange } from './file-task-property-draft';

export interface TaskWriteOptions {
    /** Internal compound operation owns the exclusive gate; never accepted without its live permit. */
    mutationPermit?: TaskWriterExclusiveMutationPermit;
    sourceTask?: IndexedTask;
    sourcePathBeforeRename?: string;
    inlinePropertyDraft?: readonly InlinePropertyChange[];
    filePropertyDraft?: {
        changes: readonly FileTaskPropertyChange[];
        editorSource?: TaskMarkdownSource;
        /** Patch only submitted properties and preserve the original YAML for all others. */
        patchManagedFields?: boolean;
        scheduledEdit?: ScheduledEdit;
        body?: { expectedContent: string; content: string };
    };
    mode?: 'merge' | 'replace';
    reindex?: 'scheduled' | 'none';
    touchAncestors?: boolean;
    yamlAggregateFastPath?: boolean;
    expectedFieldValues?: Record<string, string>;
    canCommit?: () => boolean;
}

export interface TaskWriterHooks {
    getInlinePropertyDefinitions?: () => InlinePropertyDefinitions | undefined;
    prepareInlineProperties?: (definitions: readonly InlinePropertyDefinition[], canCommit?: () => boolean) => Promise<InlinePropertyDefinitions>;
	onBeforeWriteFile?: (filePath: string) => void;
    /** Optional native file transaction; the per-file writer queue already owns this operation. */
    withMarkdownSource?<T>(file: TFile, operation: (source?: TaskMarkdownSource) => Promise<T>): Promise<T>;
	validateWritePath?: (filePath: string, allowAbsent: boolean) => Promise<boolean>;
	validatePluginWritePath?: (filePath: string, allowAbsent: boolean) => Promise<boolean>;
    onDuplicateConflict?: (operonId: string) => void;
}

export type TaskWriterIndexerPort = Pick<OperonIndexer,
	| 'getTask'
	| 'hasDuplicateOperonIdConflict'
	| 'isPathIndexable'
	| 'reindexFilePath'
	| 'reindexFilesBatch'
	| 'scheduleReindex'
> & Partial<Pick<OperonIndexer, 'isIndexedSourceCurrent'>>;

export interface PlainFileTaskPropertyOption {
    canonicalKey: string;
    propertyName: string;
    description: string;
    internal: boolean;
}

export type PlainFileTaskCatalogResult =
    | {
        outcome: 'ready';
        filePath: string;
        expectedContent: string;
        properties: PlainFileTaskPropertyOption[];
    }
    | {
        outcome: 'missing' | 'unsupported' | 'conflict';
        filePath: string | null;
    };

export type DetachYamlTaskPropertiesResult = {
    outcome: 'detached' | 'missing' | 'unsupported' | 'conflict' | 'failed';
    filePath: string | null;
    file?: TFile;
    previousContent?: string;
    committedContent?: string;
};

export interface ExactMarkdownSourceMutationResult {
    outcome: 'committed' | 'conflict' | 'missing' | 'invalid-target' | 'failed';
    filePath: string;
    file?: TFile;
    previousContent?: string;
    committedContent?: string;
}

export type TaskSourceMutationGuard = () => boolean;

export interface TaskWriterExclusiveMutationPermit {
    readonly token: symbol;
}

interface TaskWriterSharedMutationPermit {
    readonly token: symbol;
}

export type TaskSourceMutation =
    | {
        kind: 'modify';
        filePath: string;
        expectedContent: string;
        nextContent: string;
    }
    | {
        kind: 'create';
        filePath: string;
        nextContent: string;
    }
    | {
        kind: 'trash';
        filePath: string;
        expectedContent: string;
    };

export interface TaskSourceMutationResult {
    outcome: 'committed' | 'conflict' | 'missing' | 'exists' | 'invalid-target';
    filePath: string;
    previousContent?: string;
    committedContent?: string;
	/** Internal marker for exact post-trash index settlement. */
	deleted?: boolean;
    /** Internal exact handle for immediate post-write indexing. */
    file?: TFile;
}

export interface GuardedTaskSourceFieldUpdate {
    filePropertyDraft?: TaskWriteOptions['filePropertyDraft'];
    inlinePropertyDraft?: readonly InlinePropertyChange[];
    operonId: string;
    format: 'inline' | 'yaml';
    lineNumber?: number;
    fieldValues: Record<string, string>;
	/** Optional exact field precondition evaluated against the sealed source content. */
	expectedFieldValues?: Record<string, string>;
	/** Optional inline checkbox precondition evaluated against the sealed source content. */
	expectedCheckbox?: IndexedTask['checkbox'];
}

export interface GuardedTaskSourceRenderResult {
    ok: boolean;
    content: string;
    reason: string;
}

type YamlFastPathState = 'aggregate' | 'fallback' | 'none';

class TaskWriterMutationGate {
    private activeShared = 0;
    private exclusiveActive = false;
    private exclusiveWaiters: Array<() => void> = [];
    private sharedWaiters: Array<() => void> = [];

    async runShared<T>(operation: () => Promise<T>): Promise<T> {
        await this.acquireShared();
        try {
            return await operation();
        } finally {
            this.activeShared -= 1;
            this.dispatch();
        }
    }

    async runExclusive<T>(operation: () => Promise<T>): Promise<T> {
        await this.acquireExclusive();
        try {
            return await operation();
        } finally {
            this.exclusiveActive = false;
            this.dispatch();
        }
    }

    private async acquireShared(): Promise<void> {
        if (!this.exclusiveActive && this.exclusiveWaiters.length === 0) {
            this.activeShared += 1;
            return;
        }
        await new Promise<void>(resolve => this.sharedWaiters.push(resolve));
    }

    private async acquireExclusive(): Promise<void> {
        if (!this.exclusiveActive && this.activeShared === 0) {
            this.exclusiveActive = true;
            return;
        }
        await new Promise<void>(resolve => this.exclusiveWaiters.push(resolve));
    }

    private dispatch(): void {
        if (this.exclusiveActive || this.activeShared > 0) return;
        const exclusive = this.exclusiveWaiters.shift();
        if (exclusive) {
            this.exclusiveActive = true;
            exclusive();
            return;
        }
        const shared = this.sharedWaiters.splice(0);
        this.activeShared += shared.length;
        for (const resolve of shared) resolve();
    }
}

const PLAIN_FILE_TASK_DETACH_ABORT = new Error('plain-file-task-detach-abort');
const EXACT_MARKDOWN_SOURCE_MUTATION_ABORT = new Error('exact-markdown-source-mutation-abort');

interface TaskWriteResult {
    wrote: boolean;
    yamlFastPath: YamlFastPathState;
    fallbackReason: string;
}

export interface InlineTaskLinePatchResult {
    ok: boolean;
    content: string;
    fallbackReason: string;
}

export interface YamlTaskContentPatchResult {
    ok: boolean;
    content: string;
    fallbackReason: string;
}

export interface SameFileInlineYamlAggregateWriteResult {
    wrote: boolean;
    fallbackReason: string;
}

export interface AggregateSameFileWriteEntry {
    operonId: string;
    fieldValues: Record<string, string>;
}

export interface AggregateSameFileWriteResult {
    wroteOperonIds: string[];
    failedOperonIds: string[];
    lineNumbersShifted: boolean;
}

export type ConditionalTaskFieldWriteOutcome =
    | 'updated'
    | 'already-updated'
    | 'conflict'
    | 'missing';

export interface ConditionalTaskFieldWriteOptions {
    reindex?: 'scheduled' | 'none';
    allowMissingAfterReindex?: boolean;
    additionalExpectedValues?: Record<string, string>;
    fallbackLocation?: {
        filePath: string;
        format: 'inline' | 'yaml';
    };
}

function isSafeMarkdownTaskSourcePath(originalPath: string, normalizedPath: string): boolean {
    if (
        originalPath.length === 0
        || originalPath !== originalPath.trim()
        || originalPath.startsWith('/')
        || originalPath.startsWith('\\')
        || /^[a-zA-Z]:/u.test(originalPath)
        || originalPath.includes('\\')
        || originalPath.includes('\0')
        || originalPath.split('/').some(segment => segment === '' || segment === '.' || segment === '..')
        || originalPath !== normalizedPath
        || !normalizedPath.toLowerCase().endsWith('.md')
    ) return false;
    for (let index = 0; index < originalPath.length; index += 1) {
        const code = originalPath.charCodeAt(index);
        if (code <= 31 || code === 127) return false;
    }
    return true;
}

function findTaskLineIndex(
    lines: string[], filePath: string, operonId: string, _lineHint: number, keyMappings: KeyMapping[],
): number {
    return findInlinePropertyTask(lines.join('\n'), filePath, operonId, keyMappings)?.index ?? -1;
}

export function tryPatchInlineTaskLineContent(
    content: string,
    filePath: string,
    operonId: string,
    fieldValues: Record<string, string>,
    lineHint: number,
    mode: 'merge' | 'replace',
    keyMappings: KeyMapping[] = [],
    protectedKeys: ReadonlySet<string> = new Set(),
): InlineTaskLinePatchResult {
    const lines = content.split('\n');
    const patch = tryPatchInlineTaskLines(
        lines,
        filePath,
        operonId,
        fieldValues,
        lineHint,
        mode,
        keyMappings,
        protectedKeys,
    );
    return patch.ok
        ? { ok: true, content: lines.join('\n'), fallbackReason: 'none' }
        : { ok: false, content, fallbackReason: patch.fallbackReason };
}

function tryPatchInlineTaskLines(
    lines: string[],
    filePath: string,
    operonId: string,
    fieldValues: Record<string, string>,
    lineHint: number,
    mode: 'merge' | 'replace',
    keyMappings: KeyMapping[],
    protectedKeys: ReadonlySet<string> = new Set(),
): { ok: true; fallbackReason: 'none' } | {
    ok: false;
    fallbackReason: 'inline-task-not-found' | 'inline-task-parse-failed';
} {
    const taskLineIndex = findTaskLineIndex(lines, filePath, operonId, lineHint, keyMappings);
    if (taskLineIndex === -1) {
        return { ok: false, fallbackReason: 'inline-task-not-found' };
    }

    const parsed = parseTaskLine(lines[taskLineIndex], taskLineIndex, filePath, keyMappings);
    if (!parsed) {
        return { ok: false, fallbackReason: 'inline-task-parse-failed' };
    }

    const canonicalFieldMap = new Map<string, OperonField>();
    const unmanagedFields: OperonField[] = [];
    for (const field of parsed.fields) {
        const canonicalKey = field.key;
        if (canonicalKey === 'pinned') continue;
        if (canonicalKey === 'tags') {
            // Only an explicit tag edit replaces both hashtags and inline tag fields.
            if (!('_tags' in fieldValues)) unmanagedFields.push(field);
            continue;
        }
        const fieldType = getManagedTaskFieldType(canonicalKey, keyMappings);
        if (!fieldType || keyMappings.some(mapping => mapping.isSystem === false && mapping.canonicalKey === canonicalKey)) {
            unmanagedFields.push(field);
            continue;
        }
        canonicalFieldMap.set(canonicalKey, {
            ...field,
            key: canonicalKey,
            type: fieldType,
            isCanonical: true,
        });
    }
    parsed.fields = [...unmanagedFields, ...Array.from(canonicalFieldMap.values())];

    if ('_description' in fieldValues) {
        parsed.description = fieldValues['_description'];
    }
    if ('_tags' in fieldValues) {
        parsed.tags = fieldValues['_tags']
            ? fieldValues['_tags'].split(';').map(tag => tag.trim()).filter(Boolean)
            : [];
    }
    if ('_checkbox' in fieldValues) {
        parsed.checkbox = fieldValues['_checkbox'] as 'open' | 'done' | 'cancelled';
    }

	for (const [key, rawValue] of Object.entries(fieldValues)) {
		if (key.startsWith('_')) continue;
		if (key === 'pinned' || protectedKeys.has(key)) continue;
        if (parsed.fields.filter(field => field.key === key).length > 1) return { ok: false, fallbackReason: 'inline-task-parse-failed' };
		const fieldType = getManagedTaskFieldType(key, keyMappings);
		if (!fieldType) continue;
		const value = key === 'taskGallery'
			? normalizeTaskMediaReferenceList(rawValue)
			: rawValue;

        const existing = parsed.fields.find(f => f.key === key);
        if (value === '') {
            parsed.fields = parsed.fields.filter(f => f.key !== key);
        } else if (existing) {
            existing.value = value;
            existing.rawValue = value;
        } else if (value) {
            parsed.fields.push({
                sourceKey: key,
                key,
                value,
                rawValue: value,
                type: fieldType,
                isCanonical: true,
                containerRange: { from: 0, to: 0 },
                valueRange: { from: 0, to: 0 },
            });
        }
    }

    if (mode === 'replace') {
        const incomingKeys = new Set(
            Object.keys(fieldValues).filter(key => !key.startsWith('_'))
        );
        parsed.fields = parsed.fields.filter(f => {
            if (!isManagedTaskFieldCanonicalKey(f.key, keyMappings)) return true;
            if (incomingKeys.has(f.key) || protectedKeys.has(f.key)) return true;
            if (f.key === 'operonId' || f.key === 'datetimeCreated' || f.key === 'related') return true;
            return false;
        });
    }

    lines[taskLineIndex] = serializeTask(parsed, keyMappings);
    return { ok: true, fallbackReason: 'none' };
}

export function tryPatchYamlTaskContent(
    content: string,
    operonId: string,
    fieldValues: Record<string, string>,
    mode: 'merge' | 'replace',
    keyMappings: KeyMapping[],
): YamlTaskContentPatchResult {
    const match = content.match(/^(---\r?\n)([\s\S]*?)(\r?\n---(?:\r?\n|$))/u);
    if (!match) {
        return { ok: false, content, fallbackReason: 'malformed-frontmatter' };
    }
    let frontmatter: unknown;
    try {
        frontmatter = parseYaml(match[2] + '\n');
    } catch {
        return { ok: false, content, fallbackReason: 'yaml-parse-failed' };
    }
    if (!frontmatter || typeof frontmatter !== 'object' || Array.isArray(frontmatter)) {
        return { ok: false, content, fallbackReason: 'yaml-object-missing' };
    }
    const mutable = frontmatter as Record<string, unknown>;
    const operonAliases = getManagedYamlAliases('operonId', keyMappings);
    const exactIds = operonAliases
        .filter(key => Object.prototype.hasOwnProperty.call(mutable, key))
        .map(key => mutable[key])
        .filter(value => typeof value === 'string' || typeof value === 'number')
        .map(value => String(value).trim())
        .filter(Boolean);
    if (exactIds.length !== 1 || exactIds[0] !== operonId) {
        return { ok: false, content, fallbackReason: 'operonId-mismatch' };
    }
    const formattingPlan = applyYamlTaskFieldValues(
        mutable,
        fieldValues,
        mode,
        keyMappings,
    );
    const serialized = stringifyYaml(mutable).replace(/\r?\n$/, '');
    const rebuilt = `${match[1]}${serialized}${match[3]}${content.slice(match[0].length)}`;
    return {
        ok: true,
        content: normalizeYamlFrontmatterFormatting(rebuilt, formattingPlan),
        fallbackReason: 'none',
    };
}

export function tryDetachYamlTaskPropertiesContent(
    content: string,
    operonId: string,
    selectedCanonicalKeys: readonly string[],
    keyMappings: KeyMapping[],
): { ok: true; content: string } | { ok: false; content: string } {
    const match = content.match(/^(---\r?\n)([\s\S]*?)(\r?\n---(?:\r?\n|$))/u);
    if (!match) return { ok: false, content };
    let frontmatter: unknown;
    try {
        frontmatter = parseYaml(match[2] + '\n');
    } catch {
        return { ok: false, content };
    }
    if (!frontmatter || typeof frontmatter !== 'object' || Array.isArray(frontmatter)) {
        return { ok: false, content };
    }
    const mutable = frontmatter as Record<string, unknown>;
    const selected = new Set(selectedCanonicalKeys.map(key => key.trim()).filter(Boolean));
    if (!selected.has('operonId')) return { ok: false, content };
    const identityEntries = getManagedYamlAliases('operonId', keyMappings)
        .filter(yamlKey => Object.prototype.hasOwnProperty.call(mutable, yamlKey))
        .map(yamlKey => mutable[yamlKey])
        .filter(value => typeof value === 'string' || typeof value === 'number')
        .map(value => String(value).trim())
        .filter(Boolean);
    if (identityEntries.length !== 1 || identityEntries[0] !== operonId) {
        return { ok: false, content };
    }
    for (const canonicalKey of selected) {
        const aliases = getManagedYamlAliases(canonicalKey, keyMappings);
        if (!aliases.some(yamlKey => Object.prototype.hasOwnProperty.call(mutable, yamlKey))) {
            return { ok: false, content };
        }
    }
    for (const canonicalKey of selected) {
        for (const yamlKey of getManagedYamlAliases(canonicalKey, keyMappings)) {
            delete mutable[yamlKey];
        }
    }
    const serialized = stringifyYaml(mutable).replace(/\r?\n$/, '');
    return {
        ok: true,
        content: `${match[1]}${serialized}${match[3]}${content.slice(match[0].length)}`,
    };
}

export class TaskWriter {
    private app: App;
    private indexer: TaskWriterIndexerPort;
    private keyMappings: KeyMapping[];
    private hooks: TaskWriterHooks;
    private fileWriteQueue = new WriteQueue();
    private fileMutationGate = new TaskWriterMutationGate();
    private activeExclusiveMutationToken: symbol | null = null;
    private activeSharedMutationTokens = new Set<symbol>();
    private unsettledRelationshipTargets = new Map<string, Set<string>>();

    constructor(app: App, indexer: TaskWriterIndexerPort, keyMappings: KeyMapping[], hooks: TaskWriterHooks = {}) {
        this.app = app;
        this.indexer = indexer;
        this.keyMappings = keyMappings.map(mapping => ({ ...mapping }));
        this.hooks = hooks;
    }

    private markdownSources = new Map<TFile, TaskMarkdownSource>();
    private markdownSourceCompletions = new Map<TFile, { source: TaskMarkdownSource; done: Promise<void>; release: () => void }>();

    /** Wait before entering the compound writer gate, so a creator can finish its
     * existing queued parent writes. Never wait for a foreign binding while locked. */
    async waitForMarkdownSources(paths: readonly string[], ownedSources: readonly TaskMarkdownSource[] = []): Promise<void> {
        const wanted = new Set(paths);
        for (;;) {
            const pending = [...this.markdownSourceCompletions].filter(([file]) => wanted.has(file.path) && !ownedSources.some(source => source.file === file && this.isMarkdownSourceOwner(source))).map(([, entry]) => entry.done);
            if (!pending.length) return;
            const editor = ownedSources.find(source => source.verifiesWrites && this.isMarkdownSourceOwner(source));
            if (editor) {
                // Two cross-file moves must not each retain the file the other needs.
                await this.releaseMarkdownSource(editor);
                await this.acquireEditorSource(editor, 1500, wanted);
                await editor.read();
                return;
            }
            await Promise.all(pending);
        }
    }

    async withMarkdownSource<T>(source: TaskMarkdownSource, operation: () => Promise<T>): Promise<T> {
        return this.withMarkdownSources([source], operation);
    }

    hasMarkdownSource(file: TFile): boolean { return this.markdownSources.has(file) || this.markdownSourceCompletions.has(file); }

    isMarkdownSourceOwner(source: TaskMarkdownSource): boolean {
        return this.markdownSources.get(source.file) === source || this.markdownSourceCompletions.get(source.file)?.source === source;
    }

    private bindMarkdownSource(source: TaskMarkdownSource): void {
        let release!: () => void;
        const done = new Promise<void>(resolve => { release = resolve; });
        // A Task Editor receipt belongs to one request. Other operations on this
        // file may not borrow its draft or accidentally acknowledge its save.
        if (!source.verifiesWrites) this.markdownSources.set(source.file, source);
        this.markdownSourceCompletions.set(source.file, { source, done, release });
    }

    private async releaseMarkdownSource(source: TaskMarkdownSource): Promise<void> {
        if (!this.isMarkdownSourceOwner(source)) return;
        if (!source.verifiesWrites) await this.fileWriteQueue.enqueue(this.getFileWriteQueueKey(source.file.path), async () => {});
        if (this.markdownSources.get(source.file) === source) this.markdownSources.delete(source.file);
        this.markdownSourceCompletions.get(source.file)?.release();
        this.markdownSourceCompletions.delete(source.file);
    }

    // Wait outside the mutation gate. Only a read-only barrier can outlive the deadline.
    private async acquireEditorSource(source: TaskMarkdownSource, timeoutMs: number, paths?: ReadonlySet<string>): Promise<void> {
        const file = source.file;
        const owner = getOwnerWindow(this.app.workspace.containerEl);
        let timer: number | undefined;
        const timeout = new Promise<never>((_, reject) => {
            timer = owner.setTimeout(() => reject(new MarkdownSourceBusy()), timeoutMs);
        });
        try {
            for (;;) {
                const pending = this.markdownSourceCompletions.get(file) ?? (paths
                    ? [...this.markdownSourceCompletions.values()].find(entry => paths.has(entry.source.file.path)) : undefined);
                if (pending) await Promise.race([pending.done, timeout]);
                await Promise.race([this.fileWriteQueue.enqueue(this.getFileWriteQueueKey(file.path), async () => {}), timeout]);
                if (this.hasMarkdownSource(file) || paths && [...this.markdownSourceCompletions.keys()].some(other => paths.has(other.path))) continue;
                this.bindMarkdownSource(source);
                return;
            }
        } finally { owner.clearTimeout(timer); }
    }

    async withQueuedMarkdownSource<T>(source: TaskMarkdownSource, operation: () => Promise<T>, timeoutMs = 1500): Promise<T> {
        await this.acquireEditorSource(source, timeoutMs);
        try { return await operation(); }
        finally { await this.releaseMarkdownSource(source); }
    }

    /** A user decision must not keep another editor or a compound writer waiting. */
    async outsideMarkdownSource<T>(source: TaskMarkdownSource, decide: () => Promise<T>): Promise<T> {
        if (!this.isMarkdownSourceOwner(source)) throw new MarkdownSourceBusy();
        await this.releaseMarkdownSource(source);
        const decision = await decide();
        await this.acquireEditorSource(source, 1500);
        await source.read(); // revalidate the original decision inputs after reacquiring
        return decision;
    }

    /** Callers coordinate compound writes under their existing mutation permit. Drain
     * every writer queue before taking any native drawing synchronization lease. */
    async withMarkdownSources<T>(sources: readonly TaskMarkdownSource[], operation: () => Promise<T>): Promise<T> {
        for (const source of sources) await this.fileWriteQueue.enqueue(this.getFileWriteQueueKey(source.file.path), async () => {});
        if (sources.some(source => this.hasMarkdownSource(source.file))) throw new Error('A drawing task operation is already pending');
        for (const source of sources) this.bindMarkdownSource(source);
        try { return await operation(); }
        finally {
            for (const source of sources) await this.releaseMarkdownSource(source);
        }
    }

    readTaskMarkdownSource(file: TFile): Promise<string> { return this.readMarkdown(file); }

    private readMarkdown(file: TFile): Promise<string> {
        return this.markdownSources.get(file)?.read() ?? this.app.vault.read(file);
    }

    private async modifyMarkdown(file: TFile, expected: string, next: string): Promise<void> {
        const source = this.markdownSources.get(file);
        if (source) await source.write(expected, next);
        else await this.app.vault.modify(file, next);
    }

    private async processMarkdown(file: TFile, transform: (content: string) => string, editorSource?: TaskMarkdownSource): Promise<string> {
        if (editorSource && (editorSource.file !== file || !this.isMarkdownSourceOwner(editorSource))) throw EXACT_MARKDOWN_SOURCE_MUTATION_ABORT;
        const source = editorSource ?? this.markdownSources.get(file);
        if (!source) return this.app.vault.process(file, transform);
        const expected = await source.read();
        const next = transform(expected);
        return next === expected && !editorSource ? expected : source.write(expected, next);
    }

    private async processMarkdownFrontmatter(file: TFile, transform: (frontmatter: Record<string, unknown>) => void): Promise<void> {
        if (!this.markdownSources.has(file)) return this.app.fileManager.processFrontMatter(file, transform);
        await this.processMarkdown(file, content => {
            const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content);
            if (!match) throw new Error('Drawing frontmatter missing');
            const parsed: unknown = parseYaml(match[1]);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Drawing frontmatter invalid');
            const frontmatter = parsed as Record<string, unknown>;
            const before = JSON.stringify(frontmatter);
            transform(frontmatter);
            if (before === JSON.stringify(frontmatter)) return content;
            const newline = content.includes('\r\n') ? '\r\n' : '\n';
            return '---' + newline + stringifyYaml(frontmatter).trimEnd().replace(/\r?\n/g, newline) + newline + '---' + newline + content.slice(match[0].length);
        });
    }

    async runExclusiveTaskMutation<T>(
        operation: (permit: TaskWriterExclusiveMutationPermit) => Promise<T>,
    ): Promise<T> {
        return await this.fileMutationGate.runExclusive(async () => {
            const token = Symbol('task-writer-exclusive-mutation');
            this.activeExclusiveMutationToken = token;
            try {
                return await operation(Object.freeze({ token }));
            } finally {
                this.activeExclusiveMutationToken = null;
            }
        });
    }

    private async runSharedTaskMutation<T>(
        operation: (permit: TaskWriterSharedMutationPermit) => Promise<T>,
    ): Promise<T> {
        return await this.fileMutationGate.runShared(async () => {
            const token = Symbol('task-writer-shared-mutation');
            this.activeSharedMutationTokens.add(token);
            try {
                return await operation(Object.freeze({ token }));
            } finally {
                this.activeSharedMutationTokens.delete(token);
            }
        });
    }

    private async enqueueFileMutation<T>(
        key: string,
        operation: () => Promise<T>,
        permit?: TaskWriterExclusiveMutationPermit | TaskWriterSharedMutationPermit,
    ): Promise<T> {
        const coordinated = async (): Promise<T> => {
            if (!this.hooks.withMarkdownSource) return operation();
            const file = this.app.vault.getAbstractFileByPath(key.slice('task-file:'.length));
            if (!(file instanceof TFile) || this.markdownSources.has(file)) return operation();
            return this.hooks.withMarkdownSource(file, async source => {
                if (!source) return operation();
                // Do not drain the queue we are currently running in. Compound callers
                // retain their existing binding; ordinary writes borrow this native lease.
                this.markdownSources.set(file, source);
                try { return await operation(); }
                finally { this.markdownSources.delete(file); }
            });
        };
        if (
            permit?.token === this.activeExclusiveMutationToken
            || (permit && this.activeSharedMutationTokens.has(permit.token))
        ) {
            return await this.fileWriteQueue.enqueue(key, coordinated);
        }
        return await this.fileMutationGate.runShared(async () => (
            await this.fileWriteQueue.enqueue(key, coordinated)
        ));
    }

    /** Update key mappings when settings change. */
    updateKeyMappings(keyMappings: KeyMapping[]): void {
        this.keyMappings = keyMappings.map(mapping => ({ ...mapping }));
    }

    /**
     * Read the exact managed YAML properties that can be removed when a file
     * task is converted back into a normal note. The returned source snapshot
     * is deliberately carried into the destructive write as an optimistic
     * concurrency guard; a picker must never clean a file that changed while
     * it was open.
     */
    async getPlainFileTaskPropertyCatalog(operonId: string): Promise<PlainFileTaskCatalogResult> {
        const task = this.indexer.getTask(operonId);
        if (!task) return { outcome: 'missing', filePath: null };
        if (this.blockDuplicateConflict(operonId)) {
            return { outcome: 'conflict', filePath: task.primary.filePath };
        }
        if (task.primary.format !== 'yaml') {
            return { outcome: 'unsupported', filePath: task.primary.filePath };
        }
        const file = this.app.vault.getAbstractFileByPath(task.primary.filePath);
        if (!(file instanceof TFile) || file.extension !== 'md') {
            return { outcome: 'missing', filePath: task.primary.filePath };
        }

        return await this.enqueueFileMutation(this.getFileWriteQueueKey(file.path), async () => {
            const content = await this.app.vault.read(file);
            const frontmatter = this.parseYamlFrontmatter(content);
            if (!frontmatter || !this.frontmatterHasExactSingleOperonId(frontmatter, operonId)) {
                return { outcome: 'conflict', filePath: file.path };
            }
            return {
                outcome: 'ready',
                filePath: file.path,
                expectedContent: content,
                properties: this.collectPlainFileTaskPropertyOptions(frontmatter),
            };
        });
    }

    /**
     * Remove selected managed YAML keys in one frontmatter transaction. This
     * is intentionally separate from normal task field writes: it removes the
     * identity itself and must not attempt any task lookup after that point.
     */
    async detachYamlTaskProperties(
        operonId: string,
        expectedContent: string,
        selectedCanonicalKeys: readonly string[],
        guard?: TaskSourceMutationGuard,
        permit?: TaskWriterExclusiveMutationPermit,
    ): Promise<DetachYamlTaskPropertiesResult> {
        const task = this.indexer.getTask(operonId);
        if (!task) return { outcome: 'missing', filePath: null };
        if (this.blockDuplicateConflict(operonId)) {
            return { outcome: 'conflict', filePath: task.primary.filePath };
        }
        if (task.primary.format !== 'yaml') {
            return { outcome: 'unsupported', filePath: task.primary.filePath };
        }
        const file = this.app.vault.getAbstractFileByPath(task.primary.filePath);
        if (!(file instanceof TFile) || file.extension !== 'md') {
            return { outcome: 'missing', filePath: task.primary.filePath };
        }
        const selected = new Set(selectedCanonicalKeys.map(key => key.trim()).filter(Boolean));
        if (!selected.has('operonId')) {
            return { outcome: 'unsupported', filePath: file.path };
        }

        try {
            return await this.enqueueFileMutation(this.getFileWriteQueueKey(file.path), async () => {
                let plannedContent = '';
                try {
                    const committedContent = await this.app.vault.process(file, currentContent => {
                        if (currentContent !== expectedContent || (guard && !guard())) {
                            throw PLAIN_FILE_TASK_DETACH_ABORT;
                        }
                        const plan = tryDetachYamlTaskPropertiesContent(
                            currentContent,
                            operonId,
                            selectedCanonicalKeys,
                            this.keyMappings,
                        );
                        if (!plan.ok) throw PLAIN_FILE_TASK_DETACH_ABORT;
                        plannedContent = plan.content;
                        this.hooks.onBeforeWriteFile?.(file.path);
                        return plan.content;
                    });
                    return {
                        outcome: 'detached',
                        filePath: file.path,
                        file,
                        previousContent: expectedContent,
                        committedContent,
                    };
                } catch (error) {
                    if (error === PLAIN_FILE_TASK_DETACH_ABORT) {
                        return { outcome: 'conflict', filePath: file.path };
                    }
                    const persistedContent = await this.app.vault.read(file).catch(() => undefined);
                    if (plannedContent && persistedContent === plannedContent) {
                        return {
                            outcome: 'detached',
                            filePath: file.path,
                            file,
                            previousContent: expectedContent,
                            committedContent: persistedContent,
                        };
                    }
                    if (persistedContent !== undefined && persistedContent !== expectedContent) {
                        return { outcome: 'conflict', filePath: file.path, previousContent: persistedContent };
                    }
                    console.error('Operon: file task conversion cleanup failed.', error);
                    return { outcome: 'failed', filePath: file.path };
                }
            }, permit);
        } catch (error) {
            console.error('Operon: file task conversion cleanup failed.', error);
            return { outcome: 'failed', filePath: file.path };
        }
    }

    /** Atomically replace one Markdown file only when its full source matches. */
    async applyExactMarkdownSourceMutation(
        filePathInput: string,
        expectedContent: string,
        nextContent: string,
        guard?: TaskSourceMutationGuard,
        permit?: TaskWriterExclusiveMutationPermit,
        origin: 'runtime' | 'plugin' = 'runtime',
        editorSource?: TaskMarkdownSource,
    ): Promise<ExactMarkdownSourceMutationResult> {
        const filePath = normalizePath(filePathInput);
        if (!isSafeMarkdownTaskSourcePath(filePathInput, filePath)) {
            return { outcome: 'invalid-target', filePath };
        }
        try {
            return await this.enqueueFileMutation(this.getFileWriteQueueKey(filePath), async () => {
                const pathAllowed = origin === 'plugin' && this.hooks.validatePluginWritePath
                    ? await this.hooks.validatePluginWritePath(filePath, false)
                    : !this.hooks.validateWritePath || await this.hooks.validateWritePath(filePath, false);
                if (!pathAllowed) {
                    return { outcome: 'invalid-target', filePath };
                }
                const file = this.app.vault.getAbstractFileByPath(filePath);
                if (!(file instanceof TFile) || file.extension !== 'md') {
                    return { outcome: 'missing', filePath };
                }
                try {
                    if (editorSource && (editorSource.file !== file || !this.isMarkdownSourceOwner(editorSource)))
                        return { outcome: 'conflict', filePath };
                    const source = editorSource ?? this.markdownSources.get(file);
                    const committedContent = source
                        ? await source.write(expectedContent, nextContent, () => {
                            if (guard && !guard()) return false;
                            this.hooks.onBeforeWriteFile?.(file.path);
                            return true;
                        })
                        : await this.app.vault.process(file, currentContent => {
                        if (currentContent !== expectedContent || (guard && !guard())) {
                            throw EXACT_MARKDOWN_SOURCE_MUTATION_ABORT;
                        }
                        this.hooks.onBeforeWriteFile?.(file.path);
                        return nextContent;
                    });
                    return {
                        outcome: 'committed',
                        filePath,
                        file,
                        previousContent: expectedContent,
                        committedContent,
                    };
                } catch (error) {
                    if (error === EXACT_MARKDOWN_SOURCE_MUTATION_ABORT) {
                        return { outcome: 'conflict', filePath };
                    }
                    if (editorSource?.verifiesWrites) return { outcome: 'failed', filePath };
                    const persistedContent = await this.app.vault.read(file).catch(() => undefined);
                    if (persistedContent === nextContent) {
                        return {
                            outcome: 'committed',
                            filePath,
                            file,
                            previousContent: expectedContent,
                            committedContent: persistedContent,
                        };
                    }
                    if (persistedContent !== undefined && persistedContent !== expectedContent) {
                        return { outcome: 'conflict', filePath, previousContent: persistedContent };
                    }
                    console.error('Operon: exact Markdown source mutation failed.', error);
                    return { outcome: 'failed', filePath };
                }
            }, permit);
        } catch (error) {
            console.error('Operon: exact Markdown source mutation failed.', error);
            return { outcome: 'failed', filePath };
        }
    }

    /**
     * Canonical source transaction used by Runtime-owned creation and source transitions. The
     * source comparison and write share TaskWriter's existing per-file queue,
     * so UI and agent mutations cannot race through independent locks.
     */
    async applyTaskSourceMutation(
        mutation: TaskSourceMutation,
        guard?: TaskSourceMutationGuard,
        permit?: TaskWriterExclusiveMutationPermit,
        origin: 'runtime' | 'plugin' = 'runtime',
        editorSource?: TaskMarkdownSource,
    ): Promise<TaskSourceMutationResult> {
        const filePath = normalizePath(mutation.filePath);
        if (!isSafeMarkdownTaskSourcePath(mutation.filePath, filePath)) {
            return { outcome: 'invalid-target', filePath };
        }
        const validatePath = origin === 'plugin' && this.hooks.validatePluginWritePath
            ? this.hooks.validatePluginWritePath
            : this.hooks.validateWritePath;
        return await this.enqueueFileMutation(this.getFileWriteQueueKey(filePath), async () => {
            if (
                validatePath
                && !(await validatePath(filePath, mutation.kind === 'create'))
            ) {
                return { outcome: 'invalid-target', filePath };
            }
            const current = this.app.vault.getAbstractFileByPath(filePath);
            if (editorSource && (origin !== 'plugin' || mutation.kind !== 'modify' || current !== editorSource.file
                || !this.isMarkdownSourceOwner(editorSource))) return { outcome: 'conflict', filePath };
            if (mutation.kind === 'create') {
                if (current) return { outcome: 'exists', filePath };
                const relationshipAuthority = this.analyzeSourceRelationshipAuthority(
                    mutation.nextContent,
                    filePath,
                );
                if (!relationshipAuthority.valid) {
                    return { outcome: 'conflict', filePath };
                }
                const slashIndex = filePath.lastIndexOf('/');
                if (slashIndex >= 0) {
                    const parent = this.app.vault.getAbstractFileByPath(filePath.slice(0, slashIndex));
                    if (!(parent instanceof TFolder)) return { outcome: 'missing', filePath };
                }
                if (
                    validatePath
                    && !(await validatePath(filePath, true))
                ) {
                    return { outcome: 'invalid-target', filePath };
                }
                if (guard && !guard()) return { outcome: 'conflict', filePath };
                this.hooks.onBeforeWriteFile?.(filePath);
                const createdFile = await this.app.vault.create(filePath, mutation.nextContent);
                this.recordSourceRelationshipTargets(relationshipAuthority.relationships);
                return {
                    outcome: 'committed',
                    filePath,
                    committedContent: mutation.nextContent,
                    file: createdFile,
                };
            }
            if (!(current instanceof TFile) || current.extension !== 'md') {
                return { outcome: 'missing', filePath };
            }
            const previousContent = editorSource ? await editorSource.read() : await this.app.vault.read(current);
            if (previousContent !== mutation.expectedContent) {
                return { outcome: 'conflict', filePath, previousContent };
            }
            if (
                validatePath
                && !(await validatePath(filePath, false))
            ) {
                return { outcome: 'invalid-target', filePath };
            }
            const validatedCurrent = this.app.vault.getAbstractFileByPath(filePath);
            if (!(validatedCurrent instanceof TFile) || validatedCurrent.extension !== 'md') {
                return { outcome: 'missing', filePath };
            }
            if (editorSource && validatedCurrent !== editorSource.file) return { outcome: 'conflict', filePath };
            const validatedContent = editorSource ? await editorSource.read() : await this.app.vault.read(validatedCurrent);
            if (validatedContent !== mutation.expectedContent) {
                return { outcome: 'conflict', filePath, previousContent: validatedContent };
            }
            if (guard && !guard()) {
                return { outcome: 'conflict', filePath, previousContent: validatedContent };
            }
            if (mutation.kind === 'trash') {
                this.hooks.onBeforeWriteFile?.(filePath);
                await this.app.fileManager.trashFile(validatedCurrent);
                return {
                    outcome: 'committed',
                    filePath,
                    previousContent: validatedContent,
					deleted: true,
                };
            }
            const relationshipAuthority = this.analyzeSourceRelationshipAuthority(
                mutation.nextContent,
                filePath,
            );
            if (!relationshipAuthority.valid) {
                return { outcome: 'conflict', filePath, previousContent: validatedContent };
            }
            this.hooks.onBeforeWriteFile?.(filePath);
            const source = editorSource ?? this.markdownSources.get(validatedCurrent);
            if (source) await source.write(mutation.expectedContent, mutation.nextContent, guard);
            else await this.app.vault.modify(validatedCurrent, mutation.nextContent);
            this.recordSourceRelationshipTargets(relationshipAuthority.relationships);
            return {
                outcome: 'committed',
                filePath,
                previousContent: validatedContent,
                committedContent: mutation.nextContent,
                file: validatedCurrent,
            };
        }, permit);
    }

    /**
     * Compare, create/update, and patch exact task fields as one per-source
     * queued commit. This is the Agent Runtime atomic task-source primitive.
     */
    async applyGuardedTaskSourceMutation(
        mutation: {
            filePath: string;
            expectedContent: string | null;
            nextContent: string;
            taskUpdates: readonly GuardedTaskSourceFieldUpdate[];
        },
    ): Promise<TaskSourceMutationResult> {
        const filePath = normalizePath(mutation.filePath);
        if (!isSafeMarkdownTaskSourcePath(mutation.filePath, filePath)) {
            return { outcome: 'invalid-target', filePath };
        }
        return await this.enqueueFileMutation(this.getFileWriteQueueKey(filePath), async () => {
            if (
                this.hooks.validateWritePath
                && !(await this.hooks.validateWritePath(filePath, mutation.expectedContent === null))
            ) {
                return { outcome: 'invalid-target', filePath };
            }
            const current = this.app.vault.getAbstractFileByPath(filePath);
            let committedFile: TFile;
            if (mutation.expectedContent === null) {
                if (current) return { outcome: 'exists', filePath };
            } else {
                if (!(current instanceof TFile) || current.extension !== 'md') {
                    return { outcome: 'missing', filePath };
                }
                const currentContent = await this.app.vault.read(current);
                if (currentContent !== mutation.expectedContent) {
                    return { outcome: 'conflict', filePath, previousContent: currentContent };
                }
            }

            const rendered = this.renderGuardedTaskSourceContent(
                filePath,
                mutation.nextContent,
                mutation.taskUpdates,
            );
            if (!rendered.ok) return { outcome: 'conflict', filePath };
            const committedContent = rendered.content;

            if (mutation.expectedContent === null) {
                const slashIndex = filePath.lastIndexOf('/');
                if (slashIndex >= 0) {
                    const parent = this.app.vault.getAbstractFileByPath(filePath.slice(0, slashIndex));
                    if (!(parent instanceof TFolder)) return { outcome: 'missing', filePath };
                }
                if (
                    this.hooks.validateWritePath
                    && !(await this.hooks.validateWritePath(filePath, true))
                ) {
                    return { outcome: 'invalid-target', filePath };
                }
                this.hooks.onBeforeWriteFile?.(filePath);
                committedFile = await this.app.vault.create(filePath, committedContent);
            } else {
                const file = this.app.vault.getAbstractFileByPath(filePath);
                if (!(file instanceof TFile) || file.extension !== 'md') {
                    return { outcome: 'missing', filePath };
                }
                if (
                    this.hooks.validateWritePath
                    && !(await this.hooks.validateWritePath(filePath, false))
                ) {
                    return { outcome: 'invalid-target', filePath };
                }
                const validatedFile = this.app.vault.getAbstractFileByPath(filePath);
                if (!(validatedFile instanceof TFile) || validatedFile.extension !== 'md') {
                    return { outcome: 'missing', filePath };
                }
                const validatedContent = await this.app.vault.read(validatedFile);
                if (validatedContent !== mutation.expectedContent) {
                    return {
                        outcome: 'conflict',
                        filePath,
                        previousContent: validatedContent,
                    };
                }
                this.hooks.onBeforeWriteFile?.(filePath);
                await this.app.vault.modify(validatedFile, committedContent);
                committedFile = validatedFile;
            }
            return {
                outcome: 'committed',
                filePath,
                ...(mutation.expectedContent === null ? {} : { previousContent: mutation.expectedContent }),
                committedContent,
                file: committedFile,
            };
        });
    }

    /** Supply a file only when the timestamp expectations came from the task index. */
    prepareIndexedYamlExpectedFields(
        content: string, expected: Record<string, string>, task?: IndexedTask,
        file?: TFile,
    ): Record<string, string> | null {
        const result = { ...expected };
        if (result['_checkbox'] !== undefined) {
            // File Task checkbox state is derived, not stored in YAML. Keep its
            // entire indexed source basis guarded, including absent terminal dates.
            if (!task || task.primary.format !== 'yaml' || result['_checkbox'] !== task.checkbox) return null;
            for (const key of ['status', 'dateCompleted', 'dateCancelled']) {
                const indexedValue = task.fieldValues[key] ?? '';
                if (result[key] !== undefined && result[key] !== indexedValue) return null;
                result[key] = indexedValue;
            }
            delete result['_checkbox'];
        }
        const keys = ['taskColor', 'taskIcon'].filter(key => expected[key] !== undefined);
        const timestamps = file
            ? (['datetimeCreated', 'datetimeModified'] as const).filter(key => expected[key] !== undefined)
            : [];
        if (keys.length === 0 && timestamps.length === 0) return result;
        const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u);
        let parsed: unknown;
        try { parsed = match ? parseYaml(match[1]) : null; } catch { return null; }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
        const frontmatter = parsed as Record<string, unknown>;
        for (const key of keys) {
            const source = this.readYamlFieldForConditionalWrite(frontmatter, key);
            const normalize = key === 'taskColor' ? normalizeTaskColorValue : normalizeTaskIconValue;
            if (source.kind === 'ambiguous' || normalize(source.value) !== normalize(expected[key])) return null;
            result[key] = source.value;
        }
        if (file && timestamps.length > 0) {
            const stored = {
                datetimeCreated: this.readYamlFieldForConditionalWrite(frontmatter, 'datetimeCreated'),
                datetimeModified: this.readYamlFieldForConditionalWrite(frontmatter, 'datetimeModified'),
            };
            const effective = resolveYamlTaskEffectiveTimestamps({
                ...file.stat,
                storedCreated: stored.datetimeCreated.kind === 'value' ? normalizeLegacyCreatedDatetime(stored.datetimeCreated.value) : '',
                storedModified: stored.datetimeModified.kind === 'value' ? stored.datetimeModified.value : '',
            });
            for (const key of timestamps) {
                const source = stored[key];
                if (source.kind === 'ambiguous' || effective[key] !== expected[key]) return null;
                // A stale revision can share the same second-resolution indexed timestamp.
                if (source.value !== expected[key] && this.indexer.isIndexedSourceCurrent?.(file) !== true) return null;
                result[key] = source.value;
            }
        }
        return result;
    }

    /**
     * Pure companion to applyGuardedTaskSourceMutation. Runtime preview uses
     * this exact renderer so apply can compare-and-set the content that was
     * sealed without running a parallel task serialization path.
     */
    renderGuardedTaskSourceContent(
        filePath: string,
        content: string,
        taskUpdates: readonly GuardedTaskSourceFieldUpdate[],
    ): GuardedTaskSourceRenderResult {
		for (const update of taskUpdates) {
			if (
				(update.expectedFieldValues || update.expectedCheckbox !== undefined)
				&& !this.taskFieldsMatchSourceContent(filePath, content, update)
			) {
				return { ok: false, content, reason: 'expected-fields-mismatch' };
			}
		}
        if (!this.hooks.getInlinePropertyDefinitions?.()?.entries.length && taskUpdates.every(update => update.format === 'inline' && !update.inlinePropertyDraft?.length)) {
            const lines = content.split('\n');
            for (const update of taskUpdates) {
                const patch = tryPatchInlineTaskLines(
                    lines,
                    filePath,
                    update.operonId,
                    update.fieldValues,
                    update.lineNumber ?? -1,
                    'merge',
                    this.keyMappings,
                );
                if (!patch.ok) {
                    return { ok: false, content, reason: patch.fallbackReason };
                }
            }
            return { ok: true, content: lines.join('\n'), reason: 'none' };
        }
        let renderedContent = content;
        for (const update of taskUpdates) {
            if (update.format === 'inline') {
                const fields = { ...update.fieldValues };
                if (update.inlinePropertyDraft?.length) {
                    try { renderedContent = patchInlineProperties(renderedContent, filePath, update.operonId, update.inlinePropertyDraft, this.keyMappings, this.hooks.getInlinePropertyDefinitions?.()); }
                    catch { return { ok: false, content, reason: 'inline-property-conflict' }; }
                    for (const change of update.inlinePropertyDraft) {
                        delete fields[change.sourceName];
                        const mapping = this.keyMappings.find(item => item.visiblePropertyName === change.sourceName || item.canonicalKey === change.sourceName);
                        if (mapping) delete fields[mapping.canonicalKey];
                    }
                }
                const patch = this.patchInlineTaskContent(
                    renderedContent,
                    filePath,
                    update.operonId,
                    fields,
                    update.lineNumber ?? -1,
                    'merge',
                    this.keyMappings,
                );
                if (!patch.ok) {
                    return {
                        ok: false,
                        content,
                        reason: patch.fallbackReason,
                    };
                }
                renderedContent = patch.content;
                continue;
            }
            if (update.filePropertyDraft) {
                const next = this.renderFilePropertyDraft(renderedContent, update.operonId, update.fieldValues, update.filePropertyDraft);
                if (next === null) return { ok: false, content, reason: 'file-property-conflict' };
                renderedContent = next;
                continue;
            }
            const aggregatePatch = tryPatchAggregateYamlFrontmatter(
                renderedContent,
                update.operonId,
                update.fieldValues,
                this.keyMappings,
            );
            const patch = aggregatePatch.ok
                ? aggregatePatch
                : tryPatchYamlTaskContent(
                    renderedContent,
                    update.operonId,
                    update.fieldValues,
                    'merge',
                    this.keyMappings,
                );
            if (!patch.ok) {
                return {
                    ok: false,
                    content,
                    reason: `${aggregatePatch.fallbackReason}:${patch.fallbackReason}`,
                };
            }
            renderedContent = patch.content;
        }
        return { ok: true, content: renderedContent, reason: 'none' };
    }

	/** Compare exact stored field values in a known Markdown source. */
	taskFieldsMatchSourceContent(
		filePath: string,
		content: string,
		update: GuardedTaskSourceFieldUpdate,
	): boolean {
		const expectedValues = update.expectedFieldValues ?? {};
		for (const expectedKey of Object.keys(expectedValues)) {
			if (!['_tags', '_checkbox', '_description'].includes(expectedKey) && !getManagedTaskFieldType(expectedKey, this.keyMappings)) return false;
		}
		if (update.format === 'yaml') {
			const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u);
			if (!match) return false;
			const parsed: unknown = parseYaml(match[1]);
			if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
			const frontmatter = parsed as Record<string, unknown>;
			if (!this.frontmatterMatchesOperonId(frontmatter, update.operonId)) return false;
			return Object.entries(expectedValues).every(([expectedKey, expectedValue]) => {
				if (expectedKey === '_checkbox') return false;
                if (expectedKey === '_description') return filePath.split('/').pop()?.replace(/\.md$/iu, '') === expectedValue;
				if (expectedKey === '_tags') {
					const raw = frontmatter.tags;
					const tags = Array.isArray(raw) ? raw.map(String) : typeof raw === 'string' ? parseListValue(raw) : [];
					return this.expectedTagsMatch(tags, expectedValue);
				}
				if (getManagedTaskFieldType(expectedKey, this.keyMappings) === 'list') {
					// The index joins native list items with semicolons. Do not replace
					// a list whose original item boundaries cannot survive that projection.
					if (expectedKey !== 'taskGallery' && getManagedYamlAliases(expectedKey, this.keyMappings).some(alias => {
						const raw = frontmatter[alias];
						return Array.isArray(raw) && raw.some(item => typeof item === 'string' && item.includes(';'));
					})) return false;
					const list = readLosslessYamlListField(frontmatter, expectedKey, this.keyMappings);
					return list.ok && list.value === expectedValue;
				}
				const resolution = this.readYamlFieldForConditionalWrite(frontmatter, expectedKey);
				return resolution.kind !== 'ambiguous' && resolution.value === expectedValue;
			});
		}

		const lines = content.split('\n');
		const lineIndex = findTaskLineIndex(
			lines,
			filePath,
			update.operonId,
			update.lineNumber ?? -1,
			this.keyMappings,
		);
		if (lineIndex === -1) return false;
		let matchingTaskCount = 0;
		for (let index = 0; index < lines.length; index++) {
			if (parseTaskLine(lines[index], index, filePath, this.keyMappings)?.operonId === update.operonId) {
				matchingTaskCount += 1;
			}
		}
		if (matchingTaskCount !== 1) return false;
		const parsed = parseTaskLine(lines[lineIndex], lineIndex, filePath, this.keyMappings);
		if (!parsed) return false;
		if (update.expectedCheckbox !== undefined && parsed.checkbox !== update.expectedCheckbox) return false;
		return Object.entries(expectedValues).every(([expectedKey, expectedValue]) => {
			if (expectedKey === '_checkbox') return parsed.checkbox === expectedValue;
            if (expectedKey === '_description') return parsed.description === expectedValue;
			if (expectedKey === '_tags') return this.expectedTagsMatch(parsed.tags, expectedValue);
			const mapping = this.keyMappings.find(candidate => candidate.canonicalKey === expectedKey);
			if (mapping?.isSystem === false && mapping.type === 'text') {
				const property = readParsedInlinePropertyProjection(parsed, { [mapping.visiblePropertyName]: 'text' },
					this.keyMappings, this.hooks.getInlinePropertyDefinitions?.()).properties[0];
				return (property.state === 'valid' || property.state === 'missing') && (property.value ?? '') === expectedValue;
			}
			const field = parsed.fields.find(candidate => candidate.key === expectedKey);
			return (field?.value ?? '') === expectedValue;
		});
	}

    private stringifyFrontmatterScalar(value: unknown): string | null {
        if (typeof value === 'string') return value;
        if (typeof value === 'number' || typeof value === 'boolean') return String(value);
        return null;
    }

	private expectedTagsMatch(tags: string[], expected: string): boolean {
		const normalize = (values: string[]) => [...new Set(values.map(tag => tag.trim().replace(/^#/, '')).filter(Boolean))].sort();
		return JSON.stringify(normalize(tags)) === JSON.stringify(normalize(parseListValue(expected)));
	}

    /**
     * Write field values to a task's source file.
     * Looks up the task in the index, determines format (inline/yaml),
     * and writes directly to the file. Triggers reindex afterward.
     */
    async writeTaskFields(
        operonId: string,
        fieldValues: Record<string, string>,
        options: TaskWriteOptions = {},
    ): Promise<boolean> {
        const startedAt = enginePerfNow();
        // Settings acquisition precedes the task gate; mapping saves use the exclusive gate.
        const preparedMappings = this.keyMappings;
        let preparedDefinitions: InlinePropertyDefinitions | undefined;
        if (options.inlinePropertyDraft) {
            if (!options.inlinePropertyDraft.length || options.filePropertyDraft || options.canCommit?.() === false
                || !this.hooks.prepareInlineProperties) return false;
            const target = this.indexer.getTask(operonId);
            if (!target || target.primary.format !== 'inline' || this.blockDuplicateConflict(operonId)) return false;
            const sourceFile = this.app.vault.getAbstractFileByPath(target.primary.filePath);
            if (!(sourceFile instanceof TFile)) return false;
            try {
                patchInlineProperties(await this.readMarkdown(sourceFile), sourceFile.path, operonId, options.inlinePropertyDraft,
                    preparedMappings, this.hooks.getInlinePropertyDefinitions?.());
            } catch { return false; }
            preparedDefinitions = await this.hooks.prepareInlineProperties(options.inlinePropertyDraft.map(change =>
                resolveInlinePropertyDefinition(change.sourceName, change.type, preparedMappings, this.hooks.getInlinePropertyDefinitions?.())), options.canCommit);
        }
        const writePrimary = async (permit: TaskWriterSharedMutationPermit) => {
            if (preparedDefinitions && this.keyMappings !== preparedMappings) return null;
            const indexed = this.indexer.getTask(operonId);
            const task = options.sourceTask ?? indexed;
            if (options.sourceTask && (!indexed || indexed.operonId !== options.sourceTask.operonId
                || options.mutationPermit?.token !== this.activeExclusiveMutationToken)) return null;
            if (!task) {
                console.warn(`Operon TaskWriter [${operonId}]: task not found in index`);
                return null;
            }
            if (this.blockDuplicateConflict(operonId)) {
                console.warn(`Operon TaskWriter [${operonId}]: duplicate operonId conflict blocks direct write`);
                return null;
            }
            if (!this.taskRelationshipTargetsExist(fieldValues)) {
                console.warn(`Operon TaskWriter [${operonId}]: relationship target no longer exists`);
                return null;
            }

            const location = task.primary;
            const file = this.app.vault.getAbstractFileByPath(location.filePath);
            if (!(file instanceof TFile)) {
                console.warn(`Operon TaskWriter [${operonId}]: file not found: ${location.filePath}`);
                return null;
            }

            const mode = options.mode ?? 'merge';
            const modifiedTimestamp = (fieldValues['datetimeModified'] ?? '').trim();
            const ancestorIds = modifiedTimestamp && options.touchAncestors !== false
                ? this.collectAffectedAncestorIdsForWrite(task, fieldValues, mode)
                : new Set<string>();
            const writeResult = options.inlinePropertyDraft
                ? { wrote: await this.writeInlinePropertyDraft(file, task, fieldValues, options, permit, preparedDefinitions!), yamlFastPath: 'none' as const, fallbackReason: 'none' }
                : options.filePropertyDraft
                ? { wrote: await this.writeFileTaskEditorDraft(file, task, fieldValues, options, permit), yamlFastPath: 'none' as const, fallbackReason: 'none' }
                : options.expectedFieldValues
                ? { wrote: await this.writeExpectedTaskFields(file, task, fieldValues, options, permit), yamlFastPath: 'none' as const, fallbackReason: 'none' }
                : location.format === 'yaml'
                ? await this.writeYamlTask(file, operonId, fieldValues, mode, options, permit)
                : {
                    wrote: await this.writeInlineTask(
                        file,
                        operonId,
                        fieldValues,
                        location.lineNumber,
                        mode,
                        permit,
                    ),
                    yamlFastPath: 'none' as const,
                    fallbackReason: 'none',
                };
            if (!writeResult.wrote) {
                console.warn(`Operon TaskWriter [${operonId}]: task location could not be written: ${location.filePath}`);
                return null;
            }
            const relationshipMutation = ['parentTask', 'blocking', 'blockedBy']
                .some(key => Object.prototype.hasOwnProperty.call(fieldValues, key));
            if (relationshipMutation && (options.reindex ?? 'scheduled') === 'scheduled') {
                this.recordRelationshipTargets(operonId, fieldValues);
                await this.indexer.reindexFilePath(location.filePath, { notify: false });
                this.clearSettledRelationshipTargets(operonId);
            }
            return {
                task,
                location,
                modifiedTimestamp,
                ancestorIds,
                writeResult,
                relationshipMutation,
            };
        };
        if (options.mutationPermit && (options.mutationPermit.token !== this.activeExclusiveMutationToken
            || options.reindex !== 'none' || options.touchAncestors !== false)) return false;
        const admitted = options.mutationPermit ? await writePrimary(options.mutationPermit) : await this.runSharedTaskMutation(writePrimary);
        if (!admitted) return false;
        const { location, modifiedTimestamp, ancestorIds, writeResult, relationshipMutation } = admitted;

        if (ancestorIds.size > 0 && modifiedTimestamp) {
            await this.touchAncestorModifiedTimestamps(ancestorIds, modifiedTimestamp);
        }

        if ((options.reindex ?? 'scheduled') === 'scheduled' && !relationshipMutation) {
            this.indexer.scheduleReindex(location.filePath);
        }
        enginePerfLog(
            'writeTaskFields',
            `${Math.round(enginePerfNow() - startedAt)}ms`,
            `task=${operonId}`,
            `file=${location.filePath}`,
            `fields=${Object.keys(fieldValues).join(',')}`,
            `yamlFastPath=${writeResult.yamlFastPath}`,
            `fallbackReason=${writeResult.fallbackReason}`,
        );
        return true;
    }


    /** Legacy managed strings cannot express native edits. Preserve unchanged typed tokens and reject ambiguous writes. */
    private patchInlineTaskContent(
        content: string, filePath: string, operonId: string, fields: Record<string, string>, lineHint: number,
        mode: 'merge' | 'replace', mappings: KeyMapping[], protectedKeys: ReadonlySet<string> = new Set(),
    ): InlineTaskLinePatchResult {
        const definitions = this.hooks.getInlinePropertyDefinitions?.();
        const values = { ...fields }, protectedFields = new Set(protectedKeys);
        const parsed = findInlinePropertyTask(content, filePath, operonId, mappings)?.parsed;
        if (!parsed) return { ok: false, content, fallbackReason: 'inline-task-not-found' };
        try {
            for (const mapping of mappings.filter(item => item.isSystem === false)) {
                if (resolveInlinePropertyDefinition(mapping.visiblePropertyName, mapping.type, mappings, definitions).encoding !== 'vault-v1') continue;
                protectedFields.add(mapping.canonicalKey);
                if (!Object.prototype.hasOwnProperty.call(values, mapping.canonicalKey)) continue;
                const matches = parsed.fields.filter(field => field.key === mapping.canonicalKey);
                const currentValue = mapping.type === 'text'
                    ? readParsedInlinePropertyProjection(parsed, { [mapping.visiblePropertyName]: 'text' }, mappings, definitions).properties[0].value
                    : matches[0]?.value;
                if (matches.length !== 1 || values[mapping.canonicalKey] !== currentValue)
                    return { ok: false, content, fallbackReason: 'inline-native-value-required' };
                delete values[mapping.canonicalKey];
            }
        } catch { return { ok: false, content, fallbackReason: 'inline-property-conflict' }; }
        return tryPatchInlineTaskLineContent(content, filePath, operonId, values, lineHint, mode, mappings, protectedFields);
    }

    /** Rebuildable native projection; it is never persisted in the task index. */
    async readInlineProperties(operonId: string, types: Readonly<Record<string, KeyMapping['type']>>): Promise<InlinePropertyProjection | null> {
        const task = this.indexer.getTask(operonId);
        if (!task || task.primary.format !== 'inline' || this.blockDuplicateConflict(operonId)) return null;
        const file = this.app.vault.getAbstractFileByPath(task.primary.filePath);
        if (!(file instanceof TFile)) return null;
        const content = await this.readMarkdown(file);
        const match = findInlinePropertyTask(content, file.path, operonId, this.keyMappings);
        if (!match) return null;
        return readInlinePropertyProjection(content.split('\n')[match.index], file.path, types, this.keyMappings, this.hooks.getInlinePropertyDefinitions?.());
    }

    /** Native typed property writes share the same source transaction as managed changes. */
    private async writeInlinePropertyDraft(
        file: TFile, task: IndexedTask, fields: Record<string, string>, options: TaskWriteOptions,
        permit: TaskWriterSharedMutationPermit, definitions: InlinePropertyDefinitions,
    ): Promise<boolean> {
        const changes = options.inlinePropertyDraft;
        if (!changes?.length || task.primary.format !== 'inline') return false;
        const mappings = this.keyMappings;
        return this.enqueueFileMutation(this.getFileWriteQueueKey(file.path), async () => {
            const validatePath = this.hooks.validatePluginWritePath ?? this.hooks.validateWritePath;
            if (validatePath && !await validatePath(file.path, false)) return false;
            let next: string | null = null;
            try {
                await this.processMarkdown(file, content => {
                    const current = this.indexer.getTask(task.operonId);
                    if (options.canCommit?.() === false || this.keyMappings !== mappings || !current
                        || current.primary.filePath !== file.path || current.primary.format !== 'inline'
                        || this.blockDuplicateConflict(task.operonId)) throw EXACT_MARKDOWN_SOURCE_MUTATION_ABORT;
                    if (options.expectedFieldValues && !this.taskFieldsMatchSourceContent(file.path, content,
                        { operonId: task.operonId, format: 'inline', fieldValues: fields, expectedFieldValues: options.expectedFieldValues })) throw EXACT_MARKDOWN_SOURCE_MUTATION_ABORT;
                    let patched: string;
                    try { patched = patchInlineProperties(content, file.path, task.operonId, changes, mappings, definitions); }
                    catch { throw EXACT_MARKDOWN_SOURCE_MUTATION_ABORT; }
                    // Raw mutations own their target fields. A stale managed projection must not overwrite them.
                    const managed = { ...fields };
                    const protectedKeys = new Set<string>();
                    for (const change of changes) {
                        delete managed[change.sourceName];
                        const mapping = mappings.find(item => item.visiblePropertyName === change.sourceName || item.canonicalKey === change.sourceName);
                        if (mapping) {
                            delete managed[mapping.canonicalKey];
                            protectedKeys.add(mapping.canonicalKey);
                        }
                    }
                    const update = this.patchInlineTaskContent(patched, file.path, task.operonId, managed,
                        current.primary.lineNumber, options.mode ?? 'merge', mappings, protectedKeys);
                    if (!update.ok) throw EXACT_MARKDOWN_SOURCE_MUTATION_ABORT;
                    next = update.content;
                    if (next !== content) this.hooks.onBeforeWriteFile?.(file.path);
                    return next;
                });
                return next !== null;
            } catch (error) {
                if (error === EXACT_MARKDOWN_SOURCE_MUTATION_ABORT) return false;
                if (next !== null && await this.readMarkdown(file).catch(() => null) === next) return true;
                throw error;
            }
        }, permit);
    }

    /** Shared pure rendering for ordinary native edits and guarded recurrence transitions. */
    private renderFilePropertyDraft(content: string, operonId: string, fieldValues: Record<string, string>, draft: NonNullable<TaskWriteOptions['filePropertyDraft']>, mode: 'merge' | 'replace' = 'merge',
        createdAt?: number, source = prepareFileTaskPropertyWrite(content, this.keyMappings)): string | null {
        if (!source) return null;
        const { frontmatter: original, order, body } = source;
        if (!fileTaskPropertyIdentityMatches(original, operonId, this.keyMappings)
            || ((!draft.patchManagedFields || draft.changes.length > 0)
                && !canApplyFileTaskPropertyChanges(original, draft.changes, this.keyMappings, this.hooks.getInlinePropertyDefinitions?.()))
            || draft.body && body !== draft.body.expectedContent) return null;
        const frontmatter = { ...original };
        const nextFields = { ...fieldValues };
        if (draft.scheduledEdit) {
            const edit = draft.scheduledEdit;
            const date = inspectEditorDate('yaml', content, [], this.keyMappings, 'dateScheduled', source);
            if (!draft.editorSource || !draft.patchManagedFields || typeof date === 'string'
                || !matchesScheduledEdit(date, edit, nextFields.dateScheduled)
                || draft.changes.some(change => change.mappedKey === 'dateScheduled'
                    || date.entries.some(entry => entry.name === change.propertyName))) return null;
            if (edit.keep) {
                // Leave the selected scalar (including null, quotes and comments) byte-for-byte intact.
                for (const entry of date.entries) if (entry.name !== edit.keep) delete frontmatter[entry.name];
                delete nextFields.dateScheduled;
            }
        }
        if (draft.patchManagedFields && !draft.editorSource) {
            for (const key of ['dateScheduled', 'dateDue'] as const) {
                if (!(key in nextFields)) continue;
                const date = inspectEditorDate('yaml', content, [], this.keyMappings, key, source);
                if (typeof date === 'string' || dateNeedsConsent(date)) return null;
            }
        }
        const createdAliases = getManagedYamlAliases('datetimeCreated', this.keyMappings);
        // Explicit null, blank or structured creation metadata is not a missing field.
        const createdPresent = draft.patchManagedFields
            ? order.some(name => createdAliases.some(alias => alias.toLowerCase() === name.toLowerCase()))
            : createdAliases.some(key => {
                const raw = this.stringifyFrontmatterScalar(frontmatter[key]);
                return raw !== null && raw.trim() !== '';
            });
        if (createdAt !== undefined && !Object.prototype.hasOwnProperty.call(nextFields, 'datetimeCreated') && !createdPresent) {
            const created = resolveYamlTaskCreatedBackfillValue(createdAt ?? 0);
            if (created) nextFields.datetimeCreated = created;
        }
        const nativeMappings = this.keyMappings.filter(mapping => draft.changes.some(change => change.nativeType && [mapping.canonicalKey, mapping.visiblePropertyName].some(alias => alias.toLowerCase() === change.propertyName.toLowerCase())));
        for (const mapping of nativeMappings) delete nextFields[mapping.canonicalKey];
        let plan: YamlFrontmatterFormattingPlan;
        try {
            plan = applyYamlTaskFieldValues(frontmatter, nextFields, draft.patchManagedFields ? 'patch' : mode,
                this.keyMappings.filter(mapping => !nativeMappings.includes(mapping)));
        } catch (error) {
            if (draft.patchManagedFields) return null;
            throw error;
        }
        for (const change of draft.changes) {
            if (change.mappedKey) for (const alias of getManagedYamlAliases(change.mappedKey, this.keyMappings)) {
                if (alias !== change.propertyName) { delete frontmatter[alias]; plan.blankYamlKeys.delete(alias); }
            }
            plan.removedYamlKeys.delete(change.propertyName); plan.blankYamlKeys.delete(change.propertyName);
            if (change.remove) delete frontmatter[change.propertyName];
            else frontmatter[change.propertyName] = change.value;
        }
        if (draft.patchManagedFields || draft.changes.some(change => change.preserveSource || change.mappedKey)) {
            const changes: PropertyEditorChange[] = [];
            for (const name of new Set([...order, ...Object.keys(frontmatter)])) {
                const expected = readRawYamlPropertyExpectation(original, name);
                const next = readRawYamlPropertyExpectation(frontmatter, name);
                if (Object.is(original[name], frontmatter[name]) || expected && next && rawYamlPropertyExpectationsEqual(expected, next)) continue;
                if (!expected || !next) return null;
                const value = draft.patchManagedFields && plan.blankYamlKeys.has(name) ? null : next.value ?? null;
                const insertEmpty = !expected.present && draft.changes.some(change => change.propertyName === name && !change.remove);
                changes.push({ name, expected, value, insertEmpty, remove: !next.present });
            }
            const patched = source.plan(changes);
            if (patched.status !== 'ready') return null;
            return draft.body ? patched.text.slice(0, patched.text.length - body.length) + draft.body.content : patched.text;
        }
        const opening = content.startsWith('---\r\n') ? '---\r\n' : '---\n';
        return normalizeYamlFrontmatterFormatting(`${opening}${[...order.filter(key => Object.prototype.hasOwnProperty.call(frontmatter, key)), ...Object.keys(frontmatter).filter(key => !order.includes(key))].map(key => stringifyYaml({ [key]: frontmatter[key] }).replace(/\r?\n$/, '')).join('\n')}\n---\n${draft.body?.content ?? body}`, plan);
    }

    private matchesCompoundSourceLocation(current: IndexedTask, file: TFile, options: TaskWriteOptions): boolean {
        if (current.primary.filePath === file.path) return true;
        return options.mutationPermit?.token === this.activeExclusiveMutationToken
            && options.sourceTask?.operonId === current.operonId
            && options.sourceTask.primary.filePath === file.path
            && current.primary.filePath === options.sourcePathBeforeRename;
    }

    /** File properties and managed editor/body changes commit in one native file transaction. */
    private async writeFileTaskEditorDraft(file: TFile, task: IndexedTask, fieldValues: Record<string, string>, options: TaskWriteOptions, permit: TaskWriterSharedMutationPermit): Promise<boolean> {
        if (task.primary.format !== 'yaml' || !options.filePropertyDraft) return false;
        const draft = options.filePropertyDraft;
        return this.enqueueFileMutation(this.getFileWriteQueueKey(file.path), async () => {
            const validatePath = this.hooks.validatePluginWritePath ?? this.hooks.validateWritePath;
            if (validatePath && !await validatePath(file.path, false)) return false;
            let nextContent: string | null = null;
            try {
                await this.processMarkdown(file, content => {
                    const currentTask = this.indexer.getTask(task.operonId);
                    // renderFilePropertyDraft verifies raw identity, typed changes and body against this same source.
                    if (options.canCommit?.() === false || !currentTask || currentTask.primary.format !== 'yaml'
                        || !this.matchesCompoundSourceLocation(currentTask, file, options) || this.blockDuplicateConflict(task.operonId))
                        throw EXACT_MARKDOWN_SOURCE_MUTATION_ABORT;
                    if (options.expectedFieldValues) {
                        const indexedFile = options.expectedFieldValues['_checkbox'] === undefined ? undefined : file;
                        const expected = this.prepareIndexedYamlExpectedFields(content, options.expectedFieldValues, task, indexedFile);
                        if (!expected || !this.taskFieldsMatchSourceContent(file.path, content, { operonId: task.operonId, format: 'yaml', fieldValues, expectedFieldValues: expected })) throw EXACT_MARKDOWN_SOURCE_MUTATION_ABORT;
                    }
                    nextContent = this.renderFilePropertyDraft(content, task.operonId, fieldValues, draft, options.mode ?? 'replace', file.stat.ctime);
                    if (nextContent === null) throw EXACT_MARKDOWN_SOURCE_MUTATION_ABORT;
                    if (nextContent !== content) this.hooks.onBeforeWriteFile?.(file.path);
                    return nextContent;
                }, draft.editorSource);
                return nextContent !== null;
            } catch (error) {
                if (error === EXACT_MARKDOWN_SOURCE_MUTATION_ABORT) return false;
                // A transport error after applying the write must not be replayed blindly.
                if (!draft.editorSource && nextContent !== null && await this.readMarkdown(file).catch(() => null) === nextContent) return true;
                throw error;
            }
        }, permit);
    }

    /** Optional UI compare-and-set; comparison and patch share the native source transaction. */
    private async writeExpectedTaskFields(
        file: TFile, task: IndexedTask, fieldValues: Record<string, string>,
        options: TaskWriteOptions, permit: TaskWriterSharedMutationPermit,
    ): Promise<boolean> {
        return this.enqueueFileMutation(this.getFileWriteQueueKey(file.path), async () => {
            if (options.canCommit?.() === false || this.blockDuplicateConflict(task.operonId)) return false;
            let wrote = false;
            await this.processMarkdown(file, content => {
                const current = this.indexer.getTask(task.operonId);
                if (options.canCommit?.() === false || !current || !this.matchesCompoundSourceLocation(current, file, options)
                    || this.blockDuplicateConflict(task.operonId)) return content;
                let expectedFieldValues = options.expectedFieldValues;
                if (task.primary.format === 'yaml' && expectedFieldValues) {
                    const indexedFile = expectedFieldValues['_checkbox'] === undefined ? undefined : file;
                    const prepared = this.prepareIndexedYamlExpectedFields(content, expectedFieldValues, task, indexedFile);
                    if (!prepared) return content;
                    expectedFieldValues = prepared;
                }
                const rendered = this.renderGuardedTaskSourceContent(file.path, content, [{
                    operonId: task.operonId, format: task.primary.format, lineNumber: task.primary.lineNumber,
                    fieldValues, expectedFieldValues,
                }]);
                if (!rendered.ok) return content;
                wrote = true;
                if (rendered.content !== content) this.hooks.onBeforeWriteFile?.(file.path);
                return rendered.content;
            });
            return wrote;
        }, permit);
    }

    private taskRelationshipTargetsExist(fieldValues: Record<string, string>): boolean {
        return this.getRelationshipTargetIds(fieldValues)
            .every(targetId => !!this.indexer.getTask(targetId));
    }

    private getRelationshipTargetIds(fieldValues: Record<string, string>): string[] {
        const targetIds: string[] = [];
        if (Object.prototype.hasOwnProperty.call(fieldValues, 'parentTask')) {
            const parentId = (fieldValues['parentTask'] ?? '').trim();
            if (parentId) targetIds.push(parentId);
        }
        for (const key of ['blocking', 'blockedBy'] as const) {
            if (!Object.prototype.hasOwnProperty.call(fieldValues, key)) continue;
            targetIds.push(...parseDependencyIdList(fieldValues[key] ?? ''));
        }
        return targetIds;
    }

    private recordRelationshipTargets(
        operonId: string,
        fieldValues: Record<string, string>,
        replace = false,
    ): void {
        const targetIds = this.getRelationshipTargetIds(fieldValues);
        if (replace) {
            if (targetIds.length > 0) {
                this.unsettledRelationshipTargets.set(operonId, new Set(targetIds));
            } else {
                this.unsettledRelationshipTargets.delete(operonId);
            }
            return;
        }
        if (targetIds.length === 0) return;
        const pending = this.unsettledRelationshipTargets.get(operonId) ?? new Set<string>();
        for (const targetId of targetIds) pending.add(targetId);
        this.unsettledRelationshipTargets.set(operonId, pending);
    }

    private clearSettledRelationshipTargets(operonId: string): void {
        const pending = this.unsettledRelationshipTargets.get(operonId);
        if (!pending) return;
        const indexed = this.indexer.getTask(operonId);
        if (!indexed) return;
        const current = new Set(this.getRelationshipTargetIds(indexed.fieldValues));
        if ([...pending].every(targetId => current.has(targetId))) {
            this.unsettledRelationshipTargets.delete(operonId);
        }
    }

    hasUnsettledRelationshipReference(targetOperonId: string): boolean {
        for (const [sourceOperonId, targets] of this.unsettledRelationshipTargets) {
            const indexed = this.indexer.getTask(sourceOperonId);
            const current = indexed
                ? new Set(this.getRelationshipTargetIds(indexed.fieldValues))
                : null;
            if (current && targets.size === current.size && [...targets].every(targetId => current.has(targetId))) {
                this.unsettledRelationshipTargets.delete(sourceOperonId);
                continue;
            }
            if (targets.has(targetOperonId)) return true;
        }
        return false;
    }

    private analyzeSourceRelationshipAuthority(content: string, filePath: string) {
        return analyzeTaskSourceRelationshipAuthority({
            content,
            filePath,
            keyMappings: this.keyMappings,
            pathIndexable: this.indexer.isPathIndexable(filePath),
            indexedTargetExists: operonId => (
                !this.indexer.hasDuplicateOperonIdConflict(operonId)
                && !!this.indexer.getTask(operonId)
            ),
        });
    }

    private recordSourceRelationshipTargets(relationships: readonly TaskSourceRelationshipRecord[]): void {
        for (const relationship of relationships) {
            if (relationship.targetIds.length > 0) {
                this.unsettledRelationshipTargets.set(
                    relationship.operonId,
                    new Set(relationship.targetIds),
                );
            } else {
                this.unsettledRelationshipTargets.delete(relationship.operonId);
            }
        }
    }

    /**
     * Change one managed task field only when the fresh source still contains
     * the expected value. The comparison and mutation share the same per-file
     * write queue, making interrupted rename retries safe and idempotent.
     */
    async writeTaskFieldIfCurrent(
        operonId: string,
        canonicalKey: string,
        expectedValue: string,
        nextValue: string,
        options: ConditionalTaskFieldWriteOptions = {},
    ): Promise<ConditionalTaskFieldWriteOutcome> {
        const task = this.indexer.getTask(operonId);
        if (task && this.blockDuplicateConflict(operonId)) {
            throw new Error(`Duplicate operonId conflict blocks conditional write for ${operonId}`);
        }
        if (!getManagedTaskFieldType(canonicalKey, this.keyMappings)) {
            throw new Error(`Conditional write does not support unmanaged field ${canonicalKey}`);
        }
        for (const expectedKey of Object.keys(options.additionalExpectedValues ?? {})) {
            if (!getManagedTaskFieldType(expectedKey, this.keyMappings)) {
                throw new Error(`Conditional write does not support unmanaged expected field ${expectedKey}`);
            }
        }

        const location = task?.primary ?? (options.fallbackLocation
            ? {
                ...options.fallbackLocation,
                lineNumber: -1,
            }
            : null);
        if (!location) return 'missing';
        const file = this.app.vault.getAbstractFileByPath(location.filePath);
        if (!(file instanceof TFile)) {
            if (options.allowMissingAfterReindex) return 'missing';
            throw new Error(`Conditional write source is not indexed or available for ${operonId}`);
        }
        const outcome = location.format === 'yaml'
            ? await this.writeYamlTaskFieldIfCurrent(
                file,
                operonId,
                canonicalKey,
                expectedValue,
                nextValue,
                options.additionalExpectedValues,
            )
            : await this.writeInlineTaskFieldIfCurrent(
                file,
                operonId,
                canonicalKey,
                expectedValue,
                nextValue,
                location.lineNumber,
                options.additionalExpectedValues,
            );
        if (outcome === 'missing' && !options.allowMissingAfterReindex) {
            throw new Error(`Conditional write could not confirm the current source for ${operonId}`);
        }
        if (outcome === 'updated' && (options.reindex ?? 'scheduled') === 'scheduled') {
            this.indexer.scheduleReindex(location.filePath);
        }
        return outcome;
    }

    /** Read fresh task source under the per-file queue without rewriting it. */
    async taskFieldsMatchCurrentSource(
        operonId: string,
        expectedValues: Record<string, string>,
        filePropertyDraft?: { changes: readonly FileTaskPropertyChange[]; bodyContent?: string },
        inlinePropertyDraft?: readonly InlinePropertyChange[],
        nativeExpectation: 'before' | 'after' = 'after',
    ): Promise<boolean> {
        const task = this.indexer.getTask(operonId);
        if (!task || this.blockDuplicateConflict(operonId)) return false;
        for (const expectedKey of Object.keys(expectedValues)) {
            if (expectedKey === '_checkbox') continue;
            if (expectedKey === '_tags' || expectedKey === '_description') continue;
            if (!getManagedTaskFieldType(expectedKey, this.keyMappings)) return false;
        }
        const file = this.app.vault.getAbstractFileByPath(task.primary.filePath);
        if (!(file instanceof TFile)) return false;

        return await this.enqueueFileMutation(this.getFileWriteQueueKey(file.path), async () => {
            const content = await this.readMarkdown(file);
            if (inlinePropertyDraft?.length) {
                if (task.primary.format !== 'inline') return false;
                const match = findInlinePropertyTask(content, file.path, operonId, this.keyMappings);
                if (!match?.parsed) return false;
                const definitions = this.hooks.getInlinePropertyDefinitions?.();
                const types = Object.fromEntries(inlinePropertyDraft.map(change => [change.sourceName, change.type]));
                const spacedDates = new Set(inlinePropertyDraft.filter(change => change.allowSpaceDatetime).map(change => change.sourceName));
                const projection = readParsedInlinePropertyProjection(match.parsed, types, this.keyMappings, definitions,
                    (name, type) => createInlinePropertyReadPlan(name, type, this.keyMappings, definitions, nativeExpectation === 'before' && spacedDates.has(name)));
                if (!inlinePropertyDraft.every(change => {
                    const actual = projection.properties.find(property => property.sourceName.toLowerCase() === change.sourceName.toLowerCase());
                    if (!actual || !['valid', 'missing'].includes(actual.state)) return false;
                    if (nativeExpectation === 'before') return change.expected.present ? actual.state === 'valid' && actual.rawValue === change.expected.rawValue : actual.state === 'missing';
                    if (change.mutation.kind === 'remove') return actual.state === 'missing';
                    try { return actual.state === 'valid' && encodeVaultPropertyValue(actual.value ?? null, change.type) === encodeVaultPropertyValue(change.mutation.value, change.type); } catch { return false; }
                })) return false;
            }
            if (filePropertyDraft) {
                const document = readFileTaskPropertyDocument(content);
                if (task.primary.format !== 'yaml' || !document || !fileTaskPropertyIdentityMatches(document.frontmatter, operonId, this.keyMappings)
                    || (filePropertyDraft.bodyContent !== undefined && document.body !== filePropertyDraft.bodyContent)
                    || !filePropertyDraft.changes.every(change => {
                        const actual = readRawYamlPropertyExpectation(document.frontmatter, change.propertyName);
                        return actual !== null && rawYamlPropertyExpectationsEqual(actual, nativeExpectation === 'before' ? change.expected : change.remove ? { present: false, value: undefined } : { present: true, value: change.value });
                    })) return false;
            }

            if (task.primary.format === 'yaml') {
                const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u);
                if (!match) return false;
                const parsed: unknown = parseYaml(match[1]);
                if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
                const frontmatter = parsed as Record<string, unknown>;
                if (!this.frontmatterMatchesOperonId(frontmatter, operonId)) return false;
                return Object.entries(expectedValues).every(([expectedKey, expectedValue]) => {
                    if (expectedKey === '_description') return file.basename === expectedValue;
                    if (expectedKey === '_tags') {
                        const raw = frontmatter.tags;
                        const tags = Array.isArray(raw) ? raw.map(String) : typeof raw === 'string' ? parseListValue(raw) : [];
                        return this.expectedTagsMatch(tags, expectedValue);
                    }
                    if (expectedKey === '_checkbox') {
                        // YAML checkbox state is derived by the indexer from these fields.
                        // Only trust that indexed state while its entire source basis is unchanged.
                        return task.checkbox === expectedValue && ['status', 'dateCompleted', 'dateCancelled'].every(key => {
                            const current = this.readYamlFieldForConditionalWrite(frontmatter, key);
                            return current.kind !== 'ambiguous' && current.value === (task.fieldValues[key] ?? '');
                        });
                    }
                    if (getManagedTaskFieldType(expectedKey, this.keyMappings) === 'list') {
                        const list = readLosslessYamlListField(frontmatter, expectedKey, this.keyMappings);
                        return list.ok && list.value === expectedValue;
                    }
                    const resolution = this.readYamlFieldForConditionalWrite(frontmatter, expectedKey);
                    if (resolution.kind === 'ambiguous') return false;
                    if (expectedKey === 'taskColor') return normalizeTaskColorValue(resolution.value) === normalizeTaskColorValue(expectedValue);
                    if (expectedKey === 'taskIcon') return normalizeTaskIconValue(resolution.value) === normalizeTaskIconValue(expectedValue);
                    return resolution.value === expectedValue;
                });
            }

            const lines = content.split('\n');
            const lineIndex = findTaskLineIndex(
                lines,
                file.path,
                operonId,
                task.primary.lineNumber,
                this.keyMappings,
            );
            if (lineIndex === -1) return false;
            let matchingTaskCount = 0;
            for (let index = 0; index < lines.length; index++) {
                if (parseTaskLine(lines[index], index, file.path, this.keyMappings)?.operonId === operonId) {
                    matchingTaskCount += 1;
                }
            }
            if (matchingTaskCount !== 1) return false;
            const parsed = parseTaskLine(lines[lineIndex], lineIndex, file.path, this.keyMappings);
            if (!parsed) return false;
            return Object.entries(expectedValues).every(([expectedKey, expectedValue]) => {
                if (expectedKey === '_checkbox') return parsed.checkbox === expectedValue;
                if (expectedKey === '_description') return parsed.description === expectedValue;
                if (expectedKey === '_tags') return this.expectedTagsMatch(parsed.tags, expectedValue);
                const currentValues = new Set(parsed.fields
                    .filter(field => field.key === expectedKey)
                    .map(field => field.value));
                return currentValues.size <= 1 && (Array.from(currentValues)[0] ?? '') === expectedValue;
            });
        });
    }

    /** Atomically mutate one unmanaged YAML property when its raw value still matches the rendered cell. */
    async writeYamlFilePropertyIfCurrent(
        operonId: string,
        propertyName: string,
        expected: RawYamlPropertyExpectation,
        mutation: RawYamlPropertyMutation,
        options: { reindex?: 'scheduled' | 'none'; modifiedTimestamp?: string } = {},
    ): Promise<RawYamlPropertyWriteResult> {
        const task = this.indexer.getTask(operonId);
        if (!task) return { outcome: 'missing', filePath: null, current: { present: false, value: undefined } };
        if (this.blockDuplicateConflict(operonId)) {
            return { outcome: 'unsupported', filePath: task.primary.filePath, current: expected };
        }
        if (task.primary.format !== 'yaml' || !isWritableRawYamlPropertyName(propertyName, this.keyMappings)) {
            return { outcome: 'unsupported', filePath: task.primary.filePath, current: expected };
        }
        const file = this.app.vault.getAbstractFileByPath(task.primary.filePath);
        if (!(file instanceof TFile)) {
            return { outcome: 'missing', filePath: task.primary.filePath, current: { present: false, value: undefined } };
        }

        const modifiedTimestamp = options.modifiedTimestamp?.trim() ?? '';
        const result = await this.enqueueFileMutation(this.getFileWriteQueueKey(file.path), async () => {
            let output: RawYamlPropertyWriteResult = {
                outcome: 'missing',
                filePath: file.path,
                current: { present: false, value: undefined },
			};
            await this.processMarkdown(file, content => {
                const live = this.indexer.getTask(operonId);
                if (live?.primary.format !== 'yaml' || live.primary.filePath !== file.path || this.blockDuplicateConflict(operonId)) return content;
                const doc = prepareFileTaskPropertyWrite(content, this.keyMappings);
                if (!doc || !fileTaskPropertyIdentityMatches(doc.frontmatter, operonId, this.keyMappings)) return content;
                const current = readRawYamlPropertyExpectation(doc.frontmatter, propertyName);
                if (!current) {
                    output = { outcome: 'unsupported', filePath: file.path, current: expected };
                    return content;
                }
                output = { outcome: 'conflict', filePath: file.path, current };
                const next = mutation.kind === 'delete'
                    ? { present: false, value: undefined }
                    : { present: true, value: mutation.value };
                if (rawYamlPropertyExpectationsEqual(current, next)) {
                    output.outcome = 'already-updated';
                    return content;
                }
                if (!rawYamlPropertyExpectationsEqual(current, expected)) return content;
                const patched = this.renderFilePropertyDraft(content, operonId, modifiedTimestamp ? { datetimeModified: modifiedTimestamp } : {}, {
                    patchManagedFields: true, changes: [{ propertyName, expected, value: next.value ?? null, remove: !next.present }],
                }, 'merge', undefined, doc);
                if (patched === null) {
                    output.outcome = 'unsupported';
                    return content;
                }
                this.hooks.onBeforeWriteFile?.(file.path);
                output = { outcome: 'updated', filePath: file.path, current: next };
                return patched;
            });
            return output;
        });

        if (result.outcome === 'updated') {
            if (modifiedTimestamp) {
                try {
                    await this.touchTaskAncestorsModified(task, task, modifiedTimestamp);
                } catch (error: unknown) {
                    console.error(`Operon TaskWriter [${operonId}]: raw property saved but ancestor timestamp update failed`, error);
                }
            }
            if ((options.reindex ?? 'scheduled') === 'scheduled') this.indexer.scheduleReindex(file.path);
        }
        return result;
    }

    async writeInlineTaskAndAggregateYamlParent(
        childOperonId: string,
        childPayload: Record<string, string>,
        parentOperonId: string,
        parentPayload: Record<string, string>,
        options: { mode?: 'merge' | 'replace' } = {},
    ): Promise<SameFileInlineYamlAggregateWriteResult> {
        const startedAt = enginePerfNow();
        const childTask = this.indexer.getTask(childOperonId);
        const parentTask = this.indexer.getTask(parentOperonId);
        if (!childTask || !parentTask) {
            return { wrote: false, fallbackReason: 'task-missing' };
        }
        if (this.blockDuplicateConflict(childOperonId) || this.blockDuplicateConflict(parentOperonId)) {
            return { wrote: false, fallbackReason: 'duplicate-operon-id-conflict' };
        }
        if (childTask.primary.format !== 'inline' || parentTask.primary.format !== 'yaml') {
            return { wrote: false, fallbackReason: 'format-mismatch' };
        }
        if (childTask.primary.filePath !== parentTask.primary.filePath) {
            return { wrote: false, fallbackReason: 'file-mismatch' };
        }
        if (childTask.primary.lineNumber === undefined) {
            return { wrote: false, fallbackReason: 'line-missing' };
        }

        const file = this.app.vault.getAbstractFileByPath(childTask.primary.filePath);
        if (!(file instanceof TFile)) {
            return { wrote: false, fallbackReason: 'file-missing' };
        }

        const mode = options.mode ?? 'merge';
        const result = await this.enqueueFileMutation(this.getFileWriteQueueKey(file.path), async () => {
            const content = await this.readMarkdown(file);
            const inlinePatch = this.patchInlineTaskContent(
                content,
                file.path,
                childOperonId,
                childPayload,
                childTask.primary.lineNumber ?? -1,
                mode,
                this.keyMappings,
            );
            if (!inlinePatch.ok) {
                return { wrote: false, fallbackReason: inlinePatch.fallbackReason };
            }

            const yamlPatch = tryPatchAggregateYamlFrontmatter(
                inlinePatch.content,
                parentOperonId,
                parentPayload,
                this.keyMappings,
            );
            if (!yamlPatch.ok) {
                return { wrote: false, fallbackReason: `parent-${yamlPatch.fallbackReason}` };
            }

            if (yamlPatch.content !== content) {
				this.hooks.onBeforeWriteFile?.(file.path);
                let applied = false;
                await this.processMarkdown(file, current => {
                    if (current !== content) return current;
                    applied = true;
                    return yamlPatch.content;
                });
                if (!applied) return { wrote: false, fallbackReason: 'source-changed' };
            }
            return { wrote: true, fallbackReason: 'none' };
        });

        enginePerfLog(
            'writeTaskFieldsBatch',
            `${Math.round(enginePerfNow() - startedAt)}ms`,
            'sameFile=inline-yaml-aggregate',
            `file=${childTask.primary.filePath}`,
            `child=${childOperonId}`,
            `parent=${parentOperonId}`,
            `fields=child:${Object.keys(childPayload).join(',')}|parent:${Object.keys(parentPayload).join(',')}`,
            `fallbackReason=${result.fallbackReason}`,
        );
        return result;
    }

    /**
     * Write aggregate-maintained fields for several tasks that live in the same
     * file using one read + one modify. Inline lines are patched first while
     * their indexed line hints are still valid; the YAML frontmatter patch runs
     * last because it may add frontmatter lines and shift every line below it.
     * Entries that cannot be patched are reported back so the caller can fall
     * back to individual writes (which carry the full YAML fallback path).
     */
    async writeAggregateFieldsSameFile(
        filePath: string,
        entries: AggregateSameFileWriteEntry[],
    ): Promise<AggregateSameFileWriteResult> {
        const startedAt = enginePerfNow();
        const failedOperonIds: string[] = [];
        const inlineEntries: Array<AggregateSameFileWriteEntry & { lineHint: number }> = [];
        const yamlEntries: AggregateSameFileWriteEntry[] = [];
        for (const entry of entries) {
            const task = this.indexer.getTask(entry.operonId);
            if (!task || task.primary.filePath !== filePath || this.blockDuplicateConflict(entry.operonId)) {
                failedOperonIds.push(entry.operonId);
                continue;
            }
            if (task.primary.format === 'yaml') {
                yamlEntries.push(entry);
            } else {
                inlineEntries.push({ ...entry, lineHint: task.primary.lineNumber ?? -1 });
            }
        }

        const file = this.app.vault.getAbstractFileByPath(filePath);
        const wroteOperonIds: string[] = [];
        let lineNumbersShifted = false;
        if (!(file instanceof TFile)) {
            return {
                wroteOperonIds,
                failedOperonIds: entries.map(entry => entry.operonId),
                lineNumbersShifted,
            };
        }

        if (inlineEntries.length > 0 || yamlEntries.length > 0) {
            await this.enqueueFileMutation(this.getFileWriteQueueKey(filePath), async () => {
                const original = await this.readMarkdown(file);
                let content = original;
                for (const entry of inlineEntries) {
                    const patch = this.patchInlineTaskContent(
                        content,
                        filePath,
                        entry.operonId,
                        entry.fieldValues,
                        entry.lineHint,
                        'merge',
                        this.keyMappings,
                    );
                    if (!patch.ok) {
                        failedOperonIds.push(entry.operonId);
                        continue;
                    }
                    content = patch.content;
                    wroteOperonIds.push(entry.operonId);
                }
                for (const { operonId, fieldValues } of yamlEntries) {
                    // Keep the aggregate fast path for ordinary values. Ambiguous source lines
                    // require the typed patcher, without another file read or a second write.
                    const patch = tryPatchAggregateYamlFrontmatter(content, operonId, fieldValues, this.keyMappings);
                    const next = patch.ok ? patch.content
                        : patch.fallbackReason === 'unsupported-scalar'
                            ? this.renderFilePropertyDraft(content, operonId, fieldValues, { changes: [], patchManagedFields: true }) : null;
                    if (next === null) failedOperonIds.push(operonId);
                    else if (patch.ok || next !== content) {
                        content = next;
                        wroteOperonIds.push(operonId);
                    }
                }
                if (wroteOperonIds.length > 0 && content !== original) {
                    lineNumbersShifted = content.split('\n').length !== original.split('\n').length;
					this.hooks.onBeforeWriteFile?.(file.path);
                    let applied = false;
                    await this.processMarkdown(file, current => {
                        if (current !== original) return current;
                        applied = true;
                        return content;
                    });
                    if (!applied) {
                        failedOperonIds.push(...wroteOperonIds);
                        wroteOperonIds.length = 0;
                        lineNumbersShifted = false;
                    }
                }
            });
        }

        enginePerfLog(
            'writeTaskFieldsBatch',
            `${Math.round(enginePerfNow() - startedAt)}ms`,
            'sameFile=aggregate-multi',
            `file=${filePath}`,
            `tasks=${entries.length}`,
            `wrote=${wroteOperonIds.length}`,
            `failed=${failedOperonIds.length}`,
            `lineNumbersShifted=${String(lineNumbersShifted)}`,
        );
        return { wroteOperonIds, failedOperonIds, lineNumbersShifted };
    }

    /**
     * Touch the modified timestamp of every ancestor affected by a task mutation.
     * Walks parentTask upward only; descendants and siblings are never touched.
     */
    async touchTaskAncestorsModified(
        beforeTask: IndexedTask | null | undefined,
        afterTask: IndexedTask | null | undefined,
        timestamp: string,
    ): Promise<void> {
        const normalizedTimestamp = timestamp.trim();
        if (!normalizedTimestamp) return;

        const ancestorIds = new Set<string>();
        const blockedIds = new Set<string>();
        if (beforeTask?.operonId) blockedIds.add(beforeTask.operonId);
        if (afterTask?.operonId) blockedIds.add(afterTask.operonId);

        this.collectAncestorIdsFromParentId(beforeTask?.fieldValues['parentTask'] ?? '', ancestorIds, blockedIds);
        this.collectAncestorIdsFromParentId(afterTask?.fieldValues['parentTask'] ?? '', ancestorIds, blockedIds);

        await this.touchAncestorModifiedTimestamps(ancestorIds, normalizedTimestamp);
    }

    private collectAffectedAncestorIdsForWrite(
        task: IndexedTask,
        fieldValues: Record<string, string>,
        mode: 'merge' | 'replace',
    ): Set<string> {
        const ancestorIds = new Set<string>();
        const blockedIds = new Set<string>([task.operonId]);
        const beforeParentId = task.fieldValues['parentTask'] ?? '';
        const afterParentId = this.resolveWrittenParentTaskId(task, fieldValues, mode);

        this.collectAncestorIdsFromParentId(beforeParentId, ancestorIds, blockedIds);
        this.collectAncestorIdsFromParentId(afterParentId, ancestorIds, blockedIds);

        return ancestorIds;
    }

    private resolveWrittenParentTaskId(
        task: IndexedTask,
        fieldValues: Record<string, string>,
        mode: 'merge' | 'replace',
    ): string {
        if (Object.prototype.hasOwnProperty.call(fieldValues, 'parentTask')) {
            return fieldValues['parentTask'] ?? '';
        }
        if (mode === 'replace') {
            return '';
        }
        return task.fieldValues['parentTask'] ?? '';
    }

    private collectAncestorIdsFromParentId(
        parentId: string | null | undefined,
        output: Set<string>,
        blockedIds: Set<string>,
    ): void {
        let currentId = (parentId ?? '').trim();
        const visited = new Set<string>();
        let depth = 0;

        while (currentId && depth < 100) {
            if (blockedIds.has(currentId)) return;
            if (visited.has(currentId)) return;

            visited.add(currentId);
            output.add(currentId);

            const currentTask = this.indexer.getTask(currentId);
            currentId = (currentTask?.fieldValues['parentTask'] ?? '').trim();
            depth++;
        }
    }

    private async touchAncestorModifiedTimestamps(
        ancestorIds: Set<string>,
        timestamp: string,
    ): Promise<void> {
        const touchedFilePaths = new Set<string>();
        const ancestorsByFile = new Map<string, string[]>();
        const missingAncestorIds: string[] = [];
        for (const ancestorId of ancestorIds) {
            const ancestorTask = this.indexer.getTask(ancestorId);
            if (!ancestorTask) {
                missingAncestorIds.push(ancestorId);
                continue;
            }
            touchedFilePaths.add(ancestorTask.primary.filePath);
            const group = ancestorsByFile.get(ancestorTask.primary.filePath) ?? [];
            group.push(ancestorId);
            ancestorsByFile.set(ancestorTask.primary.filePath, group);
        }
        for (const ancestorId of missingAncestorIds) {
            await this.writeTaskFields(ancestorId, { datetimeModified: timestamp }, {
                reindex: 'none',
                touchAncestors: false,
            });
        }
        for (const [filePath, fileAncestorIds] of ancestorsByFile) {
            const batch = fileAncestorIds.length > 1 ? await this.writeAggregateFieldsSameFile(
                filePath,
                fileAncestorIds.map(operonId => ({ operonId, fieldValues: { datetimeModified: timestamp } })),
            ) : null;
            // Retry only failed patches. Protected or unchanged timestamps require no second write.
            for (const id of batch?.wroteOperonIds ?? []) {
                const ancestor = this.indexer.getTask(id);
                if (ancestor) ancestor.fieldValues.datetimeModified = timestamp;
            }
            for (const operonId of batch?.failedOperonIds ?? fileAncestorIds) {
                const ancestor = this.indexer.getTask(operonId);
                if (ancestor && await this.writeTaskFields(operonId, { datetimeModified: timestamp }, {
                    filePropertyDraft: ancestor.primary.format === 'yaml' ? { changes: [], patchManagedFields: true } : undefined,
                    reindex: 'none',
                    touchAncestors: false,
                })) ancestor.fieldValues.datetimeModified = timestamp;
            }
        }
        if (touchedFilePaths.size > 0) {
            await this.indexer.reindexFilesBatch(Array.from(touchedFilePaths), { notify: false });
        }
    }

    /**
     * Write field values to a YAML frontmatter task.
     * Uses a single processFrontMatter call for atomicity — field writes,
     * date clearing, and tag updates all happen in one pass.
     */
    private async writeYamlTask(
        file: TFile,
        operonId: string,
        fieldValues: Record<string, string>,
        mode: 'merge' | 'replace',
        options: TaskWriteOptions,
        permit?: TaskWriterSharedMutationPermit,
    ): Promise<TaskWriteResult> {
        return await this.enqueueFileMutation(this.getFileWriteQueueKey(file.path), async () => {
            let yamlFastPath: YamlFastPathState = 'none';
            let fallbackReason = 'none';
            if (options.yamlAggregateFastPath && mode === 'merge') {
				const content = await this.readMarkdown(file);
                const patchResult = tryPatchAggregateYamlFrontmatter(content, operonId, fieldValues, this.keyMappings);
                if (patchResult.ok) {
                    if (patchResult.content !== content) {
						this.hooks.onBeforeWriteFile?.(file.path);
						await this.modifyMarkdown(file, content, patchResult.content);
                    }
                    return {
                        wrote: true,
                        yamlFastPath: 'aggregate',
                        fallbackReason: 'none',
                    };
                }
                yamlFastPath = 'fallback';
                fallbackReason = patchResult.fallbackReason;
            }
            let formattingPlan: YamlFrontmatterFormattingPlan = {
                blankYamlKeys: new Set<string>(),
                removedYamlKeys: new Set<string>(),
            };
            const nextFieldValues: Record<string, string> = { ...fieldValues };
            let wroteTask = false;
			this.hooks.onBeforeWriteFile?.(file.path);
			await this.processMarkdownFrontmatter(file, (fm: Record<string, unknown>) => {
                if (!this.frontmatterMatchesOperonId(fm, operonId)) {
                    return;
                }
                wroteTask = true;
                if (!Object.prototype.hasOwnProperty.call(nextFieldValues, 'datetimeCreated')) {
                    const createdAliases = getManagedYamlAliases('datetimeCreated', this.keyMappings);
                    const hasExistingCreated = createdAliases.some((yamlKey) => {
                        const rawValue = fm[yamlKey];
                        const rawText = this.stringifyFrontmatterScalar(rawValue);
                        return rawText !== null && rawText.trim() !== '';
                    });
                    if (!hasExistingCreated) {
                        const createdFallback = resolveYamlTaskCreatedBackfillValue(file.stat.ctime);
                        if (createdFallback) {
                            nextFieldValues['datetimeCreated'] = createdFallback;
                        }
                    }
                }
                formattingPlan = applyYamlTaskFieldValues(fm, nextFieldValues, mode, this.keyMappings);
            });

            if (!wroteTask) {
                return { wrote: false, yamlFastPath, fallbackReason };
            }
            if (formattingPlan.blankYamlKeys.size > 0 || formattingPlan.removedYamlKeys.size > 0) {
                const content = await this.readMarkdown(file);
                const normalized = normalizeYamlFrontmatterFormatting(content, formattingPlan);
                if (normalized !== content) {
					this.hooks.onBeforeWriteFile?.(file.path);
                    await this.modifyMarkdown(file, content, normalized);
                }
            }
            return { wrote: true, yamlFastPath, fallbackReason };
        }, permit);
    }

    /**
     * Write field values to an inline task line.
     */
    private async writeInlineTask(
        file: TFile,
        operonId: string,
        fieldValues: Record<string, string>,
        lineHint: number,
        mode: 'merge' | 'replace',
        permit?: TaskWriterSharedMutationPermit,
    ): Promise<boolean> {
        return await this.enqueueFileMutation(this.getFileWriteQueueKey(file.path), async () => {
            let next: string | null = null;
            try {
                await this.processMarkdown(file, content => {
                    const patch = this.patchInlineTaskContent(content, file.path, operonId, fieldValues, lineHint, mode, this.keyMappings);
                    if (!patch.ok) return content;
                    next = patch.content;
                    if (next !== content) this.hooks.onBeforeWriteFile?.(file.path);
                    return next;
                });
            } catch (error) {
                if (next !== null && await this.readMarkdown(file).catch(() => null) === next) return true;
                throw error;
            }
            return next !== null;
        }, permit);
    }

    private async writeYamlTaskFieldIfCurrent(
        file: TFile,
        operonId: string,
        canonicalKey: string,
        expectedValue: string,
        nextValue: string,
        additionalExpectedValues: Record<string, string> = {},
    ): Promise<ConditionalTaskFieldWriteOutcome> {
        return this.enqueueFileMutation(this.getFileWriteQueueKey(file.path), async () => {
            let outcome: ConditionalTaskFieldWriteOutcome = 'missing';
            let didUpdate = false;
            let formattingPlan: YamlFrontmatterFormattingPlan = {
                blankYamlKeys: new Set<string>(),
                removedYamlKeys: new Set<string>(),
			};
			this.hooks.onBeforeWriteFile?.(file.path);
			await this.processMarkdownFrontmatter(file, (frontmatter: Record<string, unknown>) => {
                if (!this.frontmatterMatchesOperonId(frontmatter, operonId)) return;
                for (const [expectedKey, expectedFieldValue] of Object.entries(additionalExpectedValues)) {
                    const expectedResolution = this.readYamlFieldForConditionalWrite(frontmatter, expectedKey);
                    if (expectedResolution.kind === 'ambiguous' || expectedResolution.value !== expectedFieldValue) {
                        outcome = 'conflict';
                        return;
                    }
                }
                const currentResolution = this.readYamlFieldForConditionalWrite(frontmatter, canonicalKey);
                if (currentResolution.kind === 'ambiguous') {
                    outcome = 'conflict';
                    return;
                }
                const currentValue = currentResolution.value;
                if (currentValue === nextValue) {
                    outcome = 'already-updated';
                    return;
                }
                if (currentValue !== expectedValue) {
                    outcome = 'conflict';
                    return;
                }
                formattingPlan = applyYamlTaskFieldValues(
                    frontmatter,
                    { [canonicalKey]: nextValue },
                    'merge',
                    this.keyMappings,
                );
                outcome = 'updated';
                didUpdate = true;
            });

            if (
                didUpdate
                && (formattingPlan.blankYamlKeys.size > 0 || formattingPlan.removedYamlKeys.size > 0)
            ) {
                const content = await this.readMarkdown(file);
                const normalized = normalizeYamlFrontmatterFormatting(content, formattingPlan);
				if (normalized !== content) {
					this.hooks.onBeforeWriteFile?.(file.path);
					await this.modifyMarkdown(file, content, normalized);
				}
            }
            return outcome;
        });
    }

    private async writeInlineTaskFieldIfCurrent(
        file: TFile,
        operonId: string,
        canonicalKey: string,
        expectedValue: string,
        nextValue: string,
        lineHint: number,
        additionalExpectedValues: Record<string, string> = {},
    ): Promise<ConditionalTaskFieldWriteOutcome> {
        return this.enqueueFileMutation(this.getFileWriteQueueKey(file.path), async () => {
            let outcome: ConditionalTaskFieldWriteOutcome = 'missing';
			this.hooks.onBeforeWriteFile?.(file.path);
			await this.processMarkdown(file, content => {
                const lines = content.split('\n');
                const taskLineIndex = findTaskLineIndex(
                    lines,
                    file.path,
                    operonId,
                    lineHint,
                    this.keyMappings,
                );
                if (taskLineIndex === -1) return content;
				let matchingTaskCount = 0;
				for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
					if (parseTaskLine(lines[lineIndex], lineIndex, file.path, this.keyMappings)?.operonId === operonId) {
						matchingTaskCount += 1;
					}
				}
				if (matchingTaskCount > 1) {
					outcome = 'conflict';
					return content;
				}
                const parsed = parseTaskLine(
                    lines[taskLineIndex],
                    taskLineIndex,
                    file.path,
                    this.keyMappings,
                );
                if (!parsed) throw new Error(`Unable to parse inline task ${operonId} during conditional write`);

                const readCurrentValue = (fieldKey: string): string | null => {
                    const currentValues = new Set<string>();
                    for (const field of parsed.fields) {
                        if (field.key === fieldKey) currentValues.add(field.value);
                    }
                    if (currentValues.size > 1) return null;
                    return Array.from(currentValues)[0] ?? '';
                };
                for (const [expectedKey, expectedFieldValue] of Object.entries(additionalExpectedValues)) {
                    const currentExpectedValue = readCurrentValue(expectedKey);
                    if (currentExpectedValue === null || currentExpectedValue !== expectedFieldValue) {
                        outcome = 'conflict';
                        return content;
                    }
                }
                const currentValue = readCurrentValue(canonicalKey);
                if (currentValue === null) {
                    outcome = 'conflict';
                    return content;
                }
                if (currentValue === nextValue) {
                    outcome = 'already-updated';
                    return content;
                }
                if (currentValue !== expectedValue) {
                    outcome = 'conflict';
                    return content;
                }

                const patch = this.patchInlineTaskContent(
                    content,
                    file.path,
                    operonId,
                    { [canonicalKey]: nextValue },
                    taskLineIndex,
                    'merge',
                    this.keyMappings,
                );
                if (!patch.ok) {
                    throw new Error(`Unable to patch inline task ${operonId}: ${patch.fallbackReason}`);
                }
                outcome = 'updated';
                return patch.content;
            });
            return outcome;
        });
    }

    private getFileWriteQueueKey(filePath: string): string {
        return `task-file:${filePath}`;
    }

    private parseYamlFrontmatter(content: string): Record<string, unknown> | null {
        const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u);
        if (!match) return null;
        try {
            const parsed: unknown = parseYaml(match[1]);
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
                ? parsed as Record<string, unknown>
                : null;
        } catch {
            return null;
        }
    }

    private frontmatterHasExactSingleOperonId(frontmatter: Record<string, unknown>, operonId: string): boolean {
        const identityEntries = getManagedYamlAliases('operonId', this.keyMappings)
            .filter(yamlKey => Object.prototype.hasOwnProperty.call(frontmatter, yamlKey))
            .map(yamlKey => this.stringifyFrontmatterScalar(frontmatter[yamlKey]))
            .filter((value): value is string => value !== null);
        return identityEntries.length === 1 && identityEntries[0].trim() === operonId;
    }

	private collectPlainFileTaskPropertyOptions(
        frontmatter: Record<string, unknown>,
    ): PlainFileTaskPropertyOption[] {
        const candidateKeys = new Set<string>([
            ...CANONICAL_KEYS.map(key => key.name),
            ...this.keyMappings.map(mapping => mapping.canonicalKey),
        ]);
        const options: PlainFileTaskPropertyOption[] = [];
        for (const canonicalKey of candidateKeys) {
            if (!isManagedTaskFieldCanonicalKey(canonicalKey, this.keyMappings)) continue;
            const presentAliases = getManagedYamlAliases(canonicalKey, this.keyMappings)
                .filter(yamlKey => Object.prototype.hasOwnProperty.call(frontmatter, yamlKey));
            if (presentAliases.length === 0) continue;
            const mapping = this.keyMappings.find(candidate => candidate.canonicalKey === canonicalKey);
            const canonical = CANONICAL_KEY_MAP.get(canonicalKey);
            options.push({
                canonicalKey,
                propertyName: presentAliases[0] ?? getVisiblePropertyName(canonicalKey, this.keyMappings),
                description: mapping?.description?.trim() || canonical?.description || canonicalKey,
                internal: mapping?.isInternal === true || isInternalCanonicalKey(canonicalKey),
            });
        }
		return options.sort((left, right) => {
            if (left.canonicalKey === 'operonId') return -1;
            if (right.canonicalKey === 'operonId') return 1;
            return left.propertyName.localeCompare(right.propertyName);
		});
	}

    private blockDuplicateConflict(operonId: string): boolean {
        const indexer = this.indexer as OperonIndexer & {
            hasDuplicateOperonIdConflict?: (id: string) => boolean;
        };
        if (typeof indexer.hasDuplicateOperonIdConflict !== 'function') {
            return false;
        }
        if (!indexer.hasDuplicateOperonIdConflict(operonId)) {
            return false;
        }
        this.hooks.onDuplicateConflict?.(operonId);
        return true;
    }

    private frontmatterMatchesOperonId(frontmatter: Record<string, unknown>, operonId: string): boolean {
        const aliases = getManagedYamlAliases('operonId', this.keyMappings);
        for (const yamlKey of aliases) {
            const value = frontmatter[yamlKey];
            const rawText = this.stringifyFrontmatterScalar(value);
            if (rawText === null) continue;
            if (rawText.trim() === operonId) return true;
        }
        return false;
    }

    private readYamlFieldForConditionalWrite(
        frontmatter: Record<string, unknown>,
        canonicalKey: string,
    ): { kind: 'value'; value: string } | { kind: 'ambiguous' } {
        const aliases = getManagedYamlAliases(canonicalKey, this.keyMappings);
        if (canonicalKey === 'taskImage' && aliases.filter(key => Object.prototype.hasOwnProperty.call(frontmatter, key)).length > 1) return { kind: 'ambiguous' };
        const values = new Set<string>();
        for (const yamlKey of aliases) {
            if (!Object.prototype.hasOwnProperty.call(frontmatter, yamlKey)) continue;
            const rawValue = frontmatter[yamlKey];
            if (rawValue === null || rawValue === undefined) {
                values.add('');
                continue;
            }
            const scalar = this.stringifyFrontmatterScalar(rawValue);
            if (scalar === null) return { kind: 'ambiguous' };
            values.add(scalar);
        }
        if (values.size > 1) return { kind: 'ambiguous' };
        return { kind: 'value', value: Array.from(values)[0] ?? '' };
    }

    private buildReverseKeyMap(): Map<string, string> {
        const reverse = new Map<string, string>();
        for (const mapping of this.keyMappings) {
            if (!mapping.visiblePropertyName) continue;
            reverse.set(mapping.visiblePropertyName, mapping.canonicalKey);
        }
        return reverse;
    }
}
