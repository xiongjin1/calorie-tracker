import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ImagePlus,
  MessageSquareText,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AISettings,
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
  onClose: () => void;
  onAddEntries: (entries: FoodLogEntry[]) => void;
  onGoToSettings: () => void;
}

interface EditableItem extends RecognizedFoodItem {
  id: string;
  baseGrams: number;
  baseCalories: number;
  baseProtein: number;
  baseCarbs: number;
  baseFat: number;
  multiplier: number;
}

const MULTIPLIERS = [0.5, 0.75, 1, 1.5, 2];
const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const QUICK_EXAMPLES = [
  '一碗白米饭 + 宫保鸡丁半盘 + 清炒西兰花',
  '两个水煮蛋 + 一杯250ml纯牛奶 + 两片全麦面包',
  '一碗兰州牛肉拉面加一个卤蛋',
];

export const PhotoAnalyzerModal: React.FC<PhotoAnalyzerModalProps> = ({
  initialMealType,
  selectedDate,
  aiSettings,
  todayCalories,
  targetCalories,
  onClose,
  onAddEntries,
  onGoToSettings,
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);

  // If user configured official deepseek-chat, default to text mode so it works seamlessly right away
  const isDeepSeekTextDefault =
    aiSettings.provider === 'deepseek' &&
    (aiSettings.model.includes('deepseek-chat') || aiSettings.model.includes('deepseek-reasoner'));

  const [mode, setMode] = useState<'photo' | 'text'>(
    isDeepSeekTextDefault ? 'text' : 'photo'
  );
  const [mealType, setMealType] = useState<MealType>(
    initialMealType || guessMealTypeByTime()
  );
  const [textInput, setTextInput] = useState('');
  const [image, setImage] = useState<CompressedImage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecognitionResult | null>(null);
  const [items, setItems] = useState<EditableItem[]>([]);

  const applyResult = (rec: RecognitionResult) => {
    setResult(rec);
    setItems(
      rec.items.map((item, idx) => ({
        ...item,
        id: `${Date.now()}-${idx}`,
        baseGrams: item.estimatedGrams,
        baseCalories: item.calories,
        baseProtein: item.protein,
        baseCarbs: item.carbs,
        baseFat: item.fat,
        multiplier: 1,
      }))
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setError(null);
    setResult(null);
    setItems([]);
    setLoading(true);

    try {
      const compressed = await compressFoodImage(file);
      setImage(compressed);
      const rec = await recognizeFoodFromImage(compressed, aiSettings, file.name);
      applyResult(rec);
    } catch (err) {
      setError(err instanceof Error ? err.message : '识别失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const handleTextEstimate = async () => {
    if (!textInput.trim()) return;
    setError(null);
    setResult(null);
    setItems([]);
    setLoading(true);

    try {
      const rec = await estimateFoodFromText(textInput, aiSettings);
      applyResult(rec);
    } catch (err) {
      setError(err instanceof Error ? err.message : '估算失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const updateMultiplier = (id: string, mult: number) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id !== id
          ? item
          : {
              ...item,
              multiplier: mult,
              estimatedGrams: Math.round(item.baseGrams * mult),
              calories: Math.round(item.baseCalories * mult),
              protein: Math.round(item.baseProtein * mult * 10) / 10,
              carbs: Math.round(item.baseCarbs * mult * 10) / 10,
              fat: Math.round(item.baseFat * mult * 10) / 10,
            }
      )
    );
  };

  const updateName = (id: string, name: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, name } : it)));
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
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">✨ AI 智能算热量</h3>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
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

          {/* Mode switch: Photo vs Text (DeepSeek friendly!) */}
          <div className="segment-group">
            <button
              className={`segment-btn ${mode === 'photo' ? 'active' : ''}`}
              style={{ fontSize: 13 }}
              onClick={() => {
                setMode('photo');
                setError(null);
              }}
            >
              📸 拍照识图
            </button>
            <button
              className={`segment-btn ${mode === 'text' ? 'active' : ''}`}
              style={{ fontSize: 13 }}
              onClick={() => {
                setMode('text');
                setError(null);
              }}
            >
              ✍️ 文字描述 (DeepSeek)
            </button>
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
                background: 'var(--amber-soft)',
                border: '1px solid #FDE68A',
                borderRadius: 12,
                padding: '10px 12px',
                fontSize: 12,
                color: 'var(--amber-text)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <span>未配置 AI Key，当前使用「演示模式」</span>
              <button
                className="chip"
                style={{ background: '#fff', color: 'var(--amber-text)', borderColor: '#FCD34D' }}
                onClick={() => {
                  onClose();
                  onGoToSettings();
                }}
              >
                <Settings size={12} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                配置 DeepSeek / AI
              </button>
            </div>
          ) : (
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between' }}>
              <span>
                当前模型：<strong>{providerLabel}</strong> ({aiSettings.model})
              </span>
              <button
                style={{ border: 'none', background: 'none', color: 'var(--primary-dark)', fontWeight: 700, cursor: 'pointer', fontSize: 12 }}
                onClick={() => {
                  onClose();
                  onGoToSettings();
                }}
              >
                切换模型
              </button>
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
                      <span>AI 正在识别食物与估算热量...</span>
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

          {/* TEXT MODE (DeepSeek native!) */}
          {mode === 'text' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <textarea
                className="input"
                rows={3}
                style={{ resize: 'none', lineHeight: 1.5 }}
                placeholder="直接输入或语音输入你吃了什么，例如：中午吃了一碗米饭、半盘西红柿炒蛋、一杯无糖美式..."
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
              />
              <div className="chip-row">
                {QUICK_EXAMPLES.map((ex, i) => (
                  <button
                    key={i}
                    className="chip"
                    style={{ fontSize: 11 }}
                    onClick={() => setTextInput(ex)}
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
              <div>
                <div className="status-banner-title">识别遇到问题</div>
                <div>{error}</div>
              </div>
            </div>
          )}

          {/* Result summary & editable items */}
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
                  lineHeight: 1.5,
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
                {result.summary}
              </div>

              {items.length === 0 ? (
                <div className="empty-meal">未识别到食物条目，请重试或补充描述。</div>
              ) : (
                <>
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
                          <div style={{ textAlign: 'right', minWidth: 68 }}>
                            <div style={{ fontWeight: 800, fontSize: 15 }}>{item.calories} kcal</div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              约 {item.estimatedGrams}g
                            </div>
                          </div>
                          <button
                            className="delete-btn"
                            onClick={() => removeItem(item.id)}
                            aria-label="移除该食物"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>

                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          蛋白 <strong>{item.protein}g</strong> · 碳水 {item.carbs}g · 脂肪 {item.fat}g
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>份量微调:</span>
                          {MULTIPLIERS.map((m) => (
                            <button
                              key={m}
                              className={`chip ${item.multiplier === m ? 'active' : ''}`}
                              style={{ padding: '3px 9px', fontSize: 11 }}
                              onClick={() => updateMultiplier(item.id, m)}
                            >
                              {m}x
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Over-limit preview before saving */}
                  <div className={`status-banner ${projectedOver > 0 ? 'danger' : 'good'}`}>
                    {projectedOver > 0 ? (
                      <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                    ) : (
                      <Check size={18} style={{ flexShrink: 0 }} />
                    )}
                    <div>
                      <div className="status-banner-title">
                        本餐合计 {totalKcal} kcal · 蛋白 {totalProtein}g
                      </div>
                      <div>
                        {projectedOver > 0
                          ? `记录这餐后，今日总热量将达 ${projectedCalories} kcal，超出目标 ${projectedOver} kcal！`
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
