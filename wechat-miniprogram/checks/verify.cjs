const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const nutrition = require('../miniprogram/lib/nutrition');
const { FOOD_DATABASE } = require('../miniprogram/lib/foodDatabase');
const model = require('../miniprogram/lib/model');
const vision = require('../miniprogram/lib/vision');
const { fitBudget, toPortion, rescalePortion } = require('../miniprogram/lib/portions');

const event = (dataset = {}, value) => ({ currentTarget: { dataset }, detail: { value } });
const storage = new Map();
const requests = [];
const apiFood = { name: '鸡蛋', estimatedGrams: 100, calories: 1674, protein: 10, carbs: 60, fat: 13 };
const reply = JSON.stringify({ items: [apiFood], summary: '识别完成' });
let confirmation;
let failStorage = false;

global.wx = {
  getStorageSync: (key) => storage.get(key),
  setStorageSync(key, value) {
    if (failStorage) throw new Error('storage full');
    storage.set(key, structuredClone(value));
  },
  showToast() {}, pageScrollTo() {},
  showModal({ success }) { success({ confirm: true }); },
  canIUse() { return false; },
  showActionSheet({ success }) { success({ tapIndex: 0 }); },
  setClipboardData({ data }) { confirmation = JSON.parse(data); },
  request(options) {
    requests.push(options);
    const data = options.url.includes('generateContent')
      ? { candidates: [{ content: { parts: [{ text: reply }] } }] }
      : { choices: [{ message: { content: reply } }] };
    options.success({ statusCode: 200, data });
  },
};

let definition;
global.Page = (page) => { definition = page; };
require('../miniprogram/pages/index/index');
const page = {
  ...definition, data: structuredClone(definition.data),
  setData(patch, callback) {
    for (const [key, value] of Object.entries(patch)) {
      const keys = key.replace(/\[(\d+)\]/g, '.$1').split('.');
      const target = keys.slice(0, -1).reduce((object, part) => object[part], this.data);
      target[keys.at(-1)] = structuredClone(value);
    }
    callback?.();
  },
};

