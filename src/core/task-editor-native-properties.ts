import type { KeyMapping } from '../types/settings';
import { resolveInlinePropertyDefinition, type InlinePropertyDefinitions, type InlinePropertyType } from './inline-property-definitions';
import { decodeVaultPropertyValue, encodeVaultPropertyValue, getVaultPropertyDateError, normalizeSpaceDatetime, type VaultPropertyValue } from './vault-property-codec';
import { hasUnsafePropertyNumber, isEmptyFilePropertyValue, isSupportedRawYamlPropertyValue, isWritableRawYamlPropertyName } from './raw-yaml-property';

export function nativeEditorPropertyType(raw: string): InlinePropertyType | undefined {
 if (['multitext', 'aliases', 'tags', 'list'].includes(raw)) return 'list';
 return ['text', 'number', 'checkbox', 'date', 'datetime'].includes(raw) ? raw as InlinePropertyType : undefined;
}

export function nativeEditorPropertyTypes(types: Readonly<Record<string, string>>, mappings: readonly KeyMapping[], definitions?: InlinePropertyDefinitions): Record<string, InlinePropertyType> {
 const result: Record<string, InlinePropertyType> = {};
 const names = new Map<string, string[]>();
 for (const name of Object.keys(types)) names.set(name.toLowerCase(), [...(names.get(name.toLowerCase()) ?? []), name]);
 for (const [name, raw] of Object.entries(types)) {
  if (names.get(name.toLowerCase())!.length !== 1) continue;
  const type = nativeEditorPropertyType(raw);
  if (!type) continue;
  const mapped = mappings.filter(mapping => [mapping.canonicalKey, mapping.visiblePropertyName].some(alias => alias.toLowerCase() === name.toLowerCase()));
  if (mapped.length > 1 || mapped[0]?.isSystem !== false && !isWritableRawYamlPropertyName(name, mappings)) continue;
  if (mapped.length === 1 && Object.entries(types).some(([alias, declared]) => [mapped[0].canonicalKey, mapped[0].visiblePropertyName].some(key => key.toLowerCase() === alias.toLowerCase()) && (nativeEditorPropertyType(declared) !== type || names.get(alias.toLowerCase())!.length !== 1))) continue;
  try {
   const definition = resolveInlinePropertyDefinition(name, type, mappings, definitions);
   if (mapped.length && definition.encoding !== 'vault-v1') continue;
   result[name] = definition.type;
  } catch { /* Conflicting declarations remain read-only in the source projection. */ }
 }
 return result;
}

/** Presentation only: this reason never grants a write permission. */
export type NativePropertyReadOnlyReason = 'automatic' | 'type-conflict' | 'unsupported' | 'unavailable';

export function nativePropertyValueReadOnlyReason(value: unknown, type?: InlinePropertyType,
 baseReason?: NativePropertyReadOnlyReason): NativePropertyReadOnlyReason | undefined {
 if (value !== undefined && (!isSupportedRawYamlPropertyValue(value)
  || typeof value === 'number' && !Number.isFinite(value)
  || Array.isArray(value) && value.some(item => typeof item !== 'string' && typeof item !== 'number' || typeof item === 'number' && !Number.isFinite(item)))) return 'unsupported';
 if (baseReason) return baseReason;
 if (type && !isEmptyFilePropertyValue(value)) {
  try { encodeVaultPropertyValue(value as VaultPropertyValue, type); }
  catch { return 'type-conflict'; }
 }
 return undefined;
}

export function nativePropertyReadOnlyReason(
 name: string, value: unknown, declarations: Readonly<Record<string, string>>,
 mappings: readonly KeyMapping[], nativeTypes: Readonly<Record<string, InlinePropertyType>>,
): NativePropertyReadOnlyReason | undefined {
 if (nativePropertyValueReadOnlyReason(value) === 'unsupported') return 'unsupported';
 const aliases = new Set([name.toLowerCase()]);
 const mapped = mappings.filter(mapping => [mapping.canonicalKey, mapping.visiblePropertyName].some(alias => aliases.has(alias.toLowerCase())));
 for (const mapping of mapped) for (const alias of [mapping.canonicalKey, mapping.visiblePropertyName]) aliases.add(alias.toLowerCase());
 const assigned = Object.entries(declarations).filter(([alias]) => aliases.has(alias.toLowerCase()));
 if (mapped.length > 1 || assigned.some(([alias], index) => assigned.some(([other], otherIndex) => otherIndex !== index && other.toLowerCase() === alias.toLowerCase()))) return 'type-conflict';
 if (!assigned.length) return 'automatic';
 if (assigned.some(([, type]) => !nativeEditorPropertyType(type))) return 'unsupported';
 const typeName = Object.keys(nativeTypes).find(alias => aliases.has(alias.toLowerCase()));
 if (!typeName) return 'type-conflict';
 return nativePropertyValueReadOnlyReason(value, nativeTypes[typeName]);
}

