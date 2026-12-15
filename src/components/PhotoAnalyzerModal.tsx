import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ImagePlus,
  MessageSquareText,
  Plus,
  Settings,
  Sparkles,
  Target,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  AISettings,
  DiningContext,
  FoodLogEntry,
  MealType,
  RecognitionResult,
  RecognizedFoodItem,
} from '../types';
import { compressFoodImage, type CompressedImage } from '../utils/image';
import {
  estimateFoodFromText,
  PROVIDER_PRESETS,
  recognizeFoodFromImage,
} from '../services/visionApi';
import { guessMealTypeByTime, MEAL_CONFIG } from '../utils/nutrition';

interface PhotoAnalyzerModalProps {
  initialMealType?: MealType;
  selectedDate: string;
  aiSettings: AISettings;
  todayCalories: number;
  targetCalories: number;
  remainingProtein: number;
  goalLabel: string;
  onClose: () => void;
  onAddEntries: (entries: FoodLogEntry[]) => void;
  onGoToSettings: () => void;
}

interface EditableItem extends RecognizedFoodItem {
  id: string;
  // Original AI nutrition reference (used to preserve exact per-gram density without rounding drift)
  origGrams: number;
  origCalories: number;
  origProtein: number;
  origCarbs: number;
  origFat: number;
  // Independent controls:
  // 1) baseGrams: full portion weight (user can correct AI's gram estimate without changing eaten ratio)
  // 2) multiplier: actual eaten ratio (尝几口 / 吃一半 / 全吃完, independent from baseGrams)
  baseGrams: number;
  multiplier: number;
  gramsInput: string;
}

function recomputeEditableItem(
  item: EditableItem,
  nextBaseGrams: number,
  nextMultiplier: number,
  nextGramsInput?: string
): EditableItem {
  const safeBase = Math.max(1, nextBaseGrams);
  const actualGrams = Math.max(1, Math.round(safeBase * nextMultiplier));
  const scale = actualGrams / Math.max(1, item.origGrams);
  return {
    ...item,
    baseGrams: safeBase,
    multiplier: nextMultiplier,
    gramsInput: nextGramsInput !== undefined ? nextGramsInput : item.gramsInput,
    estimatedGrams: actualGrams,
    calories: Math.round(item.origCalories * scale),
    protein: Math.round(item.origProtein * scale * 10) / 10,
    carbs: Math.round(item.origCarbs * scale * 10) / 10,
    fat: Math.round(item.origFat * scale * 10) / 10,
  };
}

function toEditableItem(item: RecognizedFoodItem, id: string): EditableItem {
  const g = Math.max(1, item.estimatedGrams);
  return {
    ...item,
    id,
    origGrams: g,
    origCalories: item.calories,
    origProtein: item.protein,
    origCarbs: item.carbs,
    origFat: item.fat,
    baseGrams: g,
    multiplier: 1,
    gramsInput: String(g),
  };
}

const SOLO_PORTIONS: Array<{ label: string; mult: number }> = [
  { label: '尝几口', mult: 0.25 },
  { label: '吃一半', mult: 0.5 },
  { label: '大半份', mult: 0.75 },
  { label: '全吃完', mult: 1 },
  { label: '一份半', mult: 1.5 },
  { label: '双倍', mult: 2 },
];

const SHARED_PORTIONS: Array<{ label: string; mult: number }> = [
  { label: '尝两口', mult: 0.25 },
  { label: '少吃点', mult: 0.5 },
  { label: '正常夹', mult: 1 },
  { label: '多夹了点', mult: 1.5 },
  { label: '主吃这道', mult: 2 },
];

const DINER_OPTIONS = [1, 2, 3, 4, 6, 8];
const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const QUICK_EXAMPLES = [
  '聚餐整桌：白灼虾、红烧肉、清炒西兰花、米饭',
  '两个水煮蛋 + 一杯250ml纯牛奶 + 两片全麦面包',
  '一碗兰州牛肉拉面加一个卤蛋',
];

