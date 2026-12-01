import type {
  AIProvider,
  AISettings,
  DiningContext,
  RecognitionResult,
  RecognizedFoodItem,
} from '../types';
import type { CompressedImage } from '../utils/image';

export const PROVIDER_PRESETS: Record<
  AIProvider,
  {
    label: string;
    defaultModel: string;
    defaultBaseUrl: string;
    keyPlaceholder: string;
    helpText: string;
    supportsVisionNote?: string;
  }
> = {
  deepseek: {
    label: 'DeepSeek',
    defaultModel: 'deepseek-chat',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    keyPlaceholder: 'sk-...',
    helpText:
      '官方 deepseek-chat 非常适合「AI 文字描述算热量」（国内直连、便宜好用）；若需拍照识图，可将 Base URL 改为硅基流动 https://api.siliconflow.cn/v1 并填 deepseek-ai/deepseek-vl2',
  },
  gemini: {
    label: 'Google Gemini',
    defaultModel: 'gemini-2.5-flash',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com',
    keyPlaceholder: 'AIzaSy...',
    helpText: '支持拍照识图与文字估算，中文食物识别准确，可在 Google AI Studio 获取 Key',
  },
  zhipu: {
    label: '智谱 GLM-4V',
    defaultModel: 'glm-4v-flash',
    defaultBaseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    keyPlaceholder: '智谱 API Key',
    helpText: '国内直连稳定，支持拍照识图与文字估算，glm-4v-flash 性价比高',
  },
  qwen: {
    label: '通义千问 Qwen-VL',
    defaultModel: 'qwen-vl-plus',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    keyPlaceholder: 'sk-...',
    helpText: '阿里云百炼兼容模式，国内直连，支持中餐拍照识图与文字估算',
  },
  'openai-compatible': {
    label: '自定义 OpenAI 兼容',
    defaultModel: 'gpt-4o-mini',
    defaultBaseUrl: 'https://api.openai.com/v1',
    keyPlaceholder: 'sk-...',
    helpText: '支持 OpenAI、OpenRouter、硅基流动、豆包等任意兼容 /chat/completions 的模型',
  },
};

function buildSystemPrompt(ctx?: DiningContext): string {
  const diners = Math.max(1, ctx?.dinersCount || 1);
  const remKcal = Math.max(0, Math.round(ctx?.remainingCalories ?? 600));
  const remProtein = Math.max(0, Math.round(ctx?.remainingProtein ?? 40));
  const goalLabel = ctx?.goalLabel || '减脂';

  const diningRule =
    diners > 1
      ? `用户当前是【${diners}人聚餐/拼桌】，照片或描述可能是整桌共享菜品。请先估算每一道菜的【整盘/整份】重量与热量，然后 items 中直接返回【单人平均份量（即整份 ÷ ${diners}）】的克重和热量！同时必须在 diningAdvice 中结合用户剩余预算（还可摄入 ${remKcal} kcal、还差 ${remProtein}g 蛋白、目标「${goalLabel}」），具体告诉用户：这桌菜里哪几道可以多吃（高蛋白/低卡）、哪几道最多夹几口、主食吃多少刚好不超标。`
      : `用户当前是【一人食】。但如果照片明显是一大桌多人聚餐菜品，请将 isSharedTable 设为 true 并在 diningAdvice 里提醒用户点击「聚餐人数」分摊；同时结合用户剩余预算（还可摄入 ${remKcal} kcal、还差 ${remProtein}g 蛋白、目标「${goalLabel}」），给出“这顿自己建议吃多少”的具体建议。`;

  return `你是一位严谨的中国注册营养师与食物热量估算专家。请严格只根据用户当前提供的食物照片或文字描述，逐一识别/拆分真实出现的食物、菜品与饮品，并结合《中国食物成分表》估算重量（克）、热量（千卡 kcal）和三大营养素（蛋白质、碳水化合物、脂肪，单位克）。

【当前用餐场景与预算】
${diningRule}

请严格只返回一个纯 JSON 对象（不要输出任何 Markdown 标记或额外解释），字段结构如下：
{
  "isSharedTable": ${diners > 1 ? 'true' : 'false'},
  "summary": "一句话简短营养点评",
  "diningAdvice": "结合用户今日剩余 ${remKcal} kcal 与 ${remProtein}g 蛋白的具体进食分配建议",
  "items": [
    {
      "name": "<实际食物中文名称>",
      "estimatedGrams": 0,
      "calories": 0,
      "protein": 0,
      "carbs": 0,
      "fat": 0,
      "confidence": "high"
    }
  ]
}

【营养成分表 / 配料表精准计算规则（非常重要！）】
如果图片或文字包含食品包装的【营养成分表】或【配料表】：
1. **严防千焦(kJ)与千卡(kcal)混淆**：中国食品营养成分表几乎全部使用「千焦 (kJ)」，必须严格换算：千卡(kcal) = 千焦(kJ) ÷ 4.184（例如 1674 kJ = 400 kcal）！绝对不可把 kJ 数值直接填进 calories！
2. **严防基准单位混淆**：仔细看表头是「每100克(g) / 每100毫升(mL)」还是「每份(如30g)」。如果能看到包装净含量（如净含量 65g / 250mL），请按净含量换算出【整包/整瓶】的总热量与三大营养素，并把 estimatedGrams 设为净含量；如果没看到净含量，就按表头基准（如 100g 或每份克重）精准输出。
3. **透明展示换算过程**：在 summary 中写清楚换算公式（例如：“表头 1850 kJ/100g ÷ 4.184 = 442 kcal/100g，按净含量 50g 计算 = 221 kcal”），并顺便点评配料表中的高糖/反式脂肪/代可可脂/高钠风险。

【严格准确性要求】
1. 严禁臆造或编造图片/文字中未出现的食物；只列出实际看到或用户提到的食物。
2. calories、protein、carbs、fat 必须是按 estimatedGrams 实际克重换算后的总数值（绝对不要直接填每 100g 的数值，除非 estimatedGrams 本身就是 100！）。
3. 能量必须与三大营养素自洽：calories（单位 kcal）应约等于 protein×4 + carbs×4 + fat×9（误差不超过 15%）。
4. estimatedGrams、calories、protein、carbs、fat 必须是纯数字，不要带 "g"、"kcal"、"kJ" 等单位。
5. 如果内容与食物无关，items 返回空数组，并在 summary 中温和提示。`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 45000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, cache: 'no-store', signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('AI 响应超时（45秒），请检查网络连接或稍后重试');
    }
    throw new Error('网络请求失败，请检查网络或 API Base URL 是否可访问');
  } finally {
    clearTimeout(timer);
  }
}

