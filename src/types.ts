export type Gender = 'male' | 'female';

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active';

export type FitnessGoal = 'cut' | 'maintain' | 'bulk';

export type CutPace = 'gentle' | 'standard' | 'aggressive';

export type ThemeMode = 'system' | 'light' | 'dark';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface UserProfile {
  heightCm: number;
  weightKg: number;
  targetWeightKg?: number;
  age: number;
  gender: Gender;
  activityLevel: ActivityLevel;
  goal: FitnessGoal;
  cutPace?: CutPace;
  customCalories?: number;
  customProtein?: number;
  includeExerciseInBudget?: boolean;
  updatedAt: string;
}

export interface NutritionTargets {
  bmr: number;
  tdee: number;
  calories: number;
  protein: number; // grams
  carbs: number;   // grams
  fat: number;     // grams
  waterMl: number; // daily baseline water target
  bmi: number;
  bmiCategory: '偏瘦' | '正常' | '超重' | '肥胖';
  calorieAdjustment: number;
  proteinPerKg: number;
  proteinReferenceWeight: number;
  usedAdjustedWeightForProtein: boolean;
  formulaSummary: string;
  goalDescription: string;
  minSafeClamped: boolean;
}

export interface FoodItem {
  id: string;
  name: string;
  category: '主食' | '蛋白' | '蔬菜' | '水果' | '饮品' | '家常菜' | '零食快餐';
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  defaultPortionGrams: number;
  portionLabel: string;
}

export interface FoodLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  mealType: MealType;
  name: string;
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  source: 'ai-photo' | 'demo-photo' | 'database' | 'custom' | 'favorite';
  imageThumb?: string;
  note?: string;
  createdAt: string;
}

export type WorkoutTypeId =
  | 'strength'
  | 'running'
  | 'walking'
  | 'cycling'
  | 'hiit'
  | 'swimming'
  | 'yoga'
  | 'custom';

export interface WorkoutEntry {
  id: string;
  date: string; // YYYY-MM-DD
  typeId: WorkoutTypeId;
  name: string;
  minutes: number;
  met: number;
  caloriesBurned: number;
  createdAt: string;
}

export interface WeightEntry {
  date: string; // YYYY-MM-DD (one per day, latest overwrites)
  weightKg: number;
  note?: string;
}

export interface FavoriteFoodItem {
  id: string;
  name: string;
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  defaultMealType: MealType;
  createdAt: string;
}

export interface WaterMap {
  [date: string]: number; // ml consumed on YYYY-MM-DD
}

export interface VitaminMap {
  [date: string]: boolean; // legacy single vitamin flag (auto-migrated)
}

export interface SupplementItem {
  id: string;
  name: string;
}

export interface SupplementLogMap {
  [date: string]: string[]; // array of checked SupplementItem IDs on YYYY-MM-DD
}

export type AIProvider = 'deepseek' | 'gemini' | 'zhipu' | 'qwen' | 'openai-compatible';

export interface AISettings {
  provider: AIProvider;
  apiKey: string;
  model: string;
  baseUrl: string;
}

export interface RecognizedFoodItem {
  name: string;
  estimatedGrams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  confidence?: 'high' | 'medium' | 'low';
}

export interface DiningContext {
  dinersCount: number; // 1 = solo, >1 = shared table
  remainingCalories: number;
  remainingProtein: number;
  goalLabel: string;
}

export interface RecognitionResult {
  items: RecognizedFoodItem[];
  summary: string;
  diningAdvice?: string;
  isSharedTable?: boolean;
  isDemo: boolean;
  providerLabel: string;
}

export interface AppBackupPayload {
  version: 2;
  exportedAt: string;
  profile: UserProfile;
  logs: FoodLogEntry[];
  workouts: WorkoutEntry[];
  weights: WeightEntry[];
  water: WaterMap;
  vitamins?: VitaminMap;
  supplements?: SupplementItem[];
  supplementLogs?: SupplementLogMap;
  favorites: FavoriteFoodItem[];
}
