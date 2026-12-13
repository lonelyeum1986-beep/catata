import type {
  CategoryItem,
  NoteItem,
  PaperSurface,
  TaskItem,
  UserSetting,
} from '../types/notebook';
import { normalizeNoteHtml } from './security';

/**
 * Backup files are user-supplied input: everything imported is validated and
 * rebuilt field by field instead of being trusted as-is. The cover PIN (plain
 * or hashed) never leaves the device, so it is excluded from exports and
 * ignored on import.
 */

export const PIN_SETTING_KEYS = ['ownerPin', 'ownerPinHash'] as const;

const ALLOWED_SETTING_KEYS = new Set([
  'dailyFocus',
  'quickNote',
  'weeklyGoal',
  'weeklyNote',
  'handwriting',
  'darkMode',
  'ownerName',
  'ownerBio',
  'ownerTagline',
  'language',
  'noteFontSize',
  'bookSkin',
  'seededV1',
]);

const MAX_NOTES = 5_000;
const MAX_TASKS = 10_000;
const MAX_CATEGORIES = 500;
const MAX_SETTINGS = 100;
const MAX_IMAGES_PER_NOTE = 20;
const MAX_IMAGE_CHARS = 4_000_000;

export interface BackupPayload {
  app: string;
  exportedAt: string;
  notes: NoteItem[];
  tasks: TaskItem[];
  categories: CategoryItem[];
  settings: UserSetting[];
}

export function settingsForExport(settings: UserSetting[]): UserSetting[] {
  return settings.filter(
    (s) =>
      ALLOWED_SETTING_KEYS.has(s.key) &&
      !(PIN_SETTING_KEYS as readonly string[]).includes(s.key)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, maxLength: number): string | undefined {
  return typeof value === 'string' ? value.slice(0, maxLength) : undefined;
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function asTimestamp(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : Date.now();
}

/** Keep a valid unique id, otherwise drop it so Dexie assigns a fresh one. */
function claimId(value: unknown, seen: Set<number>): number | undefined {
  if (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value > 0 &&
    !seen.has(value)
  ) {
    seen.add(value);
    return value;
  }
  return undefined;
}

const SURFACES: PaperSurface[] = ['ruled', 'dotted', 'grid', 'blank', 'kraft'];
const IMAGE_DATA_URL =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

function parseNotes(value: unknown): NoteItem[] {
  if (!Array.isArray(value) || value.length > MAX_NOTES) {
    throw new Error('Invalid backup: notes');
  }
  const seen = new Set<number>();
  return value.map((raw) => {
    if (!isRecord(raw)) throw new Error('Invalid backup: note entry');
    const title = asString(raw.title, 500);
    const body = asString(raw.body, 500_000);
    if (title === undefined || body === undefined) {
      throw new Error('Invalid backup: note fields');
    }
    const tags = Array.isArray(raw.tags)
      ? raw.tags
          .filter((t): t is string => typeof t === 'string')
          .slice(0, 20)
          .map((t) => t.slice(0, 50))
      : [];
    const images = Array.isArray(raw.images)
      ? raw.images
          .filter(
            (img): img is string =>
              typeof img === 'string' &&
              img.length <= MAX_IMAGE_CHARS &&
              IMAGE_DATA_URL.test(img)
          )
          .slice(0, MAX_IMAGES_PER_NOTE)
      : [];
    const surface = SURFACES.includes(raw.surface as PaperSurface)
      ? (raw.surface as PaperSurface)
      : 'ruled';
    return {
      id: claimId(raw.id, seen),
      title,
      body: normalizeNoteHtml(body),
      category: asString(raw.category, 100) ?? 'Personal',
      tags,
      surface,
      pinned: asBoolean(raw.pinned),
      favorite: asBoolean(raw.favorite),
      archived: asBoolean(raw.archived),
      images,
      createdAt:
        typeof raw.createdAt === 'number' ? asTimestamp(raw.createdAt) : undefined,
      updatedAt: asTimestamp(raw.updatedAt),
    };
  });
}

function parseTasks(value: unknown): TaskItem[] {
  if (!Array.isArray(value) || value.length > MAX_TASKS) {
    throw new Error('Invalid backup: tasks');
  }
  const seen = new Set<number>();
  return value.map((raw) => {
    if (!isRecord(raw)) throw new Error('Invalid backup: task entry');
    const text = asString(raw.text, 1_000);
    const dayKey = asString(raw.dayKey, 20);
    if (
      text === undefined ||
      dayKey === undefined ||
      !(dayKey === 'today' || /^\d{4}-\d{2}-\d{2}$/.test(dayKey))
    ) {
      throw new Error('Invalid backup: task fields');
    }
    const priority =
      raw.priority === 'low' || raw.priority === 'high'
        ? raw.priority
        : 'medium';
    return {
      id: claimId(raw.id, seen),
      text,
      done: asBoolean(raw.done),
      dayKey,
      time: asString(raw.time, 20),
      priority,
      notes: asString(raw.notes, 5_000),
      createdAt:
        typeof raw.createdAt === 'number' ? asTimestamp(raw.createdAt) : undefined,
    };
  });
}

function parseCategories(value: unknown): CategoryItem[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_CATEGORIES) {
    throw new Error('Invalid backup: categories');
  }
  const seenIds = new Set<number>();
  const seenNames = new Set<string>();
  const categories: CategoryItem[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) throw new Error('Invalid backup: category entry');
    const name = asString(raw.name, 100)?.trim();
    if (!name || seenNames.has(name)) continue;
    seenNames.add(name);
    const color =
      typeof raw.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.color)
        ? raw.color
        : '#B87561';
    categories.push({
      id: claimId(raw.id, seenIds),
      name,
      color,
      icon: asString(raw.icon, 50),
      description: asString(raw.description, 500),
    });
  }
  return categories;
}

function parseSettings(value: unknown): UserSetting[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_SETTINGS) {
    throw new Error('Invalid backup: settings');
  }
  const settings: UserSetting[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const key = asString(raw.key, 50);
    const settingValue = asString(raw.value, 5_000);
    if (
      key === undefined ||
      settingValue === undefined ||
      !ALLOWED_SETTING_KEYS.has(key)
    ) {
      continue;
    }
    settings.push({ key, value: settingValue });
  }
  return settings;
}

/** Parse and validate a backup file's text. Throws on anything malformed. */
export function parseBackup(text: string): BackupPayload {
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed)) throw new Error('Invalid backup: root');
  return {
    app: asString(parsed.app, 100) ?? 'Catata Pocket Notebook',
    exportedAt: asString(parsed.exportedAt, 50) ?? '',
    notes: parseNotes(parsed.notes),
    tasks: parseTasks(parsed.tasks),
    categories: parseCategories(parsed.categories),
    settings: parseSettings(parsed.settings),
  };
}
