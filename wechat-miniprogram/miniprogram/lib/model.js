const { DEFAULT_PROFILE, GOAL_CONFIG, ACTIVITY_CONFIG, MEAL_CONFIG, getDateOffsetStr,
  getTodayDateStr, formatFriendlyDate, calculateNutritionTargets } = require('./nutrition');
const { FOOD_DATABASE } = require('./foodDatabase');
const { PROVIDER_PRESETS } = require('./vision');

const MEALS = Object.keys(MEAL_CONFIG);
const DATA_KEY = 'qingkaji-data-v2';
const AI_KEY = 'qingkaji-ai-v1';
const EMPTY_DATA = { profile: DEFAULT_PROFILE, logs: [], workouts: [], weights: [], water: {}, favorites: [] };
const DEFAULT_AI = { provider: 'deepseek', apiKey: '', model: 'deepseek-chat', baseUrl: 'https://api.deepseek.com/v1' };
const round = (value) => Math.round(value * 10) / 10;
const id = () => Date.now() + '-' + Math.random().toString(36).slice(2, 10);
const sum = (items, key) => items.reduce((total, item) => total + item[key], 0);
const nutritionTotal = (logs) => ({
  calories: sum(logs, 'calories'), protein: round(sum(logs, 'protein')),
  carbs: round(sum(logs, 'carbs')), fat: round(sum(logs, 'fat')),
});

function loadData() {
  return { ...EMPTY_DATA, ...wx.getStorageSync(DATA_KEY) };
}

function saveData(next) {
  try {
    wx.setStorageSync(DATA_KEY, next);
    return next;
  } catch {
    // ponytail: trim older thumbnails if the storage entry fills. Split records by date if the history reaches the limit.
    const trimmed = { ...next, logs: next.logs.map((entry, index) => {
      if (index < 15 || !entry.imageThumb) return entry;
      const { imageThumb, ...record } = entry;
      return record;
    }) };
    wx.setStorageSync(DATA_KEY, trimmed);
    return trimmed;
  }
}

function loadAI() {
  return { ...DEFAULT_AI, ...wx.getStorageSync(AI_KEY) };
}

function saveAI(settings) {
  wx.setStorageSync(AI_KEY, settings);
}

function isDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && getDateOffsetStr(value, 0) === value;
}

function validNumber(value, min = 0, max = Number.MAX_SAFE_INTEGER) {
  return Number.isFinite(value) && value >= min && value <= max;
}

