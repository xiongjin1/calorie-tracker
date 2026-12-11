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

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  errorPrefix: string,
  externalSignal?: AbortSignal,
  timeoutMs = 40000
): Promise<any> {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      throw new Error('已取消本次识别');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const rawText = await res.text();
    if (!res.ok) {
      return { __httpError: true, status: res.status, statusText: res.statusText, rawText };
    }
    try {
      return JSON.parse(rawText);
    } catch {
      throw new Error(`${errorPrefix}返回了非 JSON 数据，请稍后重试`);
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (timedOut) {
        throw new Error('AI 响应超时（40秒），可能是图片较大或模型繁忙，请重试或换用文字估算');
      }
      throw new Error('已取消本次识别');
    }
    if (err instanceof Error && err.message.startsWith(errorPrefix)) {
      throw err;
    }
    throw new Error('网络请求失败，请检查网络连接或 API Base URL 是否正确');
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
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
  ctx?: DiningContext,
  signal?: AbortSignal
): Promise<RecognitionResult> {
  const model = settings.model.trim() || PROVIDER_PRESETS.gemini.defaultModel;
  const baseUrl = (settings.baseUrl.trim() || PROVIDER_PRESETS.gemini.defaultBaseUrl).replace(
    /\/+$/,
    ''
  );
  const url = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;

  const data = await fetchJsonWithTimeout(
    url,
    {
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
          temperature: 0.15,
          maxOutputTokens: 1024,
          responseMimeType: 'application/json',
        },
      }),
    },
    'Gemini API ',
    signal
  );

  if (data?.__httpError) {
    throw new Error(
      `Gemini API 请求失败 (${data.status})：${String(data.rawText || '').slice(0, 180) || data.statusText}`
    );
  }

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
  ctx?: DiningContext,
  signal?: AbortSignal
): Promise<RecognitionResult> {
  const preset = PROVIDER_PRESETS[settings.provider];
  const model = settings.model.trim() || preset.defaultModel;
  const baseUrl = (settings.baseUrl.trim() || preset.defaultBaseUrl).replace(/\/+$/, '');
  const url = `${baseUrl}/chat/completions`;

  const data = await fetchJsonWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        // Use 0.15 + max_tokens cap to avoid greedy repetition loops on open-weight VL models (e.g. deepseek-vl2)
        temperature: 0.15,
        max_tokens: 1024,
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
    },
    `${preset.label} `,
    signal
  );

  if (data?.__httpError) {
    if (settings.provider === 'deepseek' && model.includes('deepseek-chat')) {
      throw new Error(
        `官方 deepseek-chat 是纯文本模型，暂不支持直接传图。请切换到「✍️ 文字描述 (DeepSeek)」用文字估算，或在设置里将模型改为支持识图的 deepseek-ai/deepseek-vl2（如硅基流动接口）。`
      );
    }
    throw new Error(
      `${preset.label} 请求失败 (${data.status})：${String(data.rawText || '').slice(0, 180) || data.statusText}`
    );
  }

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

  if (!settings.apiKey.trim()) {
    throw new Error('尚未配置 API Key，请先前往「设置 → AI 模型配置」填入 DeepSeek 或其他模型的 API Key');
  }

  const diners = Math.max(1, ctx?.dinersCount || 1);
  const prompt = buildSystemPrompt(ctx);

  if (settings.provider === 'gemini') {
    const model = settings.model.trim() || PROVIDER_PRESETS.gemini.defaultModel;
    const baseUrl = (settings.baseUrl.trim() || PROVIDER_PRESETS.gemini.defaultBaseUrl).replace(
      /\/+$/,
      ''
    );
    const url = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;

    const data = await fetchJsonWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: `${prompt}\n\n用户饮食描述：${trimmed}` }],
            },
          ],
          generationConfig: {
            temperature: 0.15,
            maxOutputTokens: 1024,
            responseMimeType: 'application/json',
          },
        }),
      },
      'Gemini '
    );

    if (data?.__httpError) {
      throw new Error(
        `Gemini 请求失败 (${data.status})：${String(data.rawText || '').slice(0, 180) || data.statusText}`
      );
    }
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
    max_tokens: 1024,
    messages: [
      { role: 'system', content: prompt },
      { role: 'user', content: `我这顿吃了（${diners}人用餐）：${trimmed}` },
    ],
  };
  if (!isReasoner) {
    payload.temperature = 0.15;
    if (settings.provider === 'deepseek') {
      payload.response_format = { type: 'json_object' };
    }
  }

  const data = await fetchJsonWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey.trim()}`,
      },
      body: JSON.stringify(payload),
    },
    `${preset.label} `
  );

  if (data?.__httpError) {
    throw new Error(
      `${preset.label} 请求失败 (${data.status})：${String(data.rawText || '').slice(0, 180) || data.statusText}`
    );
  }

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

export async function testAIConnection(
  settings: AISettings
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const apiKey = settings.apiKey.trim();
  if (!apiKey) {
    return { ok: false, latencyMs: 0, message: '请先填入 API Key' };
  }
  const start = Date.now();
  try {
    if (settings.provider === 'gemini') {
      const model = settings.model.trim() || PROVIDER_PRESETS.gemini.defaultModel;
      const baseUrl = (settings.baseUrl.trim() || PROVIDER_PRESETS.gemini.defaultBaseUrl).replace(
        /\/+$/,
        ''
      );
      const url = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const data = await fetchJsonWithTimeout(
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: '回复OK' }] }],
            generationConfig: { maxOutputTokens: 8 },
          }),
        },
        'Gemini ',
        undefined,
        15000
      );
      if (data?.__httpError) {
        return {
          ok: false,
          latencyMs: Date.now() - start,
          message: `连接失败 (${data.status})：${String(data.rawText || '').slice(0, 120) || data.statusText}`,
        };
      }
      return {
        ok: true,
        latencyMs: Date.now() - start,
        message: `连接成功！模型 ${model} 响应正常`,
      };
    }

    const preset = PROVIDER_PRESETS[settings.provider];
    const model = settings.model.trim() || preset.defaultModel;
    const baseUrl = (settings.baseUrl.trim() || preset.defaultBaseUrl).replace(/\/+$/, '');
    const url = `${baseUrl}/chat/completions`;
    const data = await fetchJsonWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: 16,
          messages: [{ role: 'user', content: '回复OK' }],
        }),
      },
      `${preset.label} `,
      undefined,
      15000
    );
    if (data?.__httpError) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        message: `连接失败 (${data.status})：${String(data.rawText || '').slice(0, 120) || data.statusText}`,
      };
    }
    return {
      ok: true,
      latencyMs: Date.now() - start,
      message: `连接成功！模型 ${model} 响应正常`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      message: err instanceof Error ? err.message : '连接测试失败',
    };
  }
}

export async function recognizeFoodFromImage(
  image: CompressedImage,
  settings: AISettings,
  _fileName = '',
  ctx?: DiningContext,
  signal?: AbortSignal
): Promise<RecognitionResult> {
  if (!settings.apiKey.trim()) {
    throw new Error(
      '尚未配置识图 API Key，无法识别真实照片。请先前往「设置 → AI 模型配置」填入 智谱 GLM-4V / 通义千问 Qwen-VL / Gemini 的 API Key！'
    );
  }

  if (settings.provider === 'gemini') {
    return recognizeWithGemini(image, settings, ctx, signal);
  }
  return recognizeWithOpenAICompatible(image, settings, ctx, signal);
}
