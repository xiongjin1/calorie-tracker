const { GOAL_CONFIG, guessMealTypeByTime } = require('../../lib/nutrition');
const { PROVIDER_PRESETS, estimateFoodFromText, recognizeFoodFromImage } = require('../../lib/vision');
const { sum, round } = require('../../lib/model');
const { estimatePortion, toPortion, rescalePortion, fitBudget } = require('../../lib/portions');

const DATA_FIELDS = { aiError: '', supplementError: '', aiNotice: '' };
const scales = [0.25, 0.5, 0.75, 1, 1.5, 2].map((factor, i) => ({
  factor, solo: ['尝几口', '吃一半', '大半份', '全吃完', '一份半', '双倍'][i],
  shared: ['尝两口', '少吃点', '大半份', '正常夹', '多夹一点', '主吃这道'][i],
}));
const examples = [
  '聚餐整桌：白灼虾、红烧肉、清炒西兰花、米饭',
  '两个水煮蛋 + 一杯 250 mL 纯牛奶 + 两片全麦面包',
  '一碗兰州牛肉拉面加一个卤蛋',
];

function call(api, options) {
  return new Promise((resolve, reject) => api({ ...options, success: resolve, fail: reject }));
}

async function compress(path, info, side, quality) {
  const widthDominant = info.width >= info.height;
  const options = { src: path, quality };
  if (Math.max(info.width, info.height) > side) {
    options[widthDominant ? 'compressedWidth' : 'compressedHeight'] = side;
  }
  const { tempFilePath } = await call(wx.compressImage, options);
  return tempFilePath;
}

function mimeType(data) {
  if (data.startsWith('iVBOR')) return 'image/png';
  if (data.startsWith('UklGR')) return 'image/webp';
  if (data.startsWith('/9j/')) return 'image/jpeg';
  throw new Error('请使用 JPG、PNG 或 WebP 图片');
}

