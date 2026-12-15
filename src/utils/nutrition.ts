import type {
  ActivityLevel,
  CutPace,
  FitnessGoal,
  MealType,
  NutritionTargets,
  UserProfile,
  WorkoutTypeId,
} from '../types';

export const CUT_PACE_CONFIG: Record<
  CutPace,
  { label: string; desc: string; formulaText: string }
> = {
  gentle: {
    label: '温和减脂',
    desc: '约 -300 kcal/天，不易饿、最保肌',
    formulaText: 'TDEE - 300 kcal（温和缺口）',
  },
  standard: {
    label: '标准减脂',
    desc: 'TDEE × 82%，推荐平衡速率',
    formulaText: 'TDEE × 82%（约 18% 温和缺口）',
  },
  aggressive: {
    label: '积极减脂',
    desc: '约 -500 kcal/天（含安全下限保护）',
    formulaText: 'TDEE - 500 kcal（积极缺口，不低于安全下限）',
  },
};

export const ACTIVITY_CONFIG: Record<
  ActivityLevel,
  { label: string; shortLabel: string; factor: number; desc: string }
> = {
  sedentary: {
    label: '久坐办公',
    shortLabel: '久坐',
    factor: 1.2,
    desc: '几乎不运动，日常以坐姿工作学习为主',
  },
  light: {
    label: '轻度活动',
    shortLabel: '轻度',
    factor: 1.375,
    desc: '日常步数 6000-8000 步或每周轻运动 1-3 次',
  },
  moderate: {
    label: '中度活动',
    shortLabel: '中度',
    factor: 1.55,
    desc: '每周中等强度训练 3-5 次（跑步/力量等）',
  },
  active: {
    label: '高强度运动',
    shortLabel: '高强度',
    factor: 1.725,
    desc: '每周高强度训练 6-7 次或体力劳动者',
  },
};

export const GOAL_CONFIG: Record<
  FitnessGoal,
  {
    label: string;
    emoji: string;
    tagline: string;
    calorieFormulaText: string;
    proteinPerKg: number;
    fatRatio: number;
    color: string;
  }
> = {
  cut: {
    label: '减脂',
    emoji: '🔥',
    tagline: '温和热量缺口 + 高蛋白抗分解，最大限度保住肌肉',
    calorieFormulaText: 'TDEE × 82%（约 18% 温和缺口）',
    proteinPerKg: 2.0,
    fatRatio: 0.25,
    color: '#F59E0B',
  },
  maintain: {
    label: '维持体重',
    emoji: '⚖️',
    tagline: '热量收支平衡，保持体态与日常精力',
    calorieFormulaText: 'TDEE × 100%（收支平衡）',
    proteinPerKg: 1.6,
    fatRatio: 0.25,
    color: '#10B981',
  },
  bulk: {
    label: '增肌',
    emoji: '💪',
    tagline: '干净盈余 + 充足碳水省蛋白，促进肌肉合成',
    calorieFormulaText: 'TDEE + 300 kcal（温和干净盈余）',
    proteinPerKg: 1.8,
    fatRatio: 0.25,
    color: '#3B82F6',
  },
};

export const MEAL_CONFIG: Record<
  MealType,
  { label: string; emoji: string; timeHint: string }
> = {
  breakfast: { label: '早餐', emoji: '🌅', timeHint: '06:00 - 10:00' },
  lunch: { label: '午餐', emoji: '☀️', timeHint: '11:00 - 14:30' },
  dinner: { label: '晚餐', emoji: '🌙', timeHint: '17:00 - 21:00' },
  snack: { label: '加餐', emoji: '🍎', timeHint: '随时补充' },
};

/**
 * MET values from the 2011 Compendium of Physical Activities (Ainsworth et al.)
 * Formula: Calories Burned ≈ MET × weight(kg) × duration(hours)
 */
