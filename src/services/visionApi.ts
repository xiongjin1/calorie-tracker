import type { AIProvider, AISettings, RecognitionResult, RecognizedFoodItem } from '../types';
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

const SYSTEM_PROMPT = `你是一位专业的中国注册营养师与食物热量估算专家。请根据用户提供的食物照片或文字描述，识别/拆分所有食物、菜品与饮品，并估算每种食物的重量（克）以及对应的热量（千卡 kcal）和三大营养素（蛋白质、碳水化合物、脂肪，单位克）。

请严格只返回一个 JSON 对象，不要包含任何额外的 Markdown 说明文字，格式如下：
{
  "summary": "一句话简短营养点评（例如：蛋白质充足，但油脂偏高，建议晚餐清淡些）",
  "items": [
    {
      "name": "食物中文名称（如：白米饭、香煎鸡胸肉、清炒西兰花）",
      "estimatedGrams": 150,
      "calories": 174,
      "protein": 3.9,
      "carbs": 38.8,
      "fat": 0.5,
      "confidence": "high"
    }
  ]
}

要求：
1. 尽量把主食、肉类、蔬菜、饮品拆分成独立条目，方便用户单独微调份量。
2. estimatedGrams、calories、protein、carbs、fat 必须是合法的数字（非字符串）。
3. 参考《中国食物成分表》标准估算中餐常见油盐热量。
4. 如果内容与食物无关，items 返回空数组，并在 summary 中温和提示。`;

function extractJsonObject(text: string): { summary?: string; items?: unknown[] } {
  const cleaned = text.trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch) {
      return JSON.parse(fenceMatch[1].trim());
    }
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('AI 返回内容不是有效的 JSON 格式');
  }
}

function normalizeItems(rawItems: unknown[]): RecognizedFoodItem[] {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      name: String(item.name || '未命名食物').trim(),
      estimatedGrams: Math.max(1, Math.round(Number(item.estimatedGrams) || 100)),
      calories: Math.max(0, Math.round(Number(item.calories) || 0)),
      protein: Math.max(0, Math.round((Number(item.protein) || 0) * 10) / 10),
      carbs: Math.max(0, Math.round((Number(item.carbs) || 0) * 10) / 10),
      fat: Math.max(0, Math.round((Number(item.fat) || 0) * 10) / 10),
      confidence:
        item.confidence === 'high' || item.confidence === 'medium' || item.confidence === 'low'
          ? item.confidence
          : 'medium',
    }));
}

async function recognizeWithGemini(
  image: CompressedImage,
  settings: AISettings
): Promise<RecognitionResult> {
  const model = settings.model.trim() || PROVIDER_PRESETS.gemini.defaultModel;
  const baseUrl = (settings.baseUrl.trim() || PROVIDER_PRESETS.gemini.defaultBaseUrl).replace(
    /\/+$/,
    ''
  );
  const url = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: SYSTEM_PROMPT },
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
        temperature: 0.2,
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
    isDemo: false,
    providerLabel: `Gemini (${model})`,
  };
}

async function recognizeWithOpenAICompatible(
  image: CompressedImage,
  settings: AISettings
): Promise<RecognitionResult> {
  const preset = PROVIDER_PRESETS[settings.provider];
  const model = settings.model.trim() || preset.defaultModel;
  const baseUrl = (settings.baseUrl.trim() || preset.defaultBaseUrl).replace(/\/+$/, '');
  const url = `${baseUrl}/chat/completions`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: SYSTEM_PROMPT },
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
    isDemo: false,
    providerLabel: `${preset.label} (${model})`,
  };
}

/**
 * Text-based AI nutrition estimation — works seamlessly with DeepSeek (deepseek-chat) and all other providers!
 */
export async function estimateFoodFromText(
  description: string,
  settings: AISettings
): Promise<RecognitionResult> {
  const trimmed = description.trim();
  if (!trimmed) {
    throw new Error('请先输入你吃了什么，例如“一碗牛肉面加一个卤蛋”');
  }

  if (!settings.apiKey.trim()) {
    await new Promise((r) => setTimeout(r, 700));
    return {
      isDemo: true,
      providerLabel: '演示模式（填入 DeepSeek Key 即可开启真实估算）',
      summary: `当前为演示拆分结果。在「设置」填入你的 DeepSeek API Key 后，输入任意自然语言菜品（如“${trimmed.slice(0, 16)}”）都能精准估算热量与蛋白！`,
      items: [
        { name: '白米饭', estimatedGrams: 150, calories: 174, protein: 3.9, carbs: 38.9, fat: 0.5, confidence: 'medium' },
        { name: '卤牛肉', estimatedGrams: 100, calories: 145, protein: 26.0, carbs: 1.0, fat: 4.0, confidence: 'medium' },
        { name: '水煮鸡蛋', estimatedGrams: 55, calories: 79, protein: 7.3, carbs: 0.6, fat: 5.2, confidence: 'medium' },
      ],
    };
  }

  if (settings.provider === 'gemini') {
    const model = settings.model.trim() || PROVIDER_PRESETS.gemini.defaultModel;
    const baseUrl = (settings.baseUrl.trim() || PROVIDER_PRESETS.gemini.defaultBaseUrl).replace(
      /\/+$/,
      ''
    );
    const url = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: `${SYSTEM_PROMPT}\n\n用户饮食描述：${trimmed}` }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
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
      isDemo: false,
      providerLabel: `Gemini (${model})`,
    };
  }

  // DeepSeek / Zhipu / Qwen / OpenAI-compatible text completion
  const preset = PROVIDER_PRESETS[settings.provider];
  const model = settings.model.trim() || preset.defaultModel;
  const baseUrl = (settings.baseUrl.trim() || preset.defaultBaseUrl).replace(/\/+$/, '');
  const url = `${baseUrl}/chat/completions`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: settings.provider === 'deepseek' ? { type: 'json_object' } : undefined,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `我这顿吃了：${trimmed}` },
      ],
    }),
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
    isDemo: false,
    providerLabel: `${preset.label} (${model})`,
  };
}

async function recognizeInDemoMode(fileName: string): Promise<RecognitionResult> {
  await new Promise((r) => setTimeout(r, 850));
  const lower = fileName.toLowerCase();

  if (lower.includes('salad') || lower.includes('沙拉')) {
    return {
      isDemo: true,
      providerLabel: '演示模式（未配置 API Key）',
      summary:
        '当前为演示识别结果（配置 AI API Key 后即可真实识别任意食物照片）。这顿搭配高蛋白低脂，很适合减脂期！',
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
      '当前为演示识别结果（前往「设置」填入 DeepSeek / Gemini / 智谱 / 通义千问 Key 即可开启真实 AI 估算）。你可以直接修改下方食物名称和克重后再记录！',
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
  fileName = ''
): Promise<RecognitionResult> {
  if (!settings.apiKey.trim()) {
    return recognizeInDemoMode(fileName);
  }

  if (settings.provider === 'gemini') {
    return recognizeWithGemini(image, settings);
  }
  return recognizeWithOpenAICompatible(image, settings);
}
