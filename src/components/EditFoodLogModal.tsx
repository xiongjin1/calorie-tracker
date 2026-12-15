import React, { useState } from 'react';
import { AlertTriangle, Check, Pencil, Trash2, X } from 'lucide-react';
import type { FoodLogEntry, MealType } from '../types';
import { MEAL_CONFIG } from '../utils/nutrition';

interface EditFoodLogModalProps {
  entry: FoodLogEntry;
  todayCalories: number;
  targetCalories: number;
  onClose: () => void;
  onSave: (updated: FoodLogEntry) => void;
  onDelete: (id: string) => void;
}

const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export const EditFoodLogModal: React.FC<EditFoodLogModalProps> = ({
  entry,
  todayCalories,
  targetCalories,
  onClose,
  onSave,
  onDelete,
}) => {
  const [mealType, setMealType] = useState<MealType>(entry.mealType);
  const [name, setName] = useState<string>(entry.name);
  const [gramsInput, setGramsInput] = useState<string>(String(entry.grams));
  const [caloriesInput, setCaloriesInput] = useState<string>(String(entry.calories));
  const [proteinInput, setProteinInput] = useState<string>(String(entry.protein));
  const [carbsInput, setCarbsInput] = useState<string>(String(entry.carbs));
  const [fatInput, setFatInput] = useState<string>(String(entry.fat));
  const [autoScale, setAutoScale] = useState<boolean>(true);

  // Preserve original per-gram reference for clean proportional scaling
  const origGrams = Math.max(1, entry.grams);

  const applyScaledGrams = (nextGrams: number) => {
    const safeG = Math.max(1, Math.min(5000, Math.round(nextGrams)));
    setGramsInput(String(safeG));
    if (autoScale) {
      const ratio = safeG / origGrams;
      setCaloriesInput(String(Math.round(entry.calories * ratio)));
      setProteinInput(String(Math.round(entry.protein * ratio * 10) / 10));
      setCarbsInput(String(Math.round(entry.carbs * ratio * 10) / 10));
      setFatInput(String(Math.round(entry.fat * ratio * 10) / 10));
    }
  };

  const handleGramsChange = (raw: string) => {
    const cleaned = raw.replace(/[^\d]/g, '').slice(0, 4);
    setGramsInput(cleaned);
    const num = Number(cleaned);
    if (cleaned && num > 0 && autoScale) {
      const ratio = Math.min(5000, num) / origGrams;
      setCaloriesInput(String(Math.round(entry.calories * ratio)));
      setProteinInput(String(Math.round(entry.protein * ratio * 10) / 10));
      setCarbsInput(String(Math.round(entry.carbs * ratio * 10) / 10));
      setFatInput(String(Math.round(entry.fat * ratio * 10) / 10));
    }
  };

  const parsedGrams = Math.max(1, Math.round(Number(gramsInput) || entry.grams));
  const parsedCalories = Math.max(0, Math.round(Number(caloriesInput) || 0));
  const parsedProtein = Math.max(0, Math.round((Number(proteinInput) || 0) * 10) / 10);
  const parsedCarbs = Math.max(0, Math.round((Number(carbsInput) || 0) * 10) / 10);
  const parsedFat = Math.max(0, Math.round((Number(fatInput) || 0) * 10) / 10);

  const projectedCalories = todayCalories - entry.calories + parsedCalories;
  const projectedOver = projectedCalories - targetCalories;

  const handleSubmit = () => {
    if (!name.trim()) return;
    onSave({
      ...entry,
      mealType,
      name: name.trim(),
      grams: parsedGrams,
      calories: parsedCalories,
      protein: parsedProtein,
      carbs: parsedCarbs,
      fat: parsedFat,
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">
            <Pencil size={16} style={{ verticalAlign: '-2px', marginRight: 6, color: '#10B981' }} />
            修改饮食记录
          </h3>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          {/* Meal selector */}
          <div className="field">
            <label>所属餐次</label>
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
          </div>

          <div className="field">
            <label>食物名称</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="输入食物名称"
            />
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label>食用克重 (g / ml)</label>
              <input
                type="text"
                inputMode="numeric"
                className="input"
                value={gramsInput}
                onChange={(e) => handleGramsChange(e.target.value)}
              />
            </div>
            <div className="field">
              <label>热量 (kcal)</label>
              <input
                type="number"
                className="input"
                min={0}
                value={caloriesInput}
                onChange={(e) => setCaloriesInput(e.target.value)}
              />
            </div>
          </div>

          {/* Quick portion scale buttons */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="chip-row">
              {[
                { label: '吃一半', mult: 0.5 },
                { label: '原记录', mult: 1 },
                { label: '一份半', mult: 1.5 },
                { label: '双倍', mult: 2 },
              ].map((opt) => {
                const targetG = Math.max(1, Math.round(origGrams * opt.mult));
                return (
                  <button
                    key={opt.mult}
                    className={`chip ${parsedGrams === targetG ? 'active' : ''}`}
                    style={{ fontSize: 12 }}
                    onClick={() => applyScaledGrams(targetG)}
                  >
                    {opt.label} ({targetG}g)
                  </button>
                );
              })}
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                color: 'var(--text-secondary)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={autoScale}
                onChange={(e) => setAutoScale(e.target.checked)}
                style={{ width: 15, height: 15, accentColor: '#10B981' }}
              />
              <span>修改克重时，自动按比例重算热量与三大营养素</span>
            </label>
          </div>

          {/* Macros direct edit */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
            <div className="field">
              <label>蛋白质 (g)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                className="input"
                value={proteinInput}
                onChange={(e) => setProteinInput(e.target.value)}
              />
            </div>
            <div className="field">
              <label>碳水 (g)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                className="input"
                value={carbsInput}
                onChange={(e) => setCarbsInput(e.target.value)}
              />
            </div>
            <div className="field">
              <label>脂肪 (g)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                className="input"
                value={fatInput}
                onChange={(e) => setFatInput(e.target.value)}
              />
            </div>
          </div>

          {/* Over-limit preview */}
          <div className={`status-banner ${projectedOver > 0 ? 'danger' : 'good'}`}>
            {projectedOver > 0 ? (
              <AlertTriangle size={18} style={{ flexShrink: 0 }} />
            ) : (
              <Check size={18} style={{ flexShrink: 0 }} />
            )}
            <div style={{ fontSize: 12 }}>
              {projectedOver > 0
                ? `修改后今日总热量将达 ${projectedCalories} kcal，超出目标 ${projectedOver} kcal`
                : `修改后今日累计 ${projectedCalories} kcal，距离上限还剩 ${Math.abs(projectedOver)} kcal`}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn btn-danger-soft"
              style={{ padding: '12px 14px' }}
              onClick={() => {
                onDelete(entry.id);
                onClose();
              }}
            >
              <Trash2 size={16} />
              删除
            </button>
            <button
              className="btn btn-primary"
              style={{ flex: 1 }}
              disabled={!name.trim()}
              onClick={handleSubmit}
            >
              <Check size={18} />
              保存修改
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