export const WORKOUT_PRESETS: Array<{
  typeId: WorkoutTypeId;
  name: string;
  emoji: string;
  met: number;
  defaultMinutes: number;
}> = [
  { typeId: 'strength', name: '力量训练 / 撸铁', emoji: '🏋️', met: 5.0, defaultMinutes: 45 },
  { typeId: 'running', name: '慢跑 / 跑步机', emoji: '🏃', met: 8.3, defaultMinutes: 30 },
  { typeId: 'walking', name: '快走 / 爬坡', emoji: '🚶', met: 4.3, defaultMinutes: 40 },
  { typeId: 'hiit', name: 'HIIT / 跳绳燃脂', emoji: '⚡', met: 9.0, defaultMinutes: 20 },
  { typeId: 'cycling', name: '骑行 / 动感单车', emoji: '🚴', met: 6.8, defaultMinutes: 35 },
  { typeId: 'swimming', name: '游泳', emoji: '🏊', met: 7.0, defaultMinutes: 30 },
  { typeId: 'yoga', name: '瑜伽 / 拉伸', emoji: '🧘', met: 3.0, defaultMinutes: 30 },
];

export function calculateWorkoutBurn(met: number, weightKg: number, minutes: number): number {
  const safeWeight = Math.max(30, weightKg || 65);
  const safeMins = Math.max(1, minutes || 30);
  // Compendium of Physical Activities standard: kcal = MET * kg * hours
  return Math.round(met * safeWeight * (safeMins / 60));
}

export const DEFAULT_PROFILE: UserProfile = {
  heightCm: 170,
  weightKg: 65,
  targetWeightKg: 62,
  age: 26,
  gender: 'male',
  activityLevel: 'light',
  goal: 'cut',
  includeExerciseInBudget: true,
  updatedAt: new Date().toISOString(),
};

/**
 * Chinese Adult BMI Classification (WS/T 428-2013)
 */
export function calculateBMI(heightCm: number, weightKg: number): {
  bmi: number;
  category: '偏瘦' | '正常' | '超重' | '肥胖';
} {
  const hM = Math.max(1, heightCm) / 100;
  const bmi = Math.round((weightKg / (hM * hM)) * 10) / 10;
  let category: '偏瘦' | '正常' | '超重' | '肥胖' = '正常';
  if (bmi < 18.5) category = '偏瘦';
  else if (bmi < 24.0) category = '正常';
  else if (bmi < 28.0) category = '超重';
  else category = '肥胖';
  return { bmi, category };
}

/**
 * Scientifically grounded nutrition calculator:
 * - BMR: Mifflin-St Jeor (1990, AJCN)
 * - TDEE: BMR × PAL (FAO/WHO/UNU)
 * - Protein: ISSN (2017) & Helms et al. (2014) guidelines; uses Adjusted Body Weight when BMI >= 28
 *   to avoid overestimating protein needs for individuals with higher body fat.
 * - Water: ~35 ml/kg body weight (EFSA / Chinese Dietary Guidelines baseline)
 */
