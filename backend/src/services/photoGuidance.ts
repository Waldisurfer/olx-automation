import type { ItemCondition, PhotoQuality, PhotoQualityIssue, Shot } from '../types/Item.types.js';

export type ItemKind =
  | 'bike'
  | 'clothes'
  | 'shoes'
  | 'electronics'
  | 'furniture'
  | 'book'
  | 'toy'
  | 'jewelry'
  | 'appliance'
  | 'generic';

export const QUALITY_ISSUE_LABELS: Record<PhotoQualityIssue, string> = {
  blurry: 'rozmazane',
  too_dark: 'za ciemne',
  item_cut_off: 'przedmiot ucięty',
  cluttered_background: 'zagracone tło',
};

const KIND_KEYWORDS: Array<{ kind: ItemKind; words: string[] }> = [
  { kind: 'bike', words: ['rower', 'bike', 'bicycle', 'hulajnoga', 'scooter'] },
  { kind: 'clothes', words: ['ubranie', 'kurtka', 'sukienka', 'spodnie', 'koszula', 'bluza', 'płaszcz', 'clothes', 'jacket', 'dress', 'shirt', 'odzież', 'odziez'] },
  { kind: 'shoes', words: ['buty', 'sneakers', 'shoes', 'obuwie', 'trampki', 'kozaki'] },
  { kind: 'electronics', words: ['telefon', 'laptop', 'komputer', 'tablet', 'słuchawki', 'sluchawki', 'aparat', 'konsola', 'monitor', 'phone', 'camera', 'elektronika'] },
  { kind: 'furniture', words: ['szafa', 'stół', 'stol', 'krzesło', 'krzeslo', 'sofa', 'łóżko', 'lozko', 'komoda', 'meble', 'furniture', 'biurko'] },
  { kind: 'book', words: ['książka', 'ksiazka', 'book', 'podręcznik', 'podrecznik'] },
  { kind: 'toy', words: ['zabawka', 'klocki', 'lego', 'toy', 'lalka'] },
  { kind: 'jewelry', words: ['biżuteria', 'bizuteria', 'pierścionek', 'pierscionek', 'naszyjnik', 'zegarek', 'jewelry', 'watch'] },
  { kind: 'appliance', words: ['pralka', 'lodówka', 'lodowka', 'odkurzacz', 'mikrofalówka', 'mikrofalowka', 'czajnik', 'agd'] },
];

