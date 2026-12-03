"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_PROFILE = exports.WORKOUT_PRESETS = exports.MEAL_CONFIG = exports.GOAL_CONFIG = exports.ACTIVITY_CONFIG = void 0;
exports.calculateWorkoutBurn = calculateWorkoutBurn;
exports.calculateBMI = calculateBMI;
exports.calculateNutritionTargets = calculateNutritionTargets;
exports.getTodayDateStr = getTodayDateStr;
exports.getDateOffsetStr = getDateOffsetStr;
exports.formatFriendlyDate = formatFriendlyDate;
exports.guessMealTypeByTime = guessMealTypeByTime;
exports.ACTIVITY_CONFIG = {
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
exports.GOAL_CONFIG = {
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
exports.MEAL_CONFIG = {
    breakfast: { label: '早餐', emoji: '🌅', timeHint: '06:00 - 10:00' },
    lunch: { label: '午餐', emoji: '☀️', timeHint: '11:00 - 14:30' },
    dinner: { label: '晚餐', emoji: '🌙', timeHint: '17:00 - 21:00' },
    snack: { label: '加餐', emoji: '🍎', timeHint: '随时补充' },
};
/**
 * MET values from the 2011 Compendium of Physical Activities (Ainsworth et al.)
 * Formula: Calories Burned ≈ MET × weight(kg) × duration(hours)
 */
exports.WORKOUT_PRESETS = [
    { typeId: 'strength', name: '力量训练 / 撸铁', emoji: '🏋️', met: 5.0, defaultMinutes: 45 },
    { typeId: 'running', name: '慢跑 / 跑步机', emoji: '🏃', met: 8.3, defaultMinutes: 30 },
    { typeId: 'walking', name: '快走 / 爬坡', emoji: '🚶', met: 4.3, defaultMinutes: 40 },
    { typeId: 'hiit', name: 'HIIT / 跳绳燃脂', emoji: '⚡', met: 9.0, defaultMinutes: 20 },
    { typeId: 'cycling', name: '骑行 / 动感单车', emoji: '🚴', met: 6.8, defaultMinutes: 35 },
    { typeId: 'swimming', name: '游泳', emoji: '🏊', met: 7.0, defaultMinutes: 30 },
    { typeId: 'yoga', name: '瑜伽 / 拉伸', emoji: '🧘', met: 3.0, defaultMinutes: 30 },
];
function calculateWorkoutBurn(met, weightKg, minutes) {
    const safeWeight = Math.max(30, weightKg || 65);
    const safeMins = Math.max(1, minutes || 30);
    // Compendium of Physical Activities standard: kcal = MET * kg * hours
    return Math.round(met * safeWeight * (safeMins / 60));
}
exports.DEFAULT_PROFILE = {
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
function calculateBMI(heightCm, weightKg) {
    const hM = Math.max(1, heightCm) / 100;
    const bmi = Math.round((weightKg / (hM * hM)) * 10) / 10;
    let category = '正常';
    if (bmi < 18.5)
        category = '偏瘦';
    else if (bmi < 24.0)
        category = '正常';
    else if (bmi < 28.0)
        category = '超重';
    else
        category = '肥胖';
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
function calculateNutritionTargets(profile) {
    const height = Math.max(100, Math.min(250, profile.heightCm || 170));
    const weight = Math.max(30, Math.min(250, profile.weightKg || 65));
    const age = Math.max(12, Math.min(100, profile.age || 25));
    const { bmi, category: bmiCategory } = calculateBMI(height, weight);
    // Mifflin-St Jeor BMR equation (1990)
    const rawBmr = profile.gender === 'male'
        ? 10 * weight + 6.25 * height - 5 * age + 5
        : 10 * weight + 6.25 * height - 5 * age - 161;
    const bmr = Math.round(rawBmr);
    const activityFactor = exports.ACTIVITY_CONFIG[profile.activityLevel].factor;
    const tdee = Math.round(bmr * activityFactor);
    const goalMeta = exports.GOAL_CONFIG[profile.goal];
    let targetCalories = tdee;
    let minSafeClamped = false;
    if (profile.goal === 'cut') {
        const deficitTarget = Math.round(tdee * 0.82);
        const minSafe = Math.max(profile.gender === 'male' ? 1400 : 1200, Math.round(bmr * 0.95));
        if (deficitTarget < minSafe) {
            targetCalories = minSafe;
            minSafeClamped = true;
        }
        else {
            targetCalories = deficitTarget;
        }
    }
    else if (profile.goal === 'bulk') {
        targetCalories = tdee + 300;
    }
    else {
        targetCalories = tdee;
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
    const protein = Math.round(proteinReferenceWeight * proteinPerKg);
    const proteinCalories = protein * 4;
    // Fat: 25% of calories (minimum 0.6g/kg for hormonal health)
    const fatCalories = Math.round(targetCalories * goalMeta.fatRatio);
    const fat = Math.max(Math.round(proteinReferenceWeight * 0.6), Math.round(fatCalories / 9));
    // Carbs: remainder (4 kcal/g), minimum 50g
    const remainingCalories = Math.max(200, targetCalories - proteinCalories - fat * 9);
    const carbs = Math.round(remainingCalories / 4);
    // Baseline daily water target: 35 ml/kg (clamped 1500 - 3500 ml)
    const waterMl = Math.min(3500, Math.max(1500, Math.round((weight * 35) / 50) * 50));
    const bmrFormula = profile.gender === 'male'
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
function getTodayDateStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}
function getDateOffsetStr(baseDateStr, offsetDays) {
    const [y, m, d] = baseDateStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    date.setDate(date.getDate() + offsetDays);
    const ny = date.getFullYear();
    const nm = String(date.getMonth() + 1).padStart(2, '0');
    const nd = String(date.getDate()).padStart(2, '0');
    return `${ny}-${nm}-${nd}`;
}
function formatFriendlyDate(dateStr) {
    const today = getTodayDateStr();
    const yesterday = getDateOffsetStr(today, -1);
    if (dateStr === today)
        return '今天';
    if (dateStr === yesterday)
        return '昨天';
    const [, m, d] = dateStr.split('-');
    return `${Number(m)}月${Number(d)}日`;
}
function guessMealTypeByTime() {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 10)
        return 'breakfast';
    if (hour >= 10 && hour < 15)
        return 'lunch';
    if (hour >= 17 && hour < 21)
        return 'dinner';
    return 'snack';
}