export function calculateNutritionTargets(profile: UserProfile): NutritionTargets {
  const height = Math.max(100, Math.min(250, profile.heightCm || 170));
  const weight = Math.max(30, Math.min(250, profile.weightKg || 65));
  const age = Math.max(12, Math.min(100, profile.age || 25));

  const { bmi, category: bmiCategory } = calculateBMI(height, weight);

  // Mifflin-St Jeor BMR equation (1990)
  const rawBmr =
    profile.gender === 'male'
      ? 10 * weight + 6.25 * height - 5 * age + 5
      : 10 * weight + 6.25 * height - 5 * age - 161;
  const bmr = Math.round(rawBmr);

  const activityFactor = ACTIVITY_CONFIG[profile.activityLevel].factor;
  const tdee = Math.round(bmr * activityFactor);

  const goalMeta = GOAL_CONFIG[profile.goal];
  let targetCalories = tdee;
  let minSafeClamped = false;

  if (profile.goal === 'cut') {
    const pace: CutPace = profile.cutPace || 'standard';
    const rawTarget =
      pace === 'gentle'
        ? tdee - 300
        : pace === 'aggressive'
          ? tdee - 500
          : Math.round(tdee * 0.82);
    const minSafe = Math.max(profile.gender === 'male' ? 1400 : 1200, Math.round(bmr * 0.95));
    if (rawTarget < minSafe) {
      targetCalories = minSafe;
      minSafeClamped = true;
    } else {
      targetCalories = rawTarget;
    }
  } else if (profile.goal === 'bulk') {
    targetCalories = tdee + 300;
  } else {
    targetCalories = tdee;
  }

  // Optional manual override for calories
  if (profile.customCalories && profile.customCalories >= 800 && profile.customCalories <= 6000) {
    targetCalories = Math.round(profile.customCalories);
    minSafeClamped = false;
  }

  const calorieAdjustment = targetCalories - tdee;

  // For BMI >= 28, use Adjusted Body Weight (IBW at BMI 22 + 0.4 * excess weight) for protein
  // so protein targets scale with lean mass rather than adipose tissue.
  const hM = height / 100;
  const idealWeight = 22 * hM * hM;
  const usedAdjustedWeightForProtein = bmi >= 28;
  const proteinReferenceWeight = usedAdjustedWeightForProtein
    ? Math.round((idealWeight + 0.4 * (weight - idealWeight)) * 10) / 10
    : weight;

  const proteinPerKg = goalMeta.proteinPerKg;
  let protein = Math.round(proteinReferenceWeight * proteinPerKg);
  if (profile.customProtein && profile.customProtein >= 20 && profile.customProtein <= 400) {
    protein = Math.round(profile.customProtein);
  }
  const proteinCalories = protein * 4;

  // Fat: 25% of calories (minimum 0.6g/kg for hormonal health)
  const fatCalories = Math.round(targetCalories * goalMeta.fatRatio);
  const fat = Math.max(Math.round(proteinReferenceWeight * 0.6), Math.round(fatCalories / 9));

  // Carbs: remainder (4 kcal/g), minimum 50g
  const remainingCalories = Math.max(200, targetCalories - proteinCalories - fat * 9);
  const carbs = Math.round(remainingCalories / 4);

  // Baseline daily water target: 35 ml/kg (clamped 1500 - 3500 ml)
  const waterMl = Math.min(3500, Math.max(1500, Math.round((weight * 35) / 50) * 50));

  const bmrFormula =
    profile.gender === 'male'
      ? `10×${weight} + 6.25×${height} - 5×${age} + 5 = ${bmr}`
      : `10×${weight} + 6.25×${height} - 5×${age} - 161 = ${bmr}`;

  const formulaSummary = `BMR (${bmrFormula}) × 活动系数 ${activityFactor} = TDEE ${tdee} kcal`;

  return {
    bmr,
    tdee,
    calories: targetCalories,
    protein,
    carbs,
    fat,
    waterMl,
    bmi,
    bmiCategory,
    calorieAdjustment,
    proteinPerKg,
    proteinReferenceWeight,
    usedAdjustedWeightForProtein,
    formulaSummary,
    goalDescription: goalMeta.tagline,
    minSafeClamped,
  };
}

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDateOffsetStr(baseDateStr: string, offsetDays: number): string {
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + offsetDays);
  const ny = date.getFullYear();
  const nm = String(date.getMonth() + 1).padStart(2, '0');
  const nd = String(date.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function formatFriendlyDate(dateStr: string): string {
  const today = getTodayDateStr();
  const yesterday = getDateOffsetStr(today, -1);
  if (dateStr === today) return '今天';
  if (dateStr === yesterday) return '昨天';
  const [, m, d] = dateStr.split('-');
  return `${Number(m)}月${Number(d)}日`;
}

export function guessMealTypeByTime(): MealType {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 10) return 'breakfast';
  if (hour >= 10 && hour < 15) return 'lunch';
  if (hour >= 17 && hour < 21) return 'dinner';
  return 'snack';
}
