import { z } from 'zod';

export const SCHEMA_VERSION = 1;

export const CardStockColorSchema = z.enum([
  'cream',
  'rose',
  'sage',
  'sky',
  'lavender',
  'amber',
]);
export type CardStockColor = z.infer<typeof CardStockColorSchema>;

export const CardKindSchema = z.enum(['craft', 'quote', 'idea', 'reflection']);
export type CardKind = z.infer<typeof CardKindSchema>;

export const CardStatusSchema = z.enum(['inbox', 'kept', 'trash']);
export type CardStatus = z.infer<typeof CardStatusSchema>;

export const BookFormatSchema = z.enum(['pdf', 'epub', 'clippings', 'manual']);
export type BookFormat = z.infer<typeof BookFormatSchema>;

export const SourceLocatorSchema = z.object({
  type: z.enum(['pdf', 'epub', 'manual']),
  page: z.number().int().positive().optional(),
  chapter: z.string().optional(),
  chapterIndex: z.number().int().nonnegative().optional(),
  paragraphIndex: z.number().int().nonnegative().optional(),
  quadPoints: z.array(z.number()).optional(),
  contextBefore: z.string().optional(),
  contextAfter: z.string().optional(),
  highlightColor: z.string().optional(),
});
export type SourceLocator = z.infer<typeof SourceLocatorSchema>;

export const ThemeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  stockColor: CardStockColorSchema.default('cream'),
  description: z.string().max(240).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Theme = z.infer<typeof ThemeSchema>;

export const BookSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(300),
  author: z.string().min(1).max(200),
  format: BookFormatSchema,
  totalPages: z.number().int().positive().optional(),
  hasLocalFile: z.boolean().default(false),
  coverColor: CardStockColorSchema.default('amber'),
  addedAt: z.string(),
  updatedAt: z.string(),
  lastImportedAt: z.string().optional(),
});
export type Book = z.infer<typeof BookSchema>;

export const CardSchema = z.object({
  id: z.string().min(1),
  bookId: z.string().min(1),
  bookTitle: z.string().min(1),
  author: z.string().min(1),
  text: z.string().min(1),
  kind: CardKindSchema.default('quote'),
  themes: z.array(z.string()).default([]),
  reflection: z.string().default(''),
  favorite: z.boolean().default(false),
  status: CardStatusSchema.default('inbox'),
  stockColor: CardStockColorSchema.default('cream'),
  locator: SourceLocatorSchema,
  fingerprint: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  incubatedAt: z.string().optional(),
  deletedAt: z.string().optional(),
});
export type Card = z.infer<typeof CardSchema>;

export const QuietStatsSchema = z.object({
  id: z.literal('stats'),
  totalSorted: z.number().int().nonnegative().default(0),
  currentStreak: z.number().int().nonnegative().default(0),
  lastActiveDate: z.string().optional(),
});
export type QuietStats = z.infer<typeof QuietStatsSchema>;

export const VaultExportSchema = z.object({
  schemaVersion: z.number().int().positive(),
  exportedAt: z.string(),
  books: z.array(BookSchema),
  themes: z.array(ThemeSchema),
  cards: z.array(CardSchema),
  stats: QuietStatsSchema.optional(),
});
export type VaultExport = z.infer<typeof VaultExportSchema>;

export type SoundPack = 'cozy' | 'wood' | 'silent';
export type CardViewMode = 'cards' | 'ledger';

export interface GitHubSyncConfig {
  enabled: boolean;
  owner: string;
  repo: string;
  branch: string;
  folder: string;
  token: string;
  lastSyncedAt?: string;
}

export interface AppSettings {
  themeMode: 'light' | 'dark';
  soundPack: SoundPack;
  birdsEnabled: boolean;
  birdsVolume: number;
  sfxVolume: number;
  showRuledLines: boolean;
  cardViewMode: CardViewMode;
  incubationDays: number;
  githubSync: GitHubSyncConfig;
}

export const DEFAULT_SETTINGS: AppSettings = {
  themeMode: 'light',
  soundPack: 'cozy',
  birdsEnabled: false,
  birdsVolume: 0.5,
  sfxVolume: 0.7,
  showRuledLines: true,
  cardViewMode: 'cards',
  incubationDays: 7,
  githubSync: {
    enabled: false,
    owner: '',
    repo: 'not-so-commonplace-vault',
    branch: 'main',
    folder: 'vault',
    token: '',
  },
};

export const CARD_KIND_META: Record<
  CardKind,
  { label: string; shortLabel: string; hint: string; shortcut: string; defaultStock: CardStockColor }
> = {
  craft: {
    label: 'Craft & Prose',
    shortLabel: 'Prose',
    hint: 'Loved for the writing',
    shortcut: '1',
    defaultStock: 'rose',
  },
  quote: {
    label: 'Self-Contained Quote',
    shortLabel: 'Quote',
    hint: 'Timeless & standalone',
    shortcut: '2',
    defaultStock: 'cream',
  },
  idea: {
    label: 'Idea & Anecdote',
    shortLabel: 'Idea',
    hint: 'Story or mental model',
    shortcut: '3',
    defaultStock: 'sky',
  },
  reflection: {
    label: 'Personal Reflection',
    shortLabel: 'Note',
    hint: 'Your own thought',
    shortcut: '4',
    defaultStock: 'amber',
  },
};

export const STOCK_COLOR_META: Record<
  CardStockColor,
  { label: string; swatch: string; darkSwatch: string; domainHint: string }
> = {
  cream: {
    label: 'Cotton Cream',
    swatch: '#e8dcc4',
    darkSwatch: '#4e453a',
    domainHint: 'General & timeless quotes',
  },
  rose: {
    label: 'Dusty Rose',
    swatch: '#dfb4aa',
    darkSwatch: '#7b4f4a',
    domainHint: 'Prose, art & human emotion',
  },
  sage: {
    label: 'Sage Leaf',
    swatch: '#b8ccb1',
    darkSwatch: '#4c664a',
    domainHint: 'Nature, peace & stillness',
  },
  sky: {
    label: 'Slate Sky',
    swatch: '#b1c7d8',
    darkSwatch: '#485d70',
    domainHint: 'Strategy, science & ideas',
  },
  lavender: {
    label: 'Soft Iris',
    swatch: '#c9bdd6',
    darkSwatch: '#5c506b',
    domainHint: 'Society, psychology & philosophy',
  },
  amber: {
    label: 'Warm Ochre',
    swatch: '#e6cb91',
    darkSwatch: '#7d6535',
    domainHint: 'Personal notes & courage',
  },
};