function extractJsonObject(text: string): {
  summary?: string;
  diningAdvice?: string;
  isSharedTable?: boolean;
  items?: unknown[];
} {
  // Strip <think>...</think> reasoning blocks (e.g. DeepSeek-R1 / Qwen-QwQ)
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const tryParse = (str: string) => {
    // Remove accidental trailing commas before } or ]
    const sanitized = str.replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(sanitized);
  };

  try {
    return tryParse(cleaned);
  } catch {
    const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch) {
      return tryParse(fenceMatch[1].trim());
    }
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return tryParse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('AI 返回内容不是有效的 JSON 格式，请重试');
  }
}

function parseSafeNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const match = val.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
    if (match) {
      const parsed = Number(match[0]);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return fallback;
}

function normalizeItems(rawItems: unknown[]): RecognizedFoodItem[] {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const estimatedGrams = Math.max(1, Math.round(parseSafeNumber(item.estimatedGrams, 100)));
      const protein = Math.max(0, Math.round(parseSafeNumber(item.protein, 0) * 10) / 10);
      const carbs = Math.max(0, Math.round(parseSafeNumber(item.carbs, 0) * 10) / 10);
      const fat = Math.max(0, Math.round(parseSafeNumber(item.fat, 0) * 10) / 10);
      let calories = Math.max(0, Math.round(parseSafeNumber(item.calories, 0)));

      // Atwater consistency check:
      // 1) If model returned 0 calories but non-zero macros, compute from macros.
      // 2) If model mistakenly output kJ instead of kcal (~4.184x macroKcal), auto-convert kJ -> kcal!
      const macroKcal = Math.round(protein * 4 + carbs * 4 + fat * 9);
      if (calories === 0 && macroKcal > 0) {
        calories = macroKcal;
      } else if (macroKcal >= 30 && calories > macroKcal * 3.4 && calories < macroKcal * 4.9) {
        calories = Math.round(calories / 4.184);
      }

      return {
        name: String(item.name || '未命名食物').trim(),
        estimatedGrams,
        calories,
        protein,
        carbs,
        fat,
        confidence:
          item.confidence === 'high' || item.confidence === 'medium' || item.confidence === 'low'
            ? item.confidence
            : 'medium',
      };
    });
}