function validProfile(profile) {
  return validNumber(profile.heightCm, 100, 250) && validNumber(profile.weightKg, 30, 250) &&
    validNumber(profile.age, 12, 100) && ['male', 'female'].includes(profile.gender) &&
    Object.hasOwnProperty.call(ACTIVITY_CONFIG, profile.activityLevel) &&
    Object.hasOwnProperty.call(GOAL_CONFIG, profile.goal) &&
    (profile.targetWeightKg == null || validNumber(profile.targetWeightKg, 30, 250)) &&
    (profile.includeExerciseInBudget == null || typeof profile.includeExerciseInBudget === 'boolean');
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && Boolean(value.trim());
const validFood = (item) => isObject(item) && isText(item.id) && isText(item.name) &&
  validNumber(item.grams, 1) && ['calories', 'protein', 'carbs', 'fat'].every((key) => validNumber(item[key]));
const validThumbnail = (value) => typeof value === 'string' &&
  /^data:image\/(?:jpeg|jpg|png|webp);base64,[a-z\d+/]+=*$/i.test(value);

function restoreBackup(text, current) {
  const backup = JSON.parse(text);
  if (!isObject(backup) || !isObject(backup.profile) || !validProfile({ ...current.profile, ...backup.profile })) {
    throw new Error('备份中的身体设置无效');
  }
  const next = { ...current, profile: { ...current.profile, ...backup.profile } };
  const validators = {
    logs: (item) => validFood(item) && isDate(item.date) && MEALS.includes(item.mealType),
    favorites: (item) => validFood(item) && MEALS.includes(item.defaultMealType),
    workouts: (item) => isObject(item) && isText(item.id) && isText(item.name) &&
      isDate(item.date) && validNumber(item.minutes, 1) && validNumber(item.met) && validNumber(item.caloriesBurned),
    weights: (item) => isObject(item) && isDate(item.date) && validNumber(item.weightKg, 30, 250),
  };
  for (const [key, validate] of Object.entries(validators)) {
    if (!(key in backup)) continue;
    if (!Array.isArray(backup[key]) || !backup[key].every(validate)) throw new Error('备份中的记录格式无效');
    next[key] = backup[key];
  }
  if ('water' in backup) {
    if (!isObject(backup.water) || !Object.entries(backup.water).every(([date, ml]) => isDate(date) && validNumber(ml, 0, 8000))) {
      throw new Error('备份中的饮水记录无效');
    }
    next.water = backup.water;
  }
  next.logs = next.logs.map(({ imageThumb, ...entry }) =>
    validThumbnail(imageThumb) ? { ...entry, imageThumb } : entry);
  return next;
}

function foodMacros(food, grams) {
  const ratio = Math.max(0, grams) / 100;
  return {
    calories: Math.round(food.caloriesPer100g * ratio),
    protein: round(food.proteinPer100g * ratio),
    carbs: round(food.carbsPer100g * ratio),
    fat: round(food.fatPer100g * ratio),
  };
}

function searchFoods(query, category) {
  const text = query.trim().toLowerCase();
  return FOOD_DATABASE.filter((food) => (category === '全部' || category === food.category) &&
    (!text || food.name.toLowerCase().includes(text) || food.category.includes(text)));
}

function budget(calories, burned, profile) {
  return calories + (profile.includeExerciseInBudget !== false ? burned : 0);
}

function dayView(data, date, targets) {
  const today = getTodayDateStr();
  const logs = data.logs.filter((item) => item.date === date);
  const workouts = data.workouts.filter((item) => item.date === date);
  const totals = nutritionTotal(logs);
  const burned = sum(workouts, 'caloriesBurned');
  const calorieTarget = budget(targets.calories, burned, data.profile);
  const water = data.water[date] || 0;
  const waterTarget = targets.waterMl + (workouts.length ? 500 : 0);
  const difference = calorieTarget - totals.calories;
  const remainingProtein = Math.max(0, round(targets.protein - totals.protein));
  let status = '热量控制得很好';
  let statusDetail = '距离当日目标还剩 ' + difference + ' kcal。';
  let statusClass = '';
  if (!totals.calories) {
    status = '当日还没有饮食记录';
    statusDetail = '当日热量预算 ' + calorieTarget + ' kcal，蛋白质目标 ' + targets.protein + ' g。';
  } else if (difference < 0) {
    status = '已超出当日目标 ' + -difference + ' kcal';
    statusClass = 'danger';
    statusDetail = data.profile.goal === 'bulk' ? '后续可留意高油高糖食物的份量。' :
      '后续可调整主食或零食份量。按原网页估算，相当于约 ' + Math.max(10, Math.round(-difference / 5)) + ' 分钟快走。';
  } else if (totals.calories >= calorieTarget * 0.85) {
    status = '接近当日上限，剩余 ' + difference + ' kcal';
    statusClass = 'warning';
    statusDetail = remainingProtein > 15 ? '距离蛋白质目标还差 ' + remainingProtein + ' g。' : '可留意下一餐的份量。';
  }
  const meals = MEALS.map((key) => {
    const entries = logs.filter((entry) => entry.mealType === key).map((entry) => ({
      ...entry, saved: data.favorites.some((item) => item.name === entry.name && item.grams === entry.grams),
    }));
    return { key, ...MEAL_CONFIG[key], entries, calories: sum(entries, 'calories') };
  });
  return {
    date, today, friendly: formatFriendlyDate(date), workouts, burned, calorieTarget, difference,
    dateLabel: Number(date.slice(5, 7)) + '月' + Number(date.slice(8)) + '日',
    calorieBalance: Math.abs(difference),
    calories: totals.calories, ringProgress: Math.min(100, Math.round(totals.calories / calorieTarget * 100)),
    remainingProtein, status, statusDetail, statusClass,
    macros: [
      { key: 'protein', name: '蛋白质', color: '#059669' },
      { key: 'carbs', name: '碳水', color: '#2563eb' },
      { key: 'fat', name: '脂肪', color: '#b45309' },
    ].map(({ key, ...item }) => ({ ...item, key, amount: totals[key], target: targets[key],
      percent: Math.min(100, Math.round(totals[key] / targets[key] * 100)) })),
    water, waterTarget, waterPercent: Math.min(100, Math.round(water / waterTarget * 100)),
    meals, previousDate: getDateOffsetStr(date, -1),
    canCopy: data.logs.some((item) => item.date === getDateOffsetStr(date, -1)),
  };
}

function trendsView(data, targets, today) {
  const sorted = data.weights.slice().sort((a, b) => a.date.localeCompare(b.date));
  const recentWeights = sorted.slice(-14);
  const currentWeight = sorted.length ? sorted[sorted.length - 1].weightKg : data.profile.weightKg;
  const targetWeight = data.profile.targetWeightKg || data.profile.weightKg;
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = getDateOffsetStr(today, index - 6);
    const { calories, protein } = nutritionTotal(data.logs.filter((item) => item.date === date));
    const burned = sum(data.workouts.filter((item) => item.date === date), 'caloriesBurned');
    const target = budget(targets.calories, burned, data.profile);
    return { date, name: index === 6 ? '今' : Number(date.slice(8)) + '日', calories,
      protein, burned, water: data.water[date] || 0, over: calories > target,
      percent: calories > 0 ? Math.max(8, Math.min(100, Math.round(calories / (target * 1.15) * 100))) : 0 };
  });
  const recorded = days.filter((day) => day.calories > 0);
  return {
    days, recentWeights, currentWeight, targetWeight, toGoal: round(currentWeight - targetWeight),
    delta: sorted.length ? round(currentWeight - sorted[0].weightKg) : 0,
    recorded: recorded.length,
    avgKcal: recorded.length ? Math.round(sum(recorded, 'calories') / recorded.length) : 0,
    avgProtein: recorded.length ? round(sum(recorded, 'protein') / recorded.length) : 0,
    proteinHit: recorded.filter((day) => day.protein >= targets.protein * 0.9).length,
    overDays: recorded.filter((day) => day.over).length, workoutDays: days.filter((day) => day.burned > 0).length,
    totalBurned: sum(days, 'burned'),
  };
}

function project(data, date, tab) {
  const targets = calculateNutritionTargets(data.profile);
  const view = { day: dayView(data, date, targets), targets, profile: data.profile, goalLabel: GOAL_CONFIG[data.profile.goal].label,
    favorites: data.favorites.map((item) =>
    ({ ...item, label: MEAL_CONFIG[item.defaultMealType].label })) };
  if (tab === 'trends') view.trends = trendsView(data, targets, view.day.today);
  return view;
}

function validAI(settings) {
  const baseUrl = settings.baseUrl.trim();
  return Object.hasOwnProperty.call(PROVIDER_PRESETS, settings.provider) &&
    (!baseUrl || /^https:\/\/[a-z0-9.-]+(?::\d+)?(?:\/[^\s?#]*)?$/i.test(baseUrl));
}

module.exports = {
  MEALS, id, round, sum, loadData, saveData, loadAI, saveAI, isDate, validNumber, validProfile, validAI,
  restoreBackup, foodMacros, searchFoods, nutritionTotal, dayView, trendsView, project,
};