export const PhotoAnalyzerModal: React.FC<PhotoAnalyzerModalProps> = ({
  initialMealType,
  selectedDate,
  aiSettings,
  todayCalories,
  targetCalories,
  remainingProtein,
  goalLabel,
  onClose,
  onAddEntries,
  onGoToSettings,
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const isDeepSeekTextDefault =
    aiSettings.provider === 'deepseek' &&
    (aiSettings.model.includes('deepseek-chat') || aiSettings.model.includes('deepseek-reasoner'));

  const [mode, setMode] = useState<'photo' | 'text'>(
    isDeepSeekTextDefault ? 'text' : 'photo'
  );
  const [mealType, setMealType] = useState<MealType>(
    initialMealType || guessMealTypeByTime()
  );
  const [dinersCount, setDinersCount] = useState<number>(1);
  const [recognizedAtDiners, setRecognizedAtDiners] = useState<number>(1);
  const [textInput, setTextInput] = useState('');
  const [image, setImage] = useState<CompressedImage | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('AI 正在识别食物...');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecognitionResult | null>(null);
  const [items, setItems] = useState<EditableItem[]>([]);
  const [autoScaledNotice, setAutoScaledNotice] = useState<string | null>(null);
  const [supplementInput, setSupplementInput] = useState('');
  const [supplementLoading, setSupplementLoading] = useState(false);
  const [supplementError, setSupplementError] = useState<string | null>(null);

  const remainingCalories = Math.max(0, targetCalories - todayCalories);

  const buildDiningCtx = (diners: number): DiningContext => ({
    dinersCount: diners,
    remainingCalories,
    remainingProtein,
    goalLabel,
  });

  const applyResult = (rec: RecognitionResult, usedDiners: number) => {
    setResult(rec);
    setRecognizedAtDiners(usedDiners);
    setAutoScaledNotice(null);
    setItems(rec.items.map((item, idx) => toEditableItem(item, `${Date.now()}-${idx}`)));
  };

  // If user changes dinersCount AFTER recognition, rescale baseGrams while keeping multiplier independent!
  const handleSelectDiners = (nextDiners: number) => {
    setDinersCount(nextDiners);
    if (result && items.length > 0 && nextDiners !== recognizedAtDiners) {
      const ratio = recognizedAtDiners / nextDiners;
      setItems((prev) =>
        prev.map((item) => {
          const nextBase = Math.max(1, Math.round(item.baseGrams * ratio));
          return recomputeEditableItem(item, nextBase, 1, String(nextBase));
        })
      );
      setRecognizedAtDiners(nextDiners);
      setAutoScaledNotice(
        nextDiners > 1
          ? `已按 ${nextDiners} 人聚餐人均（1/${nextDiners}）自动折算每道菜，现在下方「正常夹」即为你的单人份`
          : '已切换回 1 人整份热量'
      );
    }
  };

  /**
   * Smart "这桌我能吃多少" portion allocator:
   * Adjusts multiplier only (leaving baseGrams intact) so user sees how much of each dish to eat.
   */
  const handleAutoFitBudget = () => {
    if (items.length === 0) return;
    if (remainingCalories <= 50) {
      setAutoScaledNotice('今日剩余热量已不足 50 kcal，建议本餐只少量吃蔬菜和瘦肉/虾仁！');
      return;
    }

    const currentTotal = items.reduce((s, i) => s + i.calories, 0);
    if (currentTotal <= remainingCalories) {
      setAutoScaledNotice(
        `当前总热量（${currentTotal} kcal）已经在剩余预算（${remainingCalories} kcal）内，可以放心按当前份量吃！`
      );
      return;
    }

    const scored = items.map((it) => ({
      id: it.id,
      proteinDensity: it.origCalories > 0 ? (it.origProtein * 100) / it.origCalories : 0,
    }));
    const sortedLowToHigh = [...scored].sort((a, b) => a.proteinDensity - b.proteinDensity);

    let working = items.map((it) => ({ ...it }));
    const stepMultipliers = [0.75, 0.5, 0.25];

    for (const targetMult of stepMultipliers) {
      for (const candidate of sortedLowToHigh) {
        const sum = working.reduce((s, i) => s + i.calories, 0);
        if (sum <= remainingCalories) break;
        working = working.map((it) => {
          if (it.id !== candidate.id || it.multiplier <= targetMult) return it;
          return recomputeEditableItem(it, it.baseGrams, targetMult);
        });
      }
    }

    const afterTrim = working.reduce((s, i) => s + i.calories, 0);
    if (afterTrim > remainingCalories && afterTrim > 0) {
      const ratio = remainingCalories / afterTrim;
      working = working.map((it) => {
        const m = Math.max(0.1, Math.round(it.multiplier * ratio * 100) / 100);
        return recomputeEditableItem(it, it.baseGrams, m);
      });
    }

    setItems(working);
    const finalKcal = working.reduce((s, i) => s + i.calories, 0);
    const finalPro = Math.round(working.reduce((s, i) => s + i.protein, 0) * 10) / 10;
    setAutoScaledNotice(
      `已按剩余预算（${remainingCalories} kcal）智能分配：优先保留高蛋白菜品、减少高油高热量菜品，推荐本餐吃约 ${finalKcal} kcal（含蛋白 ${finalPro}g），刚好不超标！`
    );
  };

  const handleCancelAnalyze = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
  };

  const handleCloseSafe = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    onClose();
  };

  const runImageRecognition = async (compressed: CompressedImage, fileName = '') => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError(null);
    setResult(null);
    setItems([]);
    setAutoScaledNotice(null);
    setLoading(true);
    setLoadingStep('AI 正在识图并计算热量...');

    try {
      const rec = await recognizeFoodFromImage(
        compressed,
        aiSettings,
        fileName,
        buildDiningCtx(dinersCount),
        controller.signal
      );
      if (controller.signal.aborted) return;
      applyResult(rec, dinersCount);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : '识别失败，请稍后重试');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setLoading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError(null);
    setResult(null);
    setItems([]);
    setAutoScaledNotice(null);
    setLoading(true);
    setLoadingStep('正在压缩优化图片...');

    try {
      const compressed = await compressFoodImage(file);
      if (controller.signal.aborted) return;
      setImage(compressed);
      await runImageRecognition(compressed, file.name);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : '图片处理失败，请重试');
      }
      setLoading(false);
    }
  };

  const handleTextEstimate = async () => {
    if (!textInput.trim()) return;
    setError(null);
    setResult(null);
    setItems([]);
    setAutoScaledNotice(null);
    setSupplementError(null);
    setLoading(true);

    try {
      const rec = await estimateFoodFromText(
        textInput,
        aiSettings,
        buildDiningCtx(dinersCount)
      );
      applyResult(rec, dinersCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : '估算失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const handleSupplementAdd = async () => {
    const desc = supplementInput.trim();
    if (!desc || supplementLoading) return;
    setSupplementError(null);
    setSupplementLoading(true);

    try {
      const rec = await estimateFoodFromText(desc, aiSettings, {
        dinersCount,
        remainingCalories: Math.max(0, remainingCalories - totalKcal),
        remainingProtein: Math.max(0, Math.round((remainingProtein - totalProtein) * 10) / 10),
        goalLabel,
      });

      if (rec.items.length === 0) {
        setSupplementError(rec.summary || '未从补充描述中识别到食物，请换一种说法重试');
        return;
      }

      const appended: EditableItem[] = rec.items.map((item, idx) =>
        toEditableItem(item, `sup-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`)
      );

      setItems((prev) => [...prev, ...appended]);
      setSupplementInput('');
      setAutoScaledNotice(
        `已根据补充描述追加 ${appended.length} 项食物（+${appended.reduce((s, i) => s + i.calories, 0)} kcal），可继续补充或调整份量`
      );
    } catch (err) {
      setSupplementError(err instanceof Error ? err.message : '补充识别失败，请稍后重试');
    } finally {
      setSupplementLoading(false);
    }
  };

  // Changing "实际吃了" ONLY changes multiplier — leaves baseGrams (整份克重) intact!
  const updateMultiplier = (id: string, mult: number) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id !== id ? item : recomputeEditableItem(item, item.baseGrams, mult)
      )
    );
  };

  const updateName = (id: string, name: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, name } : it)));
  };

  // Changing grams input ONLY corrects baseGrams (整份克重) — leaves "实际吃了" multiplier intact!
  const handleGramsInputChange = (id: string, raw: string) => {
    const cleaned = raw.replace(/[^\d]/g, '').slice(0, 4);
    const parsed = Number(cleaned);
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (!cleaned || parsed <= 0) {
          return { ...item, gramsInput: cleaned };
        }
        const safeBase = Math.min(5000, parsed);
        return recomputeEditableItem(item, safeBase, item.multiplier, String(safeBase));
      })
    );
  };

  const handleGramsInputBlur = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id && (!item.gramsInput || Number(item.gramsInput) <= 0)
          ? { ...item, gramsInput: String(item.baseGrams) }
          : item
      )
    );
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const totalKcal = items.reduce((s, i) => s + i.calories, 0);
  const totalProtein = Math.round(items.reduce((s, i) => s + i.protein, 0) * 10) / 10;
  const projectedCalories = todayCalories + totalKcal;
  const projectedOver = projectedCalories - targetCalories;

  const handleConfirm = () => {
    if (items.length === 0) return;
    const now = new Date().toISOString();
    const newEntries: FoodLogEntry[] = items.map((item, idx) => ({
      id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      date: selectedDate,
      mealType,
      name: item.name.trim() || '识别食物',
      grams: item.estimatedGrams,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      source: result?.isDemo ? 'demo-photo' : 'ai-photo',
      imageThumb: mode === 'photo' && idx === 0 ? image?.thumbDataUrl : undefined,
      createdAt: now,
    }));
    onAddEntries(newEntries);
    onClose();
  };

  const providerLabel = PROVIDER_PRESETS[aiSettings.provider].label;

  return (
    <div className="modal-backdrop" onClick={handleCloseSafe}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">✨ AI 智能算热量</h3>
          <button className="icon-btn" onClick={handleCloseSafe} aria-label="关闭">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
          <input
            ref={albumInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />

          {/* Mode switch: Photo vs Text */}
          <div className="segment-group">
            <button
              className={`segment-btn ${mode === 'photo' ? 'active' : ''}`}
              style={{ fontSize: 13 }}
              onClick={() => {
                if (mode !== 'photo') {
                  setMode('photo');
                  setError(null);
                  setResult(null);
                  setItems([]);
                  setAutoScaledNotice(null);
                }
              }}
            >
              📸 拍照识图
            </button>
            <button
              className={`segment-btn ${mode === 'text' ? 'active' : ''}`}
              style={{ fontSize: 13 }}
              onClick={() => {
                if (mode !== 'text') {
                  setMode('text');
                  setError(null);
                  setResult(null);
                  setItems([]);
                  setAutoScaledNotice(null);
                }
              }}
            >
              ✍️ 文字描述 (DeepSeek)
            </button>
          </div>

          {/* Solo vs Multi-person Dining Selector — placed prominently near top */}
          <div
            style={{
              background: 'var(--primary-soft)',
              border: '1px solid #A7F3D0',
              borderRadius: 12,
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: 7,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 12,
                fontWeight: 700,
                color: '#065F46',
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <Users size={14} color="#059669" />
                这顿几个人吃？（聚餐拍整桌必选）
              </span>
              <span style={{ fontSize: 11, color: '#047857' }}>
                {dinersCount === 1 ? '自己吃' : `${dinersCount}人分着吃`}
              </span>
            </div>
            <div className="chip-row">
              {DINER_OPTIONS.map((n) => (
                <button
                  key={n}
                  className={`chip ${dinersCount === n ? 'active' : ''}`}
                  style={{
                    padding: '4px 10px',
                    fontSize: 12,
                    background: dinersCount === n ? 'var(--primary)' : '#fff',
                  }}
                  onClick={() => handleSelectDiners(n)}
                >
                  {n === 1 ? '自己吃' : `${n}人聚餐`}
                </button>
              ))}
            </div>
          </div>

          {/* Meal type selector */}
          <div className="chip-row">
            {MEALS.map((m) => (
              <button
                key={m}
                className={`chip ${mealType === m ? 'active' : ''}`}
                onClick={() => setMealType(m)}
              >
                {MEAL_CONFIG[m].emoji} {MEAL_CONFIG[m].label}
              </button>
            ))}
          </div>

          {/* API status hint */}
          {!aiSettings.apiKey.trim() ? (
            <div
              style={{
                background: 'var(--danger-soft)',
                border: '1px solid #FECACA',
                borderRadius: 12,
                padding: '11px 12px',
                fontSize: 12,
                color: 'var(--danger-text)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <span>尚未填写 API Key，请先配置后再识图/估算</span>
              <button
                className="chip"
                style={{ background: '#fff', color: 'var(--danger-text)', borderColor: '#FCA5A5' }}
                onClick={() => {
                  onClose();
                  onGoToSettings();
                }}
              >
                <Settings size={12} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                立即配置
              </button>
            </div>
          ) : (
            <div
              style={{
                fontSize: 12,
                color: 'var(--text-secondary)',
                display: 'flex',
                justifyContent: 'space-between',
              }}
            >
              <span>
                当前模型：<strong>{providerLabel}</strong> ({aiSettings.model})
              </span>
              <button
                style={{
                  border: 'none',
                  background: 'none',
                  color: 'var(--primary-dark)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontSize: 12,
                }}
                onClick={() => {
                  onClose();
                  onGoToSettings();
                }}
              >
                切换模型
              </button>
            </div>
          )}

          {/* DeepSeek text-only model warning when user is in Photo tab */}
          {mode === 'photo' && aiSettings.apiKey.trim() && isDeepSeekTextDefault && (
            <div
              style={{
                background: 'var(--amber-soft)',
                border: '1px solid #FDE68A',
                borderRadius: 12,
                padding: '10px 12px',
                fontSize: 12,
                color: 'var(--amber-text)',
                lineHeight: 1.55,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div>
                <strong>提示：</strong>你当前配置的是 DeepSeek 官方文本模型（<code>{aiSettings.model}</code>），不支持直接传照片。
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="chip active"
                  style={{ fontSize: 12 }}
                  onClick={() => {
                    setMode('text');
                    setError(null);
                  }}
                >
                  切到 DeepSeek 文字估算
                </button>
                <button
                  className="chip"
                  style={{ background: '#fff', fontSize: 12 }}
                  onClick={() => {
                    onClose();
                    onGoToSettings();
                  }}
                >
                  去换支持识图的模型
                </button>
              </div>
            </div>
          )}

          {/* PHOTO MODE */}
          {mode === 'photo' && (
            <>
              {!image && (
                <div className="photo-actions">
                  <button
                    className="photo-trigger"
                    onClick={() => cameraInputRef.current?.click()}
                  >
                    <Camera size={28} />
                    <span>直接拍照</span>
                  </button>
                  <button
                    className="photo-trigger"
                    style={{
                      background: 'var(--blue-soft)',
                      color: '#1D4ED8',
                      borderColor: '#93C5FD',
                    }}
                    onClick={() => albumInputRef.current?.click()}
                  >
                    <ImagePlus size={28} />
                    <span>从相册选图</span>
                  </button>
                </div>
              )}

              {image && (
                <div className="photo-preview-wrap">
                  <img src={image.apiDataUrl} alt="待识别食物" className="photo-preview" />
                  {loading && (
                    <div className="scanning-overlay">
                      <div className="spinner" />
                      <span>{loadingStep}</span>
                      <button
                        className="chip"
                        style={{
                          background: 'rgba(255,255,255,0.2)',
                          color: '#fff',
                          borderColor: 'rgba(255,255,255,0.45)',
                          marginTop: 4,
                        }}
                        onClick={handleCancelAnalyze}
                      >
                        取消识别
                      </button>
                    </div>
                  )}
                </div>
              )}

              {image && !loading && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn btn-secondary"
                    style={{ flex: 1, padding: '8px 10px', fontSize: 13 }}
                    onClick={() => cameraInputRef.current?.click()}
                  >
                    <Camera size={15} /> 重新拍照
                  </button>
                  <button
                    className="btn btn-secondary"
                    style={{ flex: 1, padding: '8px 10px', fontSize: 13 }}
                    onClick={() => albumInputRef.current?.click()}
                  >
                    <ImagePlus size={15} /> 换一张图
                  </button>
                </div>
              )}
            </>
          )}

          {/* TEXT MODE */}
          {mode === 'text' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <textarea
                className="input"
                rows={3}
                style={{ resize: 'none', lineHeight: 1.5 }}
                placeholder="输入吃了什么，也支持直接输入配料表/营养成分表（如：能量1850千焦/100g，蛋白8g，净含量65g，吃了整包）..."
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
              />
              <div className="chip-row">
                {QUICK_EXAMPLES.map((ex, i) => (
                  <button
                    key={i}
                    className="chip"
                    style={{ fontSize: 11 }}
                    onClick={() => {
                      setTextInput(ex);
                      if (ex.startsWith('聚餐')) setDinersCount(4);
                    }}
                  >
                    例：{ex.slice(0, 12)}...
                  </button>
                ))}
              </div>
              <button
                className="btn btn-primary"
                disabled={loading || !textInput.trim()}
                onClick={handleTextEstimate}
              >
                <MessageSquareText size={17} />
                {loading ? 'AI 正在拆解估算中...' : '开始 AI 估算热量'}
              </button>
            </div>
          )}

          {error && (
            <div className="status-banner danger">
              <AlertTriangle size={18} style={{ flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div className="status-banner-title">识别遇到问题</div>
                <div>{error}</div>
                {mode === 'photo' && image && !loading && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button
                      className="chip"
                      style={{ background: '#fff', color: 'var(--danger-text)', borderColor: '#FCA5A5' }}
                      onClick={() => runImageRecognition(image)}
                    >
                      🔄 重试这张图
                    </button>
                    <button
                      className="chip"
                      style={{ background: '#fff', color: 'var(--text)', borderColor: 'var(--border)' }}
                      onClick={() => {
                        setMode('text');
                        setError(null);
                      }}
                    >
                      改用文字估算
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Result summary, dining advice, and editable items */}
          {result && !loading && (
            <>
              <div
                style={{
                  background: 'var(--purple-soft)',
                  border: '1px solid #DDD6FE',
                  borderRadius: 12,
                  padding: '10px 12px',
                  fontSize: 12,
                  color: '#5B21B6',
                  lineHeight: 1.55,
                }}
              >
                <div
                  style={{
                    fontWeight: 700,
                    marginBottom: 3,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <Sparkles size={14} />
                  <span>{result.providerLabel}</span>
                </div>
                <div>{result.summary}</div>
                {result.diningAdvice && (
                  <div
                    style={{
                      marginTop: 6,
                      paddingTop: 6,
                      borderTop: '1px dashed #C4B5FD',
                      color: '#4C1D95',
                      fontWeight: 600,
                    }}
                  >
                    🎯 自己能吃多少建议：{result.diningAdvice}
                  </div>
                )}
              </div>

              {items.length === 0 && (
                <div className="empty-meal">未识别到食物条目，你可以直接在下方输入描述补充。</div>
              )}

              {items.length > 0 && (
                <>
                  {/* One-tap smart budget portion allocator */}
                  <button
                    className="btn btn-soft"
                    style={{ width: '100%', padding: '10px 12px', fontSize: 13 }}
                    onClick={handleAutoFitBudget}
                  >
                    <Target size={16} />
                    按今日剩余预算（{remainingCalories} kcal）自动算我能吃多少
                  </button>

                  {autoScaledNotice && (
                    <div
                      style={{
                        background: 'var(--blue-soft)',
                        border: '1px solid #BFDBFE',
                        color: '#1E40AF',
                        borderRadius: 10,
                        padding: '8px 11px',
                        fontSize: 12,
                        lineHeight: 1.5,
                      }}
                    >
                      {autoScaledNotice}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {items.map((item) => (
                      <div key={item.id} className="recognized-item">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <input
                            className="input"
                            style={{ padding: '6px 10px', fontSize: 14, flex: 1 }}
                            value={item.name}
                            onChange={(e) => updateName(item.id, e.target.value)}
                          />
                          <div style={{ textAlign: 'right', minWidth: 96 }}>
                            <div style={{ fontWeight: 800, fontSize: 15 }}>{item.calories} kcal</div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 3, marginTop: 2 }}>
                              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                {dinersCount > 1 ? '单人份' : '整份'}
                              </span>
                              <input
                                type="text"
                                inputMode="numeric"
                                aria-label="整份克重"
                                value={item.gramsInput}
                                onChange={(e) => handleGramsInputChange(item.id, e.target.value)}
                                onBlur={() => handleGramsInputBlur(item.id)}
                                style={{
                                  width: 48,
                                  padding: '1px 4px',
                                  fontSize: 11,
                                  fontWeight: 700,
                                  textAlign: 'right',
                                  border: '1px solid var(--border)',
                                  borderRadius: 6,
                                  background: '#fff',
                                  color: 'var(--text)',
                                }}
                              />
                              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>g</span>
                            </div>
                          </div>
                          <button
                            className="delete-btn"
                            onClick={() => removeItem(item.id)}
                            aria-label="没吃这道菜，移除"
                            title="没吃这道菜，移除"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>

                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {Math.abs(item.multiplier - 1) > 0.01 && (
                            <span style={{ color: 'var(--primary-dark)', fontWeight: 700, marginRight: 6 }}>
                              实吃 {item.estimatedGrams}g ·
                            </span>
                          )}
                          蛋白 <strong>{item.protein}g</strong> · 碳水 {item.carbs}g · 脂肪 {item.fat}g
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {dinersCount > 1 ? '这道菜我吃了:' : '实际吃了:'}
                          </span>
                          {(dinersCount > 1 ? SHARED_PORTIONS : SOLO_PORTIONS).map((opt) => (
                            <button
                              key={opt.mult}
                              className={`chip ${Math.abs(item.multiplier - opt.mult) < 0.05 ? 'active' : ''}`}
                              style={{ padding: '3px 9px', fontSize: 11 }}
                              onClick={() => updateMultiplier(item.id, opt.mult)}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* Post-recognition supplement box: type missing foods and append directly */}
              <div
                style={{
                  background: 'var(--surface-soft)',
                  border: '1px dashed #9FD8C2',
                  borderRadius: 14,
                  padding: '11px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, color: '#065F46' }}>
                  ➕ 识图漏了菜或饮品？输入描述继续追加
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="input"
                    style={{ flex: 1, background: '#fff', fontSize: 13, padding: '8px 10px' }}
                    placeholder="如：还有一杯半糖拿铁、一碗紫菜蛋花汤..."
                    value={supplementInput}
                    onChange={(e) => setSupplementInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSupplementAdd();
                      }
                    }}
                  />
                  <button
                    className="btn btn-primary"
                    style={{ padding: '8px 12px', fontSize: 13, whiteSpace: 'nowrap' }}
                    disabled={supplementLoading || !supplementInput.trim()}
                    onClick={handleSupplementAdd}
                  >
                    <Plus size={15} />
                    {supplementLoading ? '估算中...' : '追加'}
                  </button>
                </div>
                {supplementError && (
                  <div style={{ fontSize: 12, color: 'var(--danger-text)' }}>
                    {supplementError}
                  </div>
                )}
              </div>

              {items.length > 0 && (
                <>
                  {/* Over-limit preview before saving */}
                  <div className={`status-banner ${projectedOver > 0 ? 'danger' : 'good'}`}>
                    {projectedOver > 0 ? (
                      <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                    ) : (
                      <Check size={18} style={{ flexShrink: 0 }} />
                    )}
                    <div>
                      <div className="status-banner-title">
                        我这顿合计 {totalKcal} kcal · 蛋白 {totalProtein}g
                      </div>
                      <div>
                        {projectedOver > 0
                          ? `记录这餐后，今日总热量将达 ${projectedCalories} kcal，超出目标 ${projectedOver} kcal！建议点上方「按剩余预算自动算」或删减高油菜品。`
                          : `记录后今日累计 ${projectedCalories} kcal，距离上限还剩 ${Math.abs(projectedOver)} kcal。`}
                      </div>
                    </div>
                  </div>

                  <button className="btn btn-primary" onClick={handleConfirm}>
                    <Check size={18} />
                    确认记入{MEAL_CONFIG[mealType].label}（+{totalKcal} kcal）
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
