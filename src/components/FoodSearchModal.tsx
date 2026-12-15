import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Plus, Search, X } from 'lucide-react';
import type { FoodItem, FoodLogEntry, MealType } from '../types';
import { FOOD_CATEGORIES, FOOD_DATABASE } from '../data/foodDatabase';
import { guessMealTypeByTime, MEAL_CONFIG } from '../utils/nutrition';

interface FoodSearchModalProps {
  initialMealType?: MealType;
  selectedDate: string;
  todayCalories: number;
  targetCalories: number;
  allLogs: FoodLogEntry[];
  onClose: () => void;
  onAddEntries: (entries: FoodLogEntry[]) => void;
}

const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export const FoodSearchModal: React.FC<FoodSearchModalProps> = ({
  initialMealType,
  selectedDate,
  todayCalories,
  targetCalories,
  allLogs,
  onClose,
  onAddEntries,
}) => {
  const [tab, setTab] = useState<'history' | 'database' | 'custom'>(
    allLogs.length > 0 ? 'history' : 'database'
  );
  const [mealType, setMealType] = useState<MealType>(
    initialMealType || guessMealTypeByTime()
  );
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'全部' | FoodItem['category']>('全部');
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [grams, setGrams] = useState<number>(150);

  // Custom entry state
  const [customName, setCustomName] = useState('');
  const [customGrams, setCustomGrams] = useState('100');
  const [customKcal, setCustomKcal] = useState('');
  const [customProtein, setCustomProtein] = useState('');
  const [customCarbs, setCustomCarbs] = useState('');
  const [customFat, setCustomFat] = useState('');

  const filteredFoods = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FOOD_DATABASE.filter((f) => {
      const catMatch = category === '全部' || f.category === category;
      const qMatch = !q || f.name.toLowerCase().includes(q) || f.category.includes(q);
      return catMatch && qMatch;
    });
  }, [query, category]);

  const historyFoods = useMemo(() => {
    const q = query.trim().toLowerCase();
    const seen = new Map<string, { entry: FoodLogEntry; count: number }>();
    for (const item of allLogs) {
      const key = `${item.name.trim()}|${item.grams}|${item.calories}`;
      const existing = seen.get(key);
      if (!existing) {
        seen.set(key, { entry: item, count: 1 });
      } else {
        existing.count += 1;
      }
    }
    return Array.from(seen.values()).filter(
      ({ entry }) => !q || entry.name.toLowerCase().includes(q)
    );
  }, [allLogs, query]);

  const handleQuickAddHistory = (entry: FoodLogEntry) => {
    onAddEntries([
      {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: selectedDate,
        mealType,
        createdAt: new Date().toISOString(),
      },
    ]);
    onClose();
  };

  const handlePickFood = (food: FoodItem) => {
    setSelectedFood(food);
    setGrams(food.defaultPortionGrams);
  };

  const calcForFood = (food: FoodItem, g: number) => {
    const ratio = Math.max(0, g) / 100;
    return {
      calories: Math.round(food.caloriesPer100g * ratio),
      protein: Math.round(food.proteinPer100g * ratio * 10) / 10,
      carbs: Math.round(food.carbsPer100g * ratio * 10) / 10,
      fat: Math.round(food.fatPer100g * ratio * 10) / 10,
    };
  };

  const handleAddSelected = () => {
    if (!selectedFood || grams <= 0) return;
    const macros = calcForFood(selectedFood, grams);
    onAddEntries([
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: selectedDate,
        mealType,
        name: selectedFood.name,
        grams: Math.round(grams),
        ...macros,
        source: 'database',
        createdAt: new Date().toISOString(),
      },
    ]);
    onClose();
  };

  const handleAddCustom = () => {
    const kcal = Math.max(0, Math.round(Number(customKcal) || 0));
    if (!customName.trim() || kcal <= 0) return;
    onAddEntries([
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: selectedDate,
        mealType,
        name: customName.trim(),
        grams: Math.max(1, Math.round(Number(customGrams) || 100)),
        calories: kcal,
        protein: Math.max(0, Math.round((Number(customProtein) || 0) * 10) / 10),
        carbs: Math.max(0, Math.round((Number(customCarbs) || 0) * 10) / 10),
        fat: Math.max(0, Math.round((Number(customFat) || 0) * 10) / 10),
        source: 'custom',
        createdAt: new Date().toISOString(),
      },
    ]);
    onClose();
  };

  const selectedMacros = selectedFood ? calcForFood(selectedFood, grams) : null;
  const projectedOver =
    selectedMacros ? todayCalories + selectedMacros.calories - targetCalories : 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">🍽️ 记录食物</h3>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          {/* Meal selector */}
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

          {/* Mode tabs */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
            <button
              className={`segment-btn ${tab === 'history' ? 'active' : ''}`}
              style={{ fontSize: 13, padding: '9px 6px' }}
              onClick={() => {
                setTab('history');
                setSelectedFood(null);
              }}
            >
              吃过的 ({historyFoods.length})
            </button>
            <button
              className={`segment-btn ${tab === 'database' ? 'active' : ''}`}
              style={{ fontSize: 13, padding: '9px 6px' }}
              onClick={() => setTab('database')}
            >
              常见食物库
            </button>
            <button
              className={`segment-btn ${tab === 'custom' ? 'active' : ''}`}
              style={{ fontSize: 13, padding: '9px 6px' }}
              onClick={() => {
                setTab('custom');
                setSelectedFood(null);
              }}
            >
              手动自定义
            </button>
          </div>

          {tab === 'history' && (
            <>
              <div style={{ position: 'relative' }}>
                <Search
                  size={16}
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                  }}
                />
                <input
                  className="input"
                  style={{ paddingLeft: 36 }}
                  placeholder="搜索之前吃过的食物，点一下直接添加（免再识图）..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  maxHeight: 350,
                  overflowY: 'auto',
                }}
              >
                {historyFoods.map(({ entry, count }) => (
                  <button
                    key={`${entry.name}-${entry.grams}-${entry.calories}`}
                    onClick={() => handleQuickAddHistory(entry)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '11px 12px',
                      borderRadius: 12,
                      border: '1px solid var(--border)',
                      background: 'var(--surface-soft)',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)' }}>
                        {entry.name}
                        {count > 1 && (
                          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, marginLeft: 6 }}>
                            吃过 {count} 次
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {entry.grams}g · 蛋白 {entry.protein}g · 碳水 {entry.carbs}g · 脂 {entry.fat}g
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--primary-dark)' }}>
                        {entry.calories} kcal
                      </div>
                      <Plus size={16} color="#10B981" />
                    </div>
                  </button>
                ))}
                {historyFoods.length === 0 && (
                  <div className="empty-meal">
                    还没有历史饮食记录，先拍照或从「常见食物库」记一笔，以后就能在这里一键复吃！
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'database' && !selectedFood && (
            <>
              <div style={{ position: 'relative' }}>
                <Search
                  size={16}
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                  }}
                />
                <input
                  className="input"
                  style={{ paddingLeft: 36 }}
                  placeholder="搜索食物，如：鸡胸肉、米饭、拿铁、鸡蛋..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              <div className="chip-row">
                {FOOD_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    className={`chip ${category === cat ? 'active' : ''}`}
                    onClick={() => setCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  maxHeight: 330,
                  overflowY: 'auto',
                }}
              >
                {filteredFoods.map((food) => {
                  const def = calcForFood(food, food.defaultPortionGrams);
                  return (
                    <button
                      key={food.id}
                      onClick={() => handlePickFood(food)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '11px 12px',
                        borderRadius: 12,
                        border: '1px solid var(--border)',
                        background: 'var(--surface-soft)',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)' }}>
                          {food.name}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                          {food.portionLabel} · 蛋白 {def.protein}g
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--primary-dark)' }}>
                            {def.calories} kcal
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {food.caloriesPer100g}/100g
                          </div>
                        </div>
                        <Plus size={16} color="#10B981" />
                      </div>
                    </button>
                  );
                })}
                {filteredFoods.length === 0 && (
                  <div className="empty-meal">
                    没找到“{query}”，可以切换到「手动自定义」直接输入热量。
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'database' && selectedFood && selectedMacros && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'var(--surface-soft)',
                  padding: '12px 14px',
                  borderRadius: 14,
                  border: '1px solid var(--border)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, fontSize: 16 }}>{selectedFood.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    默认一份：{selectedFood.portionLabel}
                  </div>
                </div>
                <button
                  className="chip"
                  onClick={() => setSelectedFood(null)}
                >
                  重选
                </button>
              </div>

              <div className="field">
                <label>食用重量（克 / 毫升）</label>
                <input
                  type="number"
                  min={1}
                  max={2000}
                  className="input"
                  value={grams}
                  onChange={(e) => setGrams(Math.max(0, Number(e.target.value)))}
                />
              </div>

              <div className="chip-row">
                {[
                  { label: '半份', mult: 0.5 },
                  { label: '整份', mult: 1 },
                  { label: '一份半', mult: 1.5 },
                  { label: '两份', mult: 2 },
                ].map((opt) => {
                  const g = Math.round(selectedFood.defaultPortionGrams * opt.mult);
                  return (
                    <button
                      key={opt.mult}
                      className={`chip ${grams === g ? 'active' : ''}`}
                      onClick={() => setGrams(g)}
                    >
                      {opt.label} ({g}g)
                    </button>
                  );
                })}
              </div>

              <div className="target-summary-grid" style={{ marginTop: 0 }}>
                <div className="target-box">
                  <div className="target-box-val" style={{ color: 'var(--primary-dark)' }}>
                    {selectedMacros.calories}
                  </div>
                  <div className="target-box-lbl">热量 kcal</div>
                </div>
                <div className="target-box">
                  <div className="target-box-val">{selectedMacros.protein}g</div>
                  <div className="target-box-lbl">蛋白质</div>
                </div>
                <div className="target-box">
                  <div className="target-box-val">{selectedMacros.carbs}g</div>
                  <div className="target-box-lbl">碳水</div>
                </div>
                <div className="target-box">
                  <div className="target-box-val">{selectedMacros.fat}g</div>
                  <div className="target-box-lbl">脂肪</div>
                </div>
              </div>

              {projectedOver > 0 && (
                <div className="status-banner danger">
                  <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                  <div>
                    <div className="status-banner-title">超标提醒</div>
                    <div>加入后今日热量将超出目标 {projectedOver} kcal，可适当减少份量。</div>
                  </div>
                </div>
              )}

              <button className="btn btn-primary" onClick={handleAddSelected}>
                <Check size={18} />
                记入{MEAL_CONFIG[mealType].label}（+{selectedMacros.calories} kcal）
              </button>
            </div>
          )}

          {tab === 'custom' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="field">
                <label>食物名称 *</label>
                <input
                  className="input"
                  placeholder="例如：全家鸡肉饭团 / 自制奶昔"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                />
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label>热量 (kcal) *</label>
                  <input
                    type="number"
                    className="input"
                    placeholder="如 320"
                    value={customKcal}
                    onChange={(e) => setCustomKcal(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>重量 (g)</label>
                  <input
                    type="number"
                    className="input"
                    placeholder="如 150"
                    value={customGrams}
                    onChange={(e) => setCustomGrams(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <div className="field">
                  <label>蛋白质 (g)</label>
                  <input
                    type="number"
                    className="input"
                    placeholder="0"
                    value={customProtein}
                    onChange={(e) => setCustomProtein(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>碳水 (g)</label>
                  <input
                    type="number"
                    className="input"
                    placeholder="0"
                    value={customCarbs}
                    onChange={(e) => setCustomCarbs(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>脂肪 (g)</label>
                  <input
                    type="number"
                    className="input"
                    placeholder="0"
                    value={customFat}
                    onChange={(e) => setCustomFat(e.target.value)}
                  />
                </div>
              </div>

              <button
                className="btn btn-primary"
                disabled={!customName.trim() || !Number(customKcal)}
                onClick={handleAddCustom}
                style={{ marginTop: 4 }}
              >
                <Check size={18} />
                保存到{MEAL_CONFIG[mealType].label}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
