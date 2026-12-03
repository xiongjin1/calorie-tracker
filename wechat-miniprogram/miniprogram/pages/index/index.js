const { ACTIVITY_CONFIG, GOAL_CONFIG, MEAL_CONFIG, WORKOUT_PRESETS,
  getTodayDateStr, getDateOffsetStr, guessMealTypeByTime, calculateWorkoutBurn } = require('../../lib/nutrition');
const { FOOD_CATEGORIES, FOOD_DATABASE } = require('../../lib/foodDatabase');
const combos = require('../../lib/combos');
const { PROVIDER_PRESETS } = require('../../lib/vision');
const model = require('../../lib/model');
const ai = require('./ai');
const backup = require('./backup');

const meals = model.MEALS.map((key) => ({ key, ...MEAL_CONFIG[key] }));
const goals = Object.keys(GOAL_CONFIG).map((key) => ({ key, ...GOAL_CONFIG[key] }));
const activities = Object.keys(ACTIVITY_CONFIG);
const providers = Object.keys(PROVIDER_PRESETS);
const tabs = [
  { key: 'today', title: '今日' },
  { key: 'trends', title: '趋势' },
  { key: 'ai', title: 'AI 记餐' },
  { key: 'favorites', title: '餐单' },
  { key: 'settings', title: '设置' },
];
const emptyCustom = { name: '', grams: '100', calories: '', protein: '', carbs: '', fat: '' };
const workoutOptions = WORKOUT_PRESETS.concat({ typeId: 'custom', name: '自定义运动', defaultMinutes: 45 });
const value = (event) => event.detail.value;
const dataset = (event) => event.currentTarget.dataset;