module.exports = {
  openAI(event) {
    const settings = this.settings;
    const model = settings.model || PROVIDER_PRESETS[settings.provider].defaultModel;
    const textOnly = settings.provider === 'deepseek' && /deepseek-(chat|reasoner)/.test(model);
    this.analysisToken = null;
    this.photoThumb = '';
    this.openSheet('ai', { ...DATA_FIELDS,
      sheetMeal: event.currentTarget.dataset.meal || guessMealTypeByTime(),
      aiMode: textOnly ? 'text' : 'photo', aiTextOnly: textOnly, aiReady: Boolean(settings.apiKey),
      aiLabel: PROVIDER_PRESETS[settings.provider].label + ' · ' + model,
      examples, scales, dinerOptions: [1, 2, 3, 4, 6, 8], diners: 1, aiBusy: '',
      aiText: '', supplement: '', pickedImage: '', aiResult: null,
      aiItems: [], aiKcal: 0, aiProtein: 0, remainingCalories: Math.max(0, this.data.day.difference),
    });
  },

  changeAIMode(event) {
    const mode = event.currentTarget.dataset.mode;
    if (this.data.aiBusy || mode === this.data.aiMode) return;
    this.photoThumb = '';
    this.setAIItems([], { ...DATA_FIELDS, aiMode: mode, aiResult: null, pickedImage: '', supplement: '' });
  },

  aiInput(event) { this.setData({ [event.currentTarget.dataset.key]: event.detail.value }); },
  aiExample(event) { this.setData({ aiText: examples[Number(event.currentTarget.dataset.index)] }); },

  selectDiners(event) {
    if (this.data.aiBusy) return;
    const diners = Number(event.currentTarget.dataset.diners);
    if (diners === this.data.diners) return;
    const items = this.data.aiItems.map((item) => rescalePortion(item, diners));
    this.setAIItems(items, { diners, aiNotice: items.length ? '已按 ' + diners + ' 人重新折算份量' : '' });
  },

  setAIItems(aiItems, extra = {}) {
    this.setData({ ...extra, aiItems, aiKcal: sum(aiItems, 'calories'), aiProtein: round(sum(aiItems, 'protein')) });
  },

  editAIItem(event) {
    const index = Number(event.currentTarget.dataset.index);
    const key = event.currentTarget.dataset.key;
    const items = this.data.aiItems.slice();
    const item = items[index];
    if (!item) return;
    if (key === 'name') {
      items[index] = { ...item, name: event.detail.value };
    } else if (key === 'grams') {
      const input = event.detail.value.replace(/\D/g, '').slice(0, 4);
      const grams = Math.min(5000, Number(input));
      items[index] = grams ? estimatePortion(item, grams / item.base.estimatedGrams, grams) : { ...item, gramsInput: input };
    } else {
      items[index] = estimatePortion(item, Number(event.currentTarget.dataset.factor));
    }
    this.setAIItems(items, { aiNotice: '' });
  },

  finishAIGrams(event) {
    const index = Number(event.currentTarget.dataset.index);
    const item = this.data.aiItems[index];
    if (item) this.setData({ ['aiItems[' + index + '].gramsInput']: String(item.estimatedGrams) });
  },

  deleteAIItem(event) {
    const index = Number(event.currentTarget.dataset.index);
    this.setAIItems(this.data.aiItems.filter((_, current) => current !== index), { aiNotice: '' });
  },

  fitAI() {
    const { aiItems, remainingCalories } = this.data;
    const items = fitBudget(aiItems, remainingCalories);
    const calories = sum(items, 'calories');
    const aiNotice = remainingCalories <= 50 ? '剩余预算不足 50 kcal，请按实际情况手动调整份量。' :
      calories > remainingCalories ? '已缩减份量至 ' + calories + ' kcal。仍超出预算，可继续调整或移除菜品。' :
      '当前份量合计 ' + calories + ' kcal，在剩余 ' + remainingCalories + ' kcal 预算内。';
    this.setAIItems(items, { aiNotice });
  },

  analysisContext(supplement) {
    return {
      dinersCount: this.data.diners,
      remainingCalories: Math.max(0, this.data.remainingCalories - (supplement ? this.data.aiKcal : 0)),
      remainingProtein: Math.max(0, round(this.data.day.remainingProtein - (supplement ? this.data.aiProtein : 0))),
      goalLabel: GOAL_CONFIG[this.records.profile.goal].label,
    };
  },

  async runAnalysis(mode, action) {
    if (this.data.aiBusy || !this.data.aiReady) return;
    const token = {};
    this.analysisToken = token;
    const current = () => this.analysisToken === token && this.data.sheet === 'ai';
    const supplement = mode === 'supplement';
    this.setData({ aiBusy: mode, [supplement ? 'supplementError' : 'aiError']: '' });
    const context = this.analysisContext(supplement);
    try {
      const result = await action(context, current);
      if (!current() || !result) return;
      const items = result.items.map((item) => toPortion(item, context.dinersCount));
      if (supplement) {
        if (!items.length) return this.setData({ supplementError: result.summary || '补充描述里没有识别到食物' });
        this.setAIItems([...this.data.aiItems, ...items], { supplement: '', aiNotice: '已补充 ' + items.length + ' 项食物' });
      } else {
        this.setAIItems(items, { aiResult: result, aiNotice: '', supplement: '', supplementError: '' });
      }
    } catch (error) {
      if (current() && !/cancel/i.test(error.errMsg || '')) {
        const message = error.message || (mode === 'photo' ? '无法读取照片。请检查相机、相册权限后重试。' : 'AI 请求失败，请重试');
        this.setData({ [supplement ? 'supplementError' : 'aiError']: message });
      }
    } finally {
      if (current()) this.setData({ aiBusy: '' });
    }
  },

  chooseAIPhoto(event) {
    if (this.data.aiTextOnly) return;
    const sourceType = event.currentTarget.dataset.source;
    return this.runAnalysis('photo', async (context, current) => {
      const { tempFiles } = await call(wx.chooseMedia, { count: 1, mediaType: ['image'], sourceType: [sourceType] });
      if (!current()) return null;
      const path = tempFiles[0].tempFilePath;
      this.photoThumb = '';
      this.setAIItems([], { pickedImage: path, aiResult: null, aiNotice: '' });
      const info = await call(wx.getImageInfo, { src: path });
      const [imagePath, thumbPath] = await Promise.all([compress(path, info, 1536, 88), compress(path, info, 160, 65)]);
      const fs = wx.getFileSystemManager();
      const apiBase64 = fs.readFileSync(imagePath, 'base64');
      const thumbBase64 = fs.readFileSync(thumbPath, 'base64');
      if (!current()) return null;
      this.photoThumb = 'data:' + mimeType(thumbBase64) + ';base64,' + thumbBase64;
      const mime = mimeType(apiBase64);
      return recognizeFoodFromImage({ mimeType: mime, apiBase64, apiDataUrl: 'data:' + mime + ';base64,' + apiBase64 },
        this.settings, '', context);
    });
  },

  estimateAIText() {
    const { aiText, aiBusy } = this.data;
    if (aiBusy || !aiText.trim()) return;
    this.setAIItems([], { aiResult: null, aiNotice: '' });
    return this.runAnalysis('text', (context) => estimateFoodFromText(aiText, this.settings, context));
  },

  supplementAI() {
    const { supplement } = this.data;
    if (supplement.trim()) return this.runAnalysis('supplement', (context) => estimateFoodFromText(supplement, this.settings, context));
  },

  saveAIItems() {
    const { aiItems, aiBusy, aiMode, sheetMeal } = this.data;
    if (aiBusy || !aiItems.length) return;
    const items = aiItems.map((item, index) => {
      const { name, estimatedGrams, calories, protein, carbs, fat } = item;
      const entry = { name: name.trim() || '识别食物', grams: estimatedGrams, calories, protein, carbs, fat };
      if (!index && aiMode === 'photo' && this.photoThumb) entry.imageThumb = this.photoThumb;
      return entry;
    });
    if (this.addEntries(items, 'ai-photo', sheetMeal)) this.closeSheet();
  },
};
