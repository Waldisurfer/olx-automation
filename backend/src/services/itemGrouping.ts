import type {
  ClaudeGroupInput,
  ClaudePhotoNote,
  GroupingResult,
  NormalizedGroup,
  PhotoQuality,
} from '../types/Item.types.js';
import { normalizePhotoQuality, parseCondition } from './photoGuidance.js';

export const CLAUDE_MISSING_KEY_ERROR =
  'Brak klucza API Claude — zdjęcia zostały niepogrupowane. Przypisz je ręcznie do folderów.';

export const CLAUDE_FAILED_ERROR =
  'Claude nie pogrupował zdjęć — zostały niepogrupowane. Przypisz je ręcznie do folderów.';

export function fallbackUngrouped(photoIds: string[], error: string): GroupingResult {
  return {
    groups: [],
    ungroupedPhotoIds: uniqueIds(photoIds),
    photoQuality: {},
    usedClaude: false,
    error,
  };
}

export function uniqueIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function qualityFromNote(note: ClaudePhotoNote): PhotoQuality | null {
  return normalizePhotoQuality(note.photoId, note.qualityIssues, note.qualityNote);
}

export function collectPhotoQuality(groups: ClaudeGroupInput[], extraNotes: ClaudePhotoNote[] = []): Record<string, PhotoQuality> {
  const quality: Record<string, PhotoQuality> = {};
  const notes = [
    ...extraNotes,
    ...groups.flatMap((group) => group.photos ?? []),
  ];
  for (const note of notes) {
    if (!note?.photoId) continue;
    const parsed = qualityFromNote(note);
    if (parsed) quality[note.photoId] = parsed;
  }
  return quality;
}

export function normalizeClaudeGroups(photoIds: string[], rawGroups: ClaudeGroupInput[]): GroupingResult {
  const allowed = new Set(photoIds);
  const claimed = new Set<string>();
  const groups: NormalizedGroup[] = [];
  const photoQuality = collectPhotoQuality(rawGroups);

  for (const raw of rawGroups) {
    const ids = uniqueIds(raw.photoIds ?? []).filter((id) => allowed.has(id) && !claimed.has(id));
    if (ids.length === 0) continue;
    ids.forEach((id) => claimed.add(id));

    const name = (raw.name ?? '').trim() || 'Przedmiot';
    const itemType = (raw.itemType ?? '').trim() || name;
    const coveredShots = uniqueIds([
      ...(raw.coveredShots ?? []),
      ...(raw.photos ?? []).flatMap((photo) => photo.coveredShots ?? []),
    ]);

    groups.push({
      name,
      itemType,
      condition: parseCondition(raw.condition ?? null),
      photoIds: ids,
      coveredShots,
      photoQuality: Object.fromEntries(
        ids.filter((id) => photoQuality[id]).map((id) => [id, photoQuality[id]])
      ),
    });
  }

  return {
    groups,
    ungroupedPhotoIds: photoIds.filter((id) => !claimed.has(id)),
    photoQuality,
    usedClaude: true,
    error: null,
  };
}

export function mergeChunkGroups(chunks: NormalizedGroup[][]): NormalizedGroup[] {
  const merged: NormalizedGroup[] = [];

  for (const chunk of chunks) {
    for (const group of chunk) {
      const key = normalizeName(group.name) || normalizeName(group.itemType);
      const existing = key
        ? merged.find((item) => (normalizeName(item.name) || normalizeName(item.itemType)) === key)
        : undefined;

      if (!existing) {
        merged.push({
          ...group,
          photoIds: [...group.photoIds],
          coveredShots: [...group.coveredShots],
          photoQuality: { ...group.photoQuality },
        });
        continue;
      }

      existing.photoIds = uniqueIds([...existing.photoIds, ...group.photoIds]);
      existing.coveredShots = uniqueIds([...existing.coveredShots, ...group.coveredShots]);
      existing.photoQuality = { ...existing.photoQuality, ...group.photoQuality };
      if (!existing.condition && group.condition) existing.condition = group.condition;
      if (!existing.itemType && group.itemType) existing.itemType = group.itemType;
    }
  }

  return merged;
}

export function groupingStatus(groupCount: number, ungroupedCount: number): 'grouped' | 'ungrouped' | 'partial' {
  if (groupCount === 0) return 'ungrouped';
  if (ungroupedCount > 0) return 'partial';
  return 'grouped';
}

export function assignPhoto(
  photoId: string,
  fromPhotoIds: string[],
  toPhotoIds: string[]
): { fromPhotoIds: string[]; toPhotoIds: string[] } {
  return {
    fromPhotoIds: fromPhotoIds.filter((id) => id !== photoId),
    toPhotoIds: uniqueIds([...toPhotoIds, photoId]),
  };
}
