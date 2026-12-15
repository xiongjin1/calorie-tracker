import type {
  AISettings,
  FavoriteFoodItem,
  FoodLogEntry,
  SupplementItem,
  SupplementLogMap,
  ThemeMode,
  UserProfile,
  VitaminMap,
  WaterMap,
  WeightEntry,
  WorkoutEntry,
} from '../types';
import { DEFAULT_PROFILE } from './nutrition';

const KEYS = {
  PROFILE: 'caltrack_profile_v1',
  LOGS: 'caltrack_logs_v1',
  AI_SETTINGS: 'caltrack_ai_settings_v1',
  WORKOUTS: 'caltrack_workouts_v1',
  WEIGHTS: 'caltrack_weights_v1',
  WATER: 'caltrack_water_v1',
  VITAMINS: 'caltrack_vitamins_v1',
  SUPPLEMENTS: 'caltrack_supplements_v1',
  SUPPLEMENT_LOGS: 'caltrack_supplement_logs_v1',
  THEME: 'caltrack_theme_v1',
  FAVORITES: 'caltrack_favorites_v1',
};

export const DEFAULT_SUPPLEMENTS: SupplementItem[] = [
  { id: 'sup-multivitamin', name: '复合维生素' },
  { id: 'sup-fishoil', name: '鱼油 Omega-3' },
  { id: 'sup-creatine', name: '肌酸' },
];

export const DEFAULT_AI_SETTINGS: AISettings = {
  provider: 'deepseek',
  apiKey: '',
  model: 'deepseek-chat',
  baseUrl: 'https://api.deepseek.com/v1',
};

export function loadProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(KEYS.PROFILE);
    if (!raw) return DEFAULT_PROFILE;
    return { ...DEFAULT_PROFILE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveProfile(profile: UserProfile): void {
  localStorage.setItem(
    KEYS.PROFILE,
    JSON.stringify({ ...profile, updatedAt: new Date().toISOString() })
  );
}

export function loadLogs(): FoodLogEntry[] {
  try {
    const raw = localStorage.getItem(KEYS.LOGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLogs(logs: FoodLogEntry[]): void {
  try {
    localStorage.setItem(KEYS.LOGS, JSON.stringify(logs));
  } catch {
    const trimmed = logs.map((entry, idx) =>
      idx > 15 ? { ...entry, imageThumb: undefined } : entry
    );
    localStorage.setItem(KEYS.LOGS, JSON.stringify(trimmed));
  }
}

export function loadAISettings(): AISettings {
  try {
    const raw = localStorage.getItem(KEYS.AI_SETTINGS);
    if (!raw) return DEFAULT_AI_SETTINGS;
    return { ...DEFAULT_AI_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

export function saveAISettings(settings: AISettings): void {
  localStorage.setItem(KEYS.AI_SETTINGS, JSON.stringify(settings));
}

export function loadWorkouts(): WorkoutEntry[] {
  try {
    const raw = localStorage.getItem(KEYS.WORKOUTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveWorkouts(workouts: WorkoutEntry[]): void {
  localStorage.setItem(KEYS.WORKOUTS, JSON.stringify(workouts));
}

export function loadWeights(): WeightEntry[] {
  try {
    const raw = localStorage.getItem(KEYS.WEIGHTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveWeights(weights: WeightEntry[]): void {
  localStorage.setItem(KEYS.WEIGHTS, JSON.stringify(weights));
}

export function loadWater(): WaterMap {
  try {
    const raw = localStorage.getItem(KEYS.WATER);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveWater(water: WaterMap): void {
  localStorage.setItem(KEYS.WATER, JSON.stringify(water));
}

export function loadVitamins(): VitaminMap {
  try {
    const raw = localStorage.getItem(KEYS.VITAMINS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveVitamins(vitamins: VitaminMap): void {
  localStorage.setItem(KEYS.VITAMINS, JSON.stringify(vitamins));
}

export function loadSupplements(): SupplementItem[] {
  try {
    const raw = localStorage.getItem(KEYS.SUPPLEMENTS);
    if (!raw) return DEFAULT_SUPPLEMENTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_SUPPLEMENTS;
  } catch {
    return DEFAULT_SUPPLEMENTS;
  }
}

export function saveSupplements(items: SupplementItem[]): void {
  localStorage.setItem(KEYS.SUPPLEMENTS, JSON.stringify(items));
}

export function loadSupplementLogs(): SupplementLogMap {
  try {
    const raw = localStorage.getItem(KEYS.SUPPLEMENT_LOGS);
    const parsed: SupplementLogMap = raw ? JSON.parse(raw) : {};
    // Auto-migrate legacy single vitamin flags so zero history is lost
    const legacy = loadVitamins();
    for (const [date, taken] of Object.entries(legacy)) {
      if (taken) {
        const list = Array.isArray(parsed[date]) ? parsed[date] : [];
        if (!list.includes('sup-multivitamin')) {
          parsed[date] = ['sup-multivitamin', ...list];
        }
      }
    }
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSupplementLogs(logs: SupplementLogMap): void {
  localStorage.setItem(KEYS.SUPPLEMENT_LOGS, JSON.stringify(logs));
}

export function loadThemeMode(): ThemeMode {
  try {
    const raw = localStorage.getItem(KEYS.THEME);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
    return 'system';
  } catch {
    return 'system';
  }
}

export function saveThemeMode(mode: ThemeMode): void {
  localStorage.setItem(KEYS.THEME, mode);
}

export function loadFavorites(): FavoriteFoodItem[] {
  try {
    const raw = localStorage.getItem(KEYS.FAVORITES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveFavorites(favorites: FavoriteFoodItem[]): void {
  localStorage.setItem(KEYS.FAVORITES, JSON.stringify(favorites));
}