const SHOT_LISTS: Record<ItemKind, { recommendedPhotoCount: number; shots: Shot[] }> = {
  bike: {
    recommendedPhotoCount: 8,
    shots: [
      { id: 'left_side', label: 'Lewa strona roweru' },
      { id: 'right_side', label: 'Prawa strona roweru' },
      { id: 'drivetrain', label: 'Napęd i przerzutki' },
      { id: 'damage', label: 'Ewentualne uszkodzenia' },
      { id: 'serial', label: 'Numer seryjny lub tabliczka' },
    ],
  },
  clothes: {
    recommendedPhotoCount: 6,
    shots: [
      { id: 'front', label: 'Przód ubrania' },
      { id: 'back', label: 'Tył ubrania' },
      { id: 'label', label: 'Metka lub rozmiar' },
      { id: 'flaws', label: 'Wady, plamy lub przetarcia' },
    ],
  },
  shoes: {
    recommendedPhotoCount: 6,
    shots: [
      { id: 'pair', label: 'Para z boku' },
      { id: 'soles', label: 'Podeszwy' },
      { id: 'inside', label: 'Wnętrze i rozmiar' },
      { id: 'flaws', label: 'Przetarcia lub uszkodzenia' },
    ],
  },
  electronics: {
    recommendedPhotoCount: 7,
    shots: [
      { id: 'front', label: 'Przód urządzenia' },
      { id: 'back', label: 'Tył urządzenia' },
      { id: 'ports', label: 'Porty i złącza' },
      { id: 'serial', label: 'Numer seryjny lub tabliczka' },
      { id: 'damage', label: 'Rysy, pęknięcia lub wady' },
      { id: 'accessories', label: 'Akcesoria w zestawie' },
    ],
  },
  furniture: {
    recommendedPhotoCount: 6,
    shots: [
      { id: 'front', label: 'Przód mebla' },
      { id: 'side', label: 'Bok mebla' },
      { id: 'back', label: 'Tył mebla' },
      { id: 'damage', label: 'Uszkodzenia lub ślady użytkowania' },
      { id: 'label', label: 'Etykieta lub wymiary' },
    ],
  },
  book: {
    recommendedPhotoCount: 4,
    shots: [
      { id: 'cover', label: 'Okładka' },
      { id: 'spine', label: 'Grzbiet' },
      { id: 'inside', label: 'Strony wewnętrzne' },
      { id: 'flaws', label: 'Zagięcia, podkreślenia lub wady' },
    ],
  },
  toy: {
    recommendedPhotoCount: 5,
    shots: [
      { id: 'front', label: 'Przód zabawki' },
      { id: 'back', label: 'Tył lub spód' },
      { id: 'complete', label: 'Kompletność zestawu' },
      { id: 'damage', label: 'Uszkodzenia' },
    ],
  },
  jewelry: {
    recommendedPhotoCount: 5,
    shots: [
      { id: 'front', label: 'Przód z bliska' },
      { id: 'back', label: 'Tył lub zapięcie' },
      { id: 'scale', label: 'Zdjęcie z odniesieniem skali' },
      { id: 'marks', label: 'Cechy probiercze lub oznaczenia' },
      { id: 'flaws', label: 'Zarysowania lub wady' },
    ],
  },
  appliance: {
    recommendedPhotoCount: 6,
    shots: [
      { id: 'front', label: 'Przód urządzenia' },
      { id: 'back', label: 'Tył i przyłącza' },
      { id: 'inside', label: 'Wnętrze' },
      { id: 'label', label: 'Tabliczka znamionowa' },
      { id: 'damage', label: 'Uszkodzenia' },
    ],
  },
  generic: {
    recommendedPhotoCount: 6,
    shots: [
      { id: 'front', label: 'Przód przedmiotu' },
      { id: 'back', label: 'Tył przedmiotu' },
      { id: 'side', label: 'Bok przedmiotu' },
      { id: 'details', label: 'Detale i oznaczenia' },
      { id: 'damage', label: 'Ewentualne wady' },
      { id: 'label', label: 'Etykieta, metka lub numer seryjny' },
    ],
  },
};

const CONDITIONS: ItemCondition[] = ['nowy', 'używany_dobry', 'używany_dostateczny', 'używany_zły'];
const QUALITY_ISSUES: PhotoQualityIssue[] = ['blurry', 'too_dark', 'item_cut_off', 'cluttered_background'];

export function detectItemKind(itemType: string, name = ''): ItemKind {
  const haystack = `${itemType} ${name}`.toLowerCase();
  for (const entry of KIND_KEYWORDS) {
    if (entry.words.some((word) => haystack.includes(word))) return entry.kind;
  }
  return 'generic';
}

export function shotListForItem(itemType: string, name = ''): { recommendedPhotoCount: number; shots: Shot[] } {
  return SHOT_LISTS[detectItemKind(itemType, name)];
}

export function missingShots(shotList: Shot[], coveredShotIds: string[]): Shot[] {
  const covered = new Set(coveredShotIds);
  return shotList.filter((shot) => !covered.has(shot.id));
}

export function parseCondition(value: string | null | undefined): ItemCondition | null {
  if (!value) return null;
  return CONDITIONS.includes(value as ItemCondition) ? (value as ItemCondition) : null;
}

export function parseQualityIssues(values: unknown): PhotoQualityIssue[] {
  if (!Array.isArray(values)) return [];
  return values.filter((v): v is PhotoQualityIssue => QUALITY_ISSUES.includes(v as PhotoQualityIssue));
}

export function qualityNoteFromIssues(issues: PhotoQualityIssue[], fallback = ''): string {
  if (fallback.trim()) return fallback.trim();
  if (issues.length === 0) return '';
  return `Uwagi: ${issues.map((issue) => QUALITY_ISSUE_LABELS[issue]).join(', ')}.`;
}

export function normalizePhotoQuality(
  photoId: string,
  issues: unknown,
  note?: string
): PhotoQuality | null {
  const parsed = parseQualityIssues(issues);
  const text = qualityNoteFromIssues(parsed, note ?? '');
  if (parsed.length === 0 && !text) return null;
  return { issues: parsed, note: text || `Uwagi do zdjęcia ${photoId}.` };
}

export function mergeCoveredShots(existing: string[], extra: string[]): string[] {
  return [...new Set([...existing, ...extra].filter(Boolean))];
}