async function verify() {
  const root = path.join(__dirname, '..', 'miniprogram');
  const templates = fs.readdirSync(path.join(root, 'pages/index')).filter((file) => file.endsWith('.wxml'));
  for (const template of templates) {
    const text = fs.readFileSync(path.join(root, 'pages/index', template), 'utf8');
    for (const [, handler] of text.matchAll(/\b(?:bind|catch)\w+="([A-Za-z]\w*)"/g)) {
      assert.equal(typeof definition[handler], 'function', template + ':' + handler);
    }
  }

  const webNutrition = require('../../src/utils/nutrition.ts');
  const webFood = require('../../src/data/foodDatabase.ts');
  assert.deepEqual(FOOD_DATABASE, webFood.FOOD_DATABASE);
  for (const gender of ['male', 'female']) {
    for (const activityLevel of Object.keys(nutrition.ACTIVITY_CONFIG)) {
      for (const goal of Object.keys(nutrition.GOAL_CONFIG)) {
        for (const weightKg of [45, 65, 105]) {
          const profile = { ...nutrition.DEFAULT_PROFILE, gender, activityLevel, goal, weightKg };
          assert.deepEqual(nutrition.calculateNutritionTargets(profile), webNutrition.calculateNutritionTargets(profile));
        }
      }
    }
  }
  for (const { met, defaultMinutes } of nutrition.WORKOUT_PRESETS) {
    assert.equal(nutrition.calculateWorkoutBurn(met, 65, defaultMinutes), webNutrition.calculateWorkoutBurn(met, 65, defaultMinutes));
  }

  page.onLoad();
  page.openFood(event({ meal: 'breakfast' }));
  page.foodQuery(event({}, '米饭'));
  assert(page.data.foods.some((food) => food.id === 'rice'));
  page.pickFood(event({ id: 'rice' }));
  page.foodGrams(event({}, '150'));
  page.saveFood();
  const rice = page.records.logs[0];
  assert.equal(rice.mealType, 'breakfast');
  assert.equal(rice.calories, Math.round(FOOD_DATABASE.find(({ id }) => id === 'rice').caloriesPer100g * 1.5));
  page.toggleFavorite(event({ id: rice.id }));
  page.addFavorite(event({ id: page.records.favorites[0].id }));
  assert.equal(page.records.logs.length, 2);

  page.openFood(event({ meal: 'snack' }));
  page.customField(event({ key: 'name' }, '无糖酸奶'));
  page.customField(event({ key: 'calories' }, '60'));
  page.saveCustom();
  assert.equal(page.records.logs[0].calories, 60);
  page.addCombo(event({ index: 0 }));
  assert.equal(page.records.logs.length, 6);
  page.deleteLog(event({ id: page.records.logs[0].id }));
  assert.equal(page.records.logs.length, 5);

  page.adjustWater(event({ delta: 500 }));
  page.openWorkout();
  page.saveWorkout();
  assert.equal(page.data.day.water, 500);
  assert.equal(page.data.day.waterTarget, page.data.targets.waterMl + 500);
  assert.equal(page.data.day.calorieTarget, page.data.targets.calories + page.data.day.burned);
  page.toggleExercise(event({}, false));
  assert.equal(page.data.day.calorieTarget, page.data.targets.calories);
  page.restDay();
  assert.equal(page.records.workouts.length, 0);

  const date = page.date;
  const yesterday = nutrition.getDateOffsetStr(date, -1);
  page.setDate(yesterday);
  page.addEntries([rice], 'database', 'lunch');
  page.setDate(date);
  page.copyYesterday();
  const copied = page.records.logs[0];
  assert.notEqual(copied.id, rice.id);
  assert.equal(copied.date, date);
  assert.equal(copied.mealType, 'lunch');

  page.switchTab('trends');
  page.weightField(event({ key: 'weightInput' }, '64.4'));
  page.saveWeight();
  assert.equal(page.records.profile.weightKg, 64.4);
  assert.equal(page.data.trends.currentWeight, 64.4);
  page.weightField(event({ key: 'targetInput' }, '62.5'));
  page.saveTargetWeight();
  assert.equal(page.data.trends.toGoal, 1.9);
  assert(page.data.trends.recorded >= 2);

  page.exportBackup();
  assert.equal(confirmation.version, 2);
  assert.equal(confirmation.logs.length, page.records.logs.length);
  assert(!('aiSettings' in confirmation));
  assert.throws(() => model.restoreBackup(JSON.stringify({ profile: { goal: 'bad' } }), page.records));
  const prior = page.records;
  failStorage = true;
  page.adjustWater(event({ delta: 250 }));
  assert.equal(page.records, prior);
  failStorage = false;
  page.clearToday();
  assert(!page.records.logs.some((item) => item.date === date));
  page.confirmBackup(JSON.stringify(confirmation));
  assert.equal(page.records.logs.length, confirmation.logs.length);

  page.goSettings();
  page.aiSettingInput(event({ key: 'apiKey' }, 'test-key'));
  page.saveAISettings();
  page.openAI(event({ meal: 'dinner' }));
  page.aiInput(event({ key: 'aiText' }, '两颗鸡蛋'));
  await page.estimateAIText();
  assert.equal(page.data.aiMode, 'text');
  assert.equal(page.data.aiKcal, 400);
  assert.equal(requests.at(-1).header.Authorization, 'Bearer test-key');
  page.selectDiners(event({ diners: 2 }));
  assert.equal(page.data.aiKcal, 200);
  page.editAIItem(event({ index: 0, key: 'grams' }, '25'));
  assert.equal(page.data.aiKcal, 100);
  page.aiInput(event({ key: 'supplement' }, '还有豆浆'));
  await page.supplementAI();
  assert.equal(page.data.aiItems.length, 2);
  page.saveAIItems();
  assert.equal(page.records.logs[0].source, 'ai-photo');
  assert.equal(page.records.logs[0].mealType, 'dinner');

  const context = { dinersCount: 1, remainingCalories: 500, remainingProtein: 20, goalLabel: '减脂' };
  const gemini = { provider: 'gemini', apiKey: 'test-gemini', model: '', baseUrl: '' };
  const image = { mimeType: 'image/jpeg', apiBase64: 'fake-fixture', apiDataUrl: 'data:image/jpeg;base64,fake-fixture' };
  await vision.recognizeFoodFromImage(image, gemini, '', context);
  const google = requests.at(-1);
  assert.equal(google.header['x-goog-api-key'], 'test-gemini');
  assert(!google.url.includes('test-gemini'));
  assert.equal(google.data.contents[0].parts[1].inline_data.data, 'fake-fixture');
  await vision.recognizeFoodFromImage(image, { ...gemini, provider: 'qwen' }, '', context);
  assert.equal(requests.at(-1).data.messages[0].content[1].image_url.url, image.apiDataUrl);

  const dense = toPortion({ ...apiFood, calories: 300, protein: 30 }, 1);
  const low = toPortion({ ...apiFood, calories: 300, protein: 5 }, 1);
  assert.equal(rescalePortion(rescalePortion(dense, 3), 1).calories, 300);
  const [moreProtein, lessProtein] = fitBudget([dense, low], 400);
  assert(moreProtein.multiplier >= lessProtein.multiplier);
  assert(moreProtein.calories + lessProtein.calories <= 400);
  assert.deepEqual(model.loadData().logs, page.records.logs);
  console.log('通过：页面事件、网页公式与食物库对照、记录与统计、备份恢复、AI 请求和份量调整');
}

verify().catch((error) => { console.error(error); process.exitCode = 1; });