async function recognizeWithGemini(
  image: CompressedImage,
  settings: AISettings,
  ctx?: DiningContext
): Promise<RecognitionResult> {
  const model = settings.model.trim() || PROVIDER_PRESETS.gemini.defaultModel;
  const baseUrl = (settings.baseUrl.trim() || PROVIDER_PRESETS.gemini.defaultBaseUrl).replace(
    /\/+$/,
    ''
  );
  const url = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;

  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: buildSystemPrompt(ctx) },
            {
              inline_data: {
                mime_type: image.mimeType,
                data: image.apiBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Gemini API 请求失败 (${res.status})：${errText.slice(0, 180) || res.statusText}`
    );
  }

  const data = await res.json();
  const contentText: string =
    data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') ||
    '';
  if (!contentText) {
    throw new Error('Gemini 未返回识别结果，请换一张清晰的美食照片重试');
  }

  const parsed = extractJsonObject(contentText);
  return {
    items: normalizeItems(parsed.items || []),
    summary: String(parsed.summary || '已完成 AI 食物热量估算，你可以按实际份量微调后再记录。'),
    diningAdvice: parsed.diningAdvice ? String(parsed.diningAdvice) : undefined,
    isSharedTable: Boolean(parsed.isSharedTable),
    isDemo: false,
    providerLabel: `Gemini (${model})`,
  };
}

async function recognizeWithOpenAICompatible(
  image: CompressedImage,
  settings: AISettings,
  ctx?: DiningContext
): Promise<RecognitionResult> {
  const preset = PROVIDER_PRESETS[settings.provider];
  const model = settings.model.trim() || preset.defaultModel;
  const baseUrl = (settings.baseUrl.trim() || preset.defaultBaseUrl).replace(/\/+$/, '');
  const url = `${baseUrl}/chat/completions`;

  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: buildSystemPrompt(ctx) },
            {
              type: 'image_url',
              image_url: {
                url: image.apiDataUrl,
              },
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (settings.provider === 'deepseek' && model.includes('deepseek-chat')) {
      throw new Error(
        `官方 deepseek-chat 是纯文本模型，暂不支持直接传图。请切换到「✍️ AI 描述算热量」用 DeepSeek 文字估算，或在设置里将模型改为支持识图的 deepseek-ai/deepseek-vl2（如硅基流动接口）。`
      );
    }
    throw new Error(
      `${preset.label} 请求失败 (${res.status})：${errText.slice(0, 180) || res.statusText}`
    );
  }

  const data = await res.json();
  const rawContent = data?.choices?.[0]?.message?.content;
  const contentText =
    typeof rawContent === 'string'
      ? rawContent
      : Array.isArray(rawContent)
        ? rawContent.map((c: { text?: string }) => c.text || '').join('')
        : '';

  if (!contentText) {
    throw new Error(`${preset.label} 未返回有效内容，请检查模型是否支持图片输入`);
  }

  const parsed = extractJsonObject(contentText);
  return {
    items: normalizeItems(parsed.items || []),
    summary: String(parsed.summary || '已完成 AI 食物热量估算，你可以按实际份量微调后再记录。'),
    diningAdvice: parsed.diningAdvice ? String(parsed.diningAdvice) : undefined,
    isSharedTable: Boolean(parsed.isSharedTable),
    isDemo: false,
    providerLabel: `${preset.label} (${model})`,
  };
}

/**
 * Text-based AI nutrition estimation — works seamlessly with DeepSeek (deepseek-chat) and all other providers!
 */
export async function estimateFoodFromText(
  description: string,
  settings: AISettings,
  ctx?: DiningContext
): Promise<RecognitionResult> {
  const trimmed = description.trim();
  if (!trimmed) {
    throw new Error('请先输入你吃了什么，例如“一碗牛肉面加一个卤蛋”');
  }

  const diners = Math.max(1, ctx?.dinersCount || 1);
  const remKcal = Math.max(0, Math.round(ctx?.remainingCalories ?? 600));

  if (!settings.apiKey.trim()) {
    await new Promise((r) => setTimeout(r, 700));
    const factor = 1 / diners;
    const baseItems: RecognizedFoodItem[] =
      diners > 1
        ? [
            { name: '白灼虾（人均份）', estimatedGrams: Math.round(360 * factor), calories: Math.round(335 * factor), protein: Math.round(74 * factor * 10) / 10, carbs: Math.round(3 * factor * 10) / 10, fat: Math.round(3 * factor * 10) / 10, confidence: 'medium' },
            { name: '红烧肉（人均份）', estimatedGrams: Math.round(300 * factor), calories: Math.round(1080 * factor), protein: Math.round(36 * factor * 10) / 10, carbs: Math.round(25 * factor * 10) / 10, fat: Math.round(93 * factor * 10) / 10, confidence: 'medium' },
            { name: '清炒西兰花（人均份）', estimatedGrams: Math.round(320 * factor), calories: Math.round(115 * factor), protein: Math.round(9.6 * factor * 10) / 10, carbs: Math.round(16.6 * factor * 10) / 10, fat: Math.round(1.9 * factor * 10) / 10, confidence: 'medium' },
            { name: '白米饭', estimatedGrams: 150, calories: 174, protein: 3.9, carbs: 38.9, fat: 0.5, confidence: 'medium' },
          ]
        : [
            { name: '白米饭', estimatedGrams: 150, calories: 174, protein: 3.9, carbs: 38.9, fat: 0.5, confidence: 'medium' },
            { name: '卤牛肉', estimatedGrams: 100, calories: 145, protein: 26.0, carbs: 1.0, fat: 4.0, confidence: 'medium' },
            { name: '水煮鸡蛋', estimatedGrams: 55, calories: 79, protein: 7.3, carbs: 0.6, fat: 5.2, confidence: 'medium' },
          ];

    return {
      isDemo: true,
      isSharedTable: diners > 1,
      providerLabel: '演示模式（填入 DeepSeek Key 即可开启真实估算）',
      summary: `当前为演示拆分结果。在「设置」填入 DeepSeek API Key 后，即可精准识别整桌菜品与个人份额。`,
      diningAdvice:
        diners > 1
          ? `已按 ${diners} 人聚餐自动分摊人均份量。你今日还剩 ${remKcal} kcal：建议多吃白灼虾和西兰花，红烧肉浅尝 1-2 块（可点下方 0.25x 或直接点「按剩余预算自动推荐」）。`
          : `你今日还剩 ${remKcal} kcal，这顿搭配蛋白充足，可直接记录或微调每道菜份量。`,
      items: baseItems,
    };
  }

  const prompt = buildSystemPrompt(ctx);

  if (settings.provider === 'gemini') {
    const model = settings.model.trim() || PROVIDER_PRESETS.gemini.defaultModel;
    const baseUrl = (settings.baseUrl.trim() || PROVIDER_PRESETS.gemini.defaultBaseUrl).replace(
      /\/+$/,
      ''
    );
    const url = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;

    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: `${prompt}\n\n用户饮食描述：${trimmed}` }],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini 请求失败 (${res.status})：${errText.slice(0, 180) || res.statusText}`);
    }
    const data = await res.json();
    const contentText =
      data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') ||
      '';
    const parsed = extractJsonObject(contentText);
    return {
      items: normalizeItems(parsed.items || []),
      summary: String(parsed.summary || '已完成 AI 文字热量估算。'),
      diningAdvice: parsed.diningAdvice ? String(parsed.diningAdvice) : undefined,
      isSharedTable: Boolean(parsed.isSharedTable),
      isDemo: false,
      providerLabel: `Gemini (${model})`,
    };
  }

  const preset = PROVIDER_PRESETS[settings.provider];
  const model = settings.model.trim() || preset.defaultModel;
  const baseUrl = (settings.baseUrl.trim() || preset.defaultBaseUrl).replace(/\/+$/, '');
  const url = `${baseUrl}/chat/completions`;

  const isReasoner = model.toLowerCase().includes('reasoner');
  const payload: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: prompt },
      { role: 'user', content: `我这顿吃了（${diners}人用餐）：${trimmed}` },
    ],
  };
  if (!isReasoner) {
    payload.temperature = 0;
    if (settings.provider === 'deepseek') {
      payload.response_format = { type: 'json_object' };
    }
  }

  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey.trim()}`,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `${preset.label} 请求失败 (${res.status})：${errText.slice(0, 180) || res.statusText}`
    );
  }

  const data = await res.json();
  const contentText = String(data?.choices?.[0]?.message?.content || '');
  if (!contentText) {
    throw new Error(`${preset.label} 未返回有效结果，请重试`);
  }

  const parsed = extractJsonObject(contentText);
  return {
    items: normalizeItems(parsed.items || []),
    summary: String(parsed.summary || '已完成 AI 热量与营养估算。'),
    diningAdvice: parsed.diningAdvice ? String(parsed.diningAdvice) : undefined,
    isSharedTable: Boolean(parsed.isSharedTable),
    isDemo: false,
    providerLabel: `${preset.label} (${model})`,
  };
}

async function recognizeInDemoMode(
  fileName: string,
  ctx?: DiningContext
): Promise<RecognitionResult> {
  await new Promise((r) => setTimeout(r, 850));
  const diners = Math.max(1, ctx?.dinersCount || 1);
  const remKcal = Math.max(0, Math.round(ctx?.remainingCalories ?? 600));
  const factor = 1 / diners;

  if (diners > 1) {
    return {
      isDemo: true,
      isSharedTable: true,
      providerLabel: '演示模式（未配置 API Key）',
      summary: `当前为 ${diners} 人聚餐演示结果，已按人均 1/${diners} 折算每道菜热量。`,
      diningAdvice: `你今日还剩 ${remKcal} kcal：聚餐建议优先多吃白灼虾和清炒西兰花，高油菜（红烧肉）浅尝 1-2 块；也可直接点击下方「按剩余预算推荐我能吃多少」一键分配！`,
      items: [
        { name: '白灼虾', estimatedGrams: Math.round(360 * factor), calories: Math.round(335 * factor), protein: Math.round(74 * factor * 10) / 10, carbs: Math.round(3 * factor * 10) / 10, fat: Math.round(3 * factor * 10) / 10, confidence: 'medium' },
        { name: '红烧肉', estimatedGrams: Math.round(320 * factor), calories: Math.round(1152 * factor), protein: Math.round(38 * factor * 10) / 10, carbs: Math.round(27 * factor * 10) / 10, fat: Math.round(99 * factor * 10) / 10, confidence: 'medium' },
        { name: '清炒西兰花', estimatedGrams: Math.round(300 * factor), calories: Math.round(108 * factor), protein: Math.round(9 * factor * 10) / 10, carbs: Math.round(15.6 * factor * 10) / 10, fat: Math.round(1.8 * factor * 10) / 10, confidence: 'medium' },
        { name: '白米饭', estimatedGrams: 150, calories: 174, protein: 3.9, carbs: 38.9, fat: 0.5, confidence: 'medium' },
      ],
    };
  }

  const lower = fileName.toLowerCase();
  if (lower.includes('salad') || lower.includes('沙拉')) {
    return {
      isDemo: true,
      providerLabel: '演示模式（未配置 API Key）',
      summary: '当前为演示识别结果（配置 AI API Key 后即可真实识别任意食物照片）。这顿搭配高蛋白低脂，很适合减脂期！',
      diningAdvice: `你今日还剩 ${remKcal} kcal，这碗沙拉完全在预算内，可放心吃完。`,
      items: [
        { name: '香煎鸡胸肉', estimatedGrams: 150, calories: 200, protein: 36.9, carbs: 0.8, fat: 4.5, confidence: 'medium' },
        { name: '轻食蔬菜沙拉', estimatedGrams: 200, calories: 68, protein: 3.2, carbs: 8.5, fat: 2.4, confidence: 'medium' },
        { name: '水煮鸡蛋', estimatedGrams: 55, calories: 79, protein: 7.3, carbs: 0.6, fat: 5.2, confidence: 'medium' },
      ],
    };
  }

  return {
    isDemo: true,
    providerLabel: '演示模式（未配置 API Key）',
    summary:
      '当前为演示识别结果（前往「设置」填入 DeepSeek / Gemini / 智谱 / 通义千问 Key 即可开启真实 AI 估算）。',
    diningAdvice: `你今日还剩 ${remKcal} kcal，如果这是多人聚餐整桌菜，点上方「用餐人数」即可一键按人均分摊！`,
    items: [
      { name: '白米饭', estimatedGrams: 150, calories: 174, protein: 3.9, carbs: 38.9, fat: 0.5, confidence: 'medium' },
      { name: '香煎鸡胸肉', estimatedGrams: 140, calories: 186, protein: 34.4, carbs: 0.7, fat: 4.2, confidence: 'medium' },
      { name: '清炒西兰花', estimatedGrams: 150, calories: 54, protein: 4.5, carbs: 7.8, fat: 0.9, confidence: 'medium' },
    ],
  };
}

export async function recognizeFoodFromImage(
  image: CompressedImage,
  settings: AISettings,
  fileName = '',
  ctx?: DiningContext
): Promise<RecognitionResult> {
  if (!settings.apiKey.trim()) {
    return recognizeInDemoMode(fileName, ctx);
  }

  if (settings.provider === 'gemini') {
    return recognizeWithGemini(image, settings, ctx);
  }
  return recognizeWithOpenAICompatible(image, settings, ctx);
}