Page({
  ...ai,
  ...backup,
  data: {
    tab: 'today', sheet: '', tabs, meals, goals, combos, activities,
    activityLabels: activities.map((key) => ACTIVITY_CONFIG[key].label + ' ×' + ACTIVITY_CONFIG[key].factor),
    providers, providerLabels: providers.map((key) => PROVIDER_PRESETS[key].label),
    categories: FOOD_CATEGORIES, workoutOptions,
    scienceOpen: true, showKey: false, foodFields: [
      { key: 'calories', title: '热量 kcal', required: true }, { key: 'grams', title: '份量 g' },
      { key: 'protein', title: '蛋白质 g' }, { key: 'carbs', title: '碳水 g' }, { key: 'fat', title: '脂肪 g' },
    ],
    bodyFields: [
      { key: 'heightCm', title: '身高 cm' }, { key: 'weightKg', title: '体重 kg' },
      { key: 'age', title: '年龄' },
    ],
  },

  onLoad() {
    this.records = model.loadData();
    this.settings = model.loadAI();
    this.date = getTodayDateStr();
    this.refresh({
      favoriteMeal: guessMealTypeByTime(), aiSettings: this.settings,
      providerMeta: PROVIDER_PRESETS[this.settings.provider],
    });
    this.setupPrivacy();
  },

  onShow() {
    if (this.records) this.refresh();
  },

  onUnload() {
    if (this.resolvePrivacy) this.finishPrivacy(false);
    if (this.removePrivacyListener) this.removePrivacyListener();
  },

  stopTap() {},

  notify(title, icon = 'none') { wx.showToast({ title, icon }); },

  refresh(extra = {}) {
    this.setData({ ...model.project(this.records, this.date, extra.tab || this.data.tab), ...extra },
      () => { if (this.data.tab === 'trends') this.drawWeights(); });
  },

  commit(patch, extra = {}) {
    try {
      this.records = model.saveData({ ...this.records, ...patch });
    } catch {
      this.notify('保存失败，请检查小程序存储空间');
      return false;
    }
    this.refresh(extra);
    return true;
  },

  toTab(event) {
    const { key } = dataset(event);
    if (key === 'ai') return this.openAI(event);
    this.switchTab(key);
  },

  switchTab(tab) {
    this.closeSheet();
    const extra = { tab };
    if (tab === 'trends') Object.assign(extra, {
      editingTarget: false, weightInput: String(this.records.profile.weightKg),
      targetInput: String(this.records.profile.targetWeightKg || this.records.profile.weightKg),
    });
    this.refresh(extra);
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },

  goSettings() { this.switchTab('settings'); },
  moveDate(event) { this.setDate(getDateOffsetStr(this.date, Number(dataset(event).offset))); },
  pickDate(event) { this.setDate(value(event)); },
  jumpDate(event) {
    if (this.setDate(dataset(event).date)) this.switchTab('today');
  },
  setDate(date) {
    if (!model.isDate(date) || date > getTodayDateStr()) return false;
    this.date = date;
    this.refresh();
    return true;
  },

  openSheet(sheet, draft) {
    this.setData({ sheet, sheetMeal: guessMealTypeByTime(), ...draft });
  },

  closeSheet() {
    this.analysisToken = null;
    this.photoThumb = '';
    this.setData({ sheet: '' });
  },

  pickMeal(event) {
    const { key } = dataset(event);
    this.setData(this.data.sheet ? { sheetMeal: key } : { favoriteMeal: key });
  },

  addEntries(items, source, mealType, extra = {}) {
    const createdAt = new Date().toISOString();
    const entries = items.map((item) => ({ ...item, source: source || item.source, id: model.id(),
      date: this.date, mealType: mealType || item.mealType, createdAt }));
    if (!entries.length || !this.commit({ logs: entries.concat(this.records.logs) }, extra)) return false;
    const added = model.sum(entries, 'calories');
    const remaining = this.data.day.difference;
    this.notify('已记录 +' + added + ' kcal · ' + (remaining < 0 ? '超出 ' + -remaining : '剩余 ' + remaining) + ' kcal');
    return true;
  },

  copyYesterday() {
    const sourceDate = getDateOffsetStr(this.date, -1);
    if (this.addEntries(this.records.logs.filter((entry) => entry.date === sourceDate), null, null, { tab: 'today' })) {
      wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    }
  },

  toggleFavorite(event) {
    const entry = this.records.logs.find((item) => item.id === dataset(event).id);
    if (!entry) return;
    const { favorites } = this.records;
    const existing = favorites.find((item) => item.name === entry.name && item.grams === entry.grams);
    if (existing) return this.removeFavoriteById(existing.id);
    const { name, grams, calories, protein, carbs, fat, mealType } = entry;
    const favorite = { id: model.id(), name, grams, calories, protein, carbs, fat,
      defaultMealType: mealType, createdAt: new Date().toISOString() };
    if (this.commit({ favorites: [favorite, ...favorites] })) this.notify('已加入常用餐单');
  },

  removeFavorite(event) { this.removeFavoriteById(dataset(event).id); },
  removeFavoriteById(id) {
    if (this.commit({ favorites: this.records.favorites.filter((item) => item.id !== id) })) this.notify('已取消收藏');
  },
  addFavorite(event) {
    const favorite = this.records.favorites.find((item) => item.id === dataset(event).id);
    if (!favorite) return;
    const { name, grams, calories, protein, carbs, fat } = favorite;
    this.addEntries([{ name, grams, calories, protein, carbs, fat }], 'favorite', this.data.favoriteMeal);
  },
  addCombo(event) {
    const combo = combos[Number(dataset(event).index)];
    if (combo) this.addEntries(combo.items, 'favorite', this.data.favoriteMeal);
  },
  deleteLog(event) {
    if (this.commit({ logs: this.records.logs.filter((item) => item.id !== dataset(event).id) })) this.notify('已删除饮食记录');
  },

  adjustWater(event) {
    const delta = Number(dataset(event).delta);
    const next = Math.max(0, Math.min(8000, (this.records.water[this.date] || 0) + delta));
    if (this.commit({ water: { ...this.records.water, [this.date]: next } }) && delta > 0) this.notify('累计饮水 ' + next + ' mL');
  },

  openFood(event) {
    this.openSheet('food', { sheetMeal: dataset(event).meal || guessMealTypeByTime(), foodMode: 'database',
      query: '', category: '全部', foods: FOOD_DATABASE, food: null, custom: emptyCustom });
  },
  changeFoodMode(event) { this.setData({ foodMode: dataset(event).mode }); },
  foodQuery(event) { this.filterFoods(value(event), this.data.category); },
  foodCategory(event) { this.filterFoods(this.data.query, dataset(event).category); },
  filterFoods(query, category) { this.setData({ query, category, foods: model.searchFoods(query, category) }); },
  pickFood(event) {
    const food = FOOD_DATABASE.find((item) => item.id === dataset(event).id);
    if (food) this.setData({ food, portions: Array.from(new Set([food.defaultPortionGrams, 50, 100, 150, 200, 300])) },
      () => this.setFoodGrams(String(food.defaultPortionGrams)));
  },
  clearFood() { this.setData({ food: null }); },
  foodGrams(event) { this.setFoodGrams(value(event)); },
  foodPortion(event) { this.setFoodGrams(String(dataset(event).grams)); },
  setFoodGrams(grams) {
    this.setData({ grams, foodMacros: model.foodMacros(this.data.food, Number(grams) || 0) });
  },
  customField(event) { this.setData({ ['custom.' + dataset(event).key]: value(event) }); },
  saveFood() {
    const { food, grams, foodMacros, sheetMeal } = this.data;
    if (!food || !model.validNumber(Number(grams), 1, 5000)) return this.notify('请输入 1–5000 g 的份量');
    if (this.addEntries([{ name: food.name, grams: Math.round(Number(grams)), ...foodMacros }], 'database', sheetMeal)) this.closeSheet();
  },
  saveCustom() {
    const draft = this.data.custom;
    const name = draft.name.trim();
    const calories = Math.round(Number(draft.calories));
    const grams = Math.round(Number(draft.grams || 100));
    const [protein, carbs, fat] = [draft.protein, draft.carbs, draft.fat].map(Number);
    if (!name || !model.validNumber(calories, 1) || !model.validNumber(grams, 1, 5000) ||
      ![protein, carbs, fat].every((amount) => model.validNumber(amount))) return this.notify('请检查食物名称、份量及营养数值');
    if (this.addEntries([{ name, grams, calories, protein: model.round(protein),
      carbs: model.round(carbs), fat: model.round(fat) }], 'custom', this.data.sheetMeal)) this.closeSheet();
  },

  openWorkout() {
    this.openSheet('workout', { workoutIndex: 0, minutes: '45', workoutName: '', workoutCalories: '250' });
    this.updateWorkout({});
  },
  selectWorkout(event) {
    const workoutIndex = Number(dataset(event).index);
    this.updateWorkout({ workoutIndex, minutes: String(workoutOptions[workoutIndex].defaultMinutes) });
  },
  workoutInput(event) { this.updateWorkout({ [dataset(event).key]: value(event) }); },
  workoutDuration(event) { this.updateWorkout({ minutes: String(dataset(event).minutes) }); },
  updateWorkout(patch) {
    const draft = { ...this.data, ...patch };
    const preset = workoutOptions[draft.workoutIndex];
    const minutes = Number(draft.minutes);
    const workoutBurn = !model.validNumber(minutes, 1, 1440) ? 0 : preset.typeId === 'custom'
      ? Math.round(Number(draft.workoutCalories) || 0) : calculateWorkoutBurn(preset.met, this.records.profile.weightKg, minutes);
    this.setData({ ...patch, workoutBurn });
  },
  saveWorkout() {
    const { minutes, workoutIndex, workoutName, workoutBurn } = this.data;
    if (!model.validNumber(workoutBurn, 1)) return this.notify('请填写有效运动时长和预计热量');
    const preset = workoutOptions[workoutIndex];
    const entry = { typeId: preset.typeId, name: preset.typeId === 'custom' ? workoutName.trim() || '自定义运动' : preset.name,
      id: model.id(), date: this.date, minutes: Number(minutes), met: preset.met || 0,
      caloriesBurned: workoutBurn, createdAt: new Date().toISOString() };
    if (this.commit({ workouts: [entry, ...this.records.workouts] })) {
      this.closeSheet();
      this.notify('已记录运动 · ' + workoutBurn + ' kcal');
    }
  },
  deleteWorkout(event) {
    if (this.commit({ workouts: this.records.workouts.filter((item) => item.id !== dataset(event).id) })) this.notify('已删除运动记录');
  },
  restDay() {
    if (!this.data.day.workouts.length) return;
    const date = this.date;
    wx.showModal({ title: '设为休息日', content: '将删除所选日期的所有运动记录。', confirmText: '设为休息',
      success: ({ confirm }) => {
        if (confirm && this.commit({ workouts: this.records.workouts.filter((item) => item.date !== date) })) this.notify('已设为休息日');
      } });
  },

  patchProfile(patch, extra) {
    const profile = { ...this.records.profile, ...patch, updatedAt: new Date().toISOString() };
    return model.validProfile(profile) && this.commit({ profile }, extra);
  },
  toggleExercise(event) {
    if (!this.patchProfile({ includeExerciseInBudget: value(event) })) this.refresh();
  },
  profileChoice(event) {
    const { key, selected } = dataset(event);
    this.patchProfile({ [key]: selected });
  },
  profileActivity(event) { this.patchProfile({ activityLevel: activities[Number(value(event))] }); },
  profileNumber(event) {
    const key = dataset(event).key;
    const number = Number(value(event));
    const patch = { [key]: key === 'age' ? Math.round(number) : number };
    if (!model.validProfile({ ...this.records.profile, ...patch })) {
      this.setData({ ['profile.' + key]: value(event) }, () => this.refresh());
      this.notify('请输入有效的身高、体重或年龄');
    } else if (!this.patchProfile(patch)) {
      this.refresh();
    }
  },
  toggleScience() { this.setData({ scienceOpen: !this.data.scienceOpen }); },
  clearToday() {
    wx.showModal({ title: '清空今日饮食记录', content: '此操作会删除今天的所有饮食记录。', confirmText: '清空',
      confirmColor: '#b91c1c', success: ({ confirm }) => {
        if (confirm && this.commit({ logs: this.records.logs.filter((entry) => entry.date !== getTodayDateStr()) })) this.notify('已清空今日饮食记录');
      } });
  },

  chooseProvider(event) {
    const provider = providers[Number(value(event))];
    const preset = PROVIDER_PRESETS[provider];
    this.setData({ aiSettings: { ...this.data.aiSettings, provider, apiKey: '',
      model: preset.defaultModel, baseUrl: preset.defaultBaseUrl }, providerMeta: preset });
  },
  aiSettingInput(event) { this.setData({ ['aiSettings.' + dataset(event).key]: value(event) }); },
  toggleKey() { this.setData({ showKey: !this.data.showKey }); },
  saveAISettings() {
    const draft = this.data.aiSettings;
    if (!model.validAI(draft)) return this.notify('请输入有效的 HTTPS API Base URL');
    const next = { ...draft, apiKey: draft.apiKey.trim(), baseUrl: draft.baseUrl.trim(), model: draft.model.trim() };
    try {
      model.saveAI(next);
      this.settings = next;
      this.setData({ aiSettings: next });
      this.notify('AI 配置已保存');
    } catch {
      this.notify('无法保存 AI 设置');
    }
  },

  weightField(event) { this.setData({ [dataset(event).key]: value(event) }); },
  toggleTarget() { this.setData({ editingTarget: !this.data.editingTarget }); },
  saveTargetWeight() {
    const targetWeightKg = model.round(Number(this.data.targetInput));
    if (!model.validNumber(targetWeightKg, 30, 250)) return this.notify('目标体重需为 30–250 kg');
    if (this.patchProfile({ targetWeightKg }, { editingTarget: false })) this.notify('已更新目标体重');
  },
  saveWeight() {
    const date = getTodayDateStr();
    const weightKg = model.round(Number(this.data.weightInput));
    if (!model.validNumber(weightKg, 30, 250)) return this.notify('体重需为 30–250 kg');
    const weights = [...this.records.weights.filter((item) => item.date !== date), { date, weightKg }];
    const profile = { ...this.records.profile, weightKg, updatedAt: new Date().toISOString() };
    if (this.commit({ weights, profile })) this.notify('体重已记录，营养目标已更新');
  },
  drawWeights() {
    const weights = this.data.trends.recentWeights;
    if (weights.length < 2) return;
    this.createSelectorQuery().select('#weight-chart').boundingClientRect((size) => {
      if (!size || this.data.tab !== 'trends') return;
      const ctx = wx.createCanvasContext('weights', this);
      const min = Math.min(...weights.map((item) => item.weightKg)) - 0.8;
      const max = Math.max(...weights.map((item) => item.weightKg)) + 0.8;
      const points = weights.map((item, index) => ({
        x: 12 + index * (size.width - 24) / (weights.length - 1),
        y: 12 + (max - item.weightKg) * (size.height - 24) / (max - min),
      }));
      ctx.setStrokeStyle('#059669');
      ctx.setLineWidth(2);
      ctx.beginPath();
      points.forEach(({ x, y }, index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.stroke();
      ctx.setFillStyle('#059669');
      points.forEach(({ x, y }) => {
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.draw();
    }).exec();
  },
});