export function inferEditorPropertyType(value: unknown, inline = false): InlinePropertyType | undefined {
 if (nativePropertyValueReadOnlyReason(value) || hasUnsafePropertyNumber(value)) return undefined;
 if (Array.isArray(value)) return 'list';
 if (isEmptyFilePropertyValue(value)) return undefined;
 if (typeof value === 'boolean') return 'checkbox';
 if (typeof value === 'number') return 'number';
 if (typeof value !== 'string') return undefined;
 if (!getVaultPropertyDateError(value, false)) return 'date';
 if (!getVaultPropertyDateError(normalizeSpaceDatetime(value), true)) return 'datetime';
 if (inline) {
  if (value === 'true' || value === 'false') return 'checkbox';
  if (!/^[+-]?0\d/u.test(value)) {
   try { decodeVaultPropertyValue(value, 'number'); return 'number'; }
   catch { /* Unmarked text is still a valid inline value. */ }
  }
 }
 return 'text';
}

/** Editor-only interpretation. The shared index and Table keep their declared-type policy. */
export function resolveEditorNativeProperty(
 name: string, value: unknown, declarations: Readonly<Record<string, string>>,
 mappings: readonly KeyMapping[], nativeTypes: Readonly<Record<string, InlinePropertyType>>,
 definitions: InlinePropertyDefinitions | undefined, samples: Readonly<Record<string, string>>, inline = false,
): { type: InlinePropertyType; reason?: NativePropertyReadOnlyReason } {
 const identity = name.toLowerCase();
 const mapping = mappings.find(item => [item.canonicalKey, item.visiblePropertyName].some(alias => alias.toLowerCase() === identity));
 const aliases = new Set([identity, ...(mapping ? [mapping.canonicalKey.toLowerCase(), mapping.visiblePropertyName.toLowerCase()] : [])]);
 const declared = Object.entries(nativeTypes).find(([alias]) => aliases.has(alias.toLowerCase()))?.[1];
 const declaredValue = declared === 'datetime' && typeof value === 'string' ? normalizeSpaceDatetime(value) : value;
 const reason = nativePropertyReadOnlyReason(name, inline ? undefined : declaredValue, declarations, mappings, nativeTypes);
 const sample = Object.entries(samples).find(([alias]) => aliases.has(alias.toLowerCase()))?.[1];
 const defined = definitions?.entries.find(entry => aliases.has(entry.sourceName.toLowerCase()))?.type;
 const ownType = inferEditorPropertyType(value, inline);
 // Raw inline text is also the storage format for typed lists. Prefer list evidence over the raw token.
 const observed = inline && sample === 'list' ? 'list' : ownType;
 const type = declared ?? mapping?.type ?? defined ?? observed ?? nativeEditorPropertyType(sample ?? '') ?? 'text';
 if (hasUnsafePropertyNumber(value)) return { type, reason: 'unsupported' };
 if (reason !== 'automatic') return { type, reason };
 if (!mapping && !isWritableRawYamlPropertyName(name, mappings, 'case-insensitive')) return { type, reason: 'unavailable' };
 if (!mapping && !defined && (inline || !observed) && (sample === 'type-conflict' || sample === 'unsupported')) return { type, reason: sample };
 try { resolveInlinePropertyDefinition(name, type, mappings, definitions); }
 catch { return { type, reason: 'type-conflict' }; }
 const editorValue = type === 'datetime' && typeof value === 'string' ? normalizeSpaceDatetime(value) : value;
 return { type, reason: inline ? undefined : nativePropertyValueReadOnlyReason(editorValue, type) };
}
