import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  Droplets,
  Dumbbell,
  Flame,
  History,
  Moon,
  Pencil,
  Pill,
  Plus,
  Search,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type {
  FavoriteFoodItem,
  FoodLogEntry,
  MealType,
  NutritionTargets,
  SupplementItem,
  UserProfile,
  WorkoutEntry,
} from '../types';
import {
  formatFriendlyDate,
  getDateOffsetStr,
  getTodayDateStr,
  GOAL_CONFIG,
  guessMealTypeByTime,
  MEAL_CONFIG,
} from '../utils/nutrition';
import { CalorieRing } from './CalorieRing';
import { GoalIcon, MacroDot, MealIcon } from './Icons';

interface TodayViewProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  profile: UserProfile;
  targets: NutritionTargets;
  allLogs: FoodLogEntry[];
  dayWorkouts: WorkoutEntry[];
  waterMl: number;
  supplements: SupplementItem[];
  checkedSupplementIds: string[];
  isDarkTheme: boolean;
  favorites: FavoriteFoodItem[];
  onDeleteLog: (id: string) => void;
  onEditLog: (entry: FoodLogEntry) => void;
  onQuickChangeMealType: (id: string, mealType: MealType) => void;
  onQuickReAddFood: (entry: FoodLogEntry, mealType: MealType) => void;
  onToggleFavoriteFromLog: (entry: FoodLogEntry) => void;
  onCopyYesterdayLogs: () => void;
  onOpenPhotoModal: (mealType?: MealType) => void;
  onOpenSearchModal: (mealType?: MealType) => void;
  onOpenWorkoutModal: () => void;
  onDeleteWorkout: (id: string) => void;
  onToggleIncludeExercise: () => void;
  onAdjustWater: (deltaMl: number) => void;
  onSetWater: (totalMl: number) => void;
  onToggleSupplement: (supplementId: string) => void;
  onAddSupplement: (name: string) => void;
  onRemoveSupplement: (supplementId: string) => void;
  onToggleDarkTheme: () => void;
  onGoToProfile: () => void;
}

const MEAL_ORDER: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export const TodayView: React.FC<TodayViewProps> = ({
  selectedDate,
  onSelectDate,
  profile,
  targets,
  allLogs,
  dayWorkouts,
  waterMl,
  supplements,
  checkedSupplementIds,
  isDarkTheme,
  favorites,
  onDeleteLog,
  onEditLog,
  onQuickChangeMealType,
  onQuickReAddFood,
  onToggleFavoriteFromLog,
  onCopyYesterdayLogs,
  onOpenPhotoModal,
  onOpenSearchModal,
  onOpenWorkoutModal,
  onDeleteWorkout,
  onToggleIncludeExercise,
  onAdjustWater,
  onSetWater,
  onToggleSupplement,
  onAddSupplement,
  onRemoveSupplement,
  onToggleDarkTheme,
  onGoToProfile,
}) => {
  const [showCustomWater, setShowCustomWater] = useState(false);
  const [customWaterInput, setCustomWaterInput] = useState('');
  const [showManageSupps, setShowManageSupps] = useState(false);
  const [newSuppName, setNewSuppName] = useState('');
  const [quickAddMeal, setQuickAddMeal] = useState<MealType>(() => guessMealTypeByTime());
  const todayStr = getTodayDateStr();
  const isToday = selectedDate === todayStr;

  const dayLogs = useMemo(
    () => allLogs.filter((l) => l.date === selectedDate),
    [allLogs, selectedDate]
  );

  const yesterdayStr = getDateOffsetStr(selectedDate, -1);
  const yesterdayHasLogs = useMemo(
    () => allLogs.some((l) => l.date === yesterdayStr),
    [allLogs, yesterdayStr]
  );

  // Deduplicated history of previously eaten foods (most recent first) for 1-tap re-add
  const recentFoods = useMemo(() => {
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
    return Array.from(seen.values()).slice(0, 12);
  }, [allLogs]);

  const totals = useMemo(() => {
    return dayLogs.reduce(
      (acc, item) => ({
        calories: acc.calories + item.calories,
        protein: Math.round((acc.protein + item.protein) * 10) / 10,
        carbs: Math.round((acc.carbs + item.carbs) * 10) / 10,
        fat: Math.round((acc.fat + item.fat) * 10) / 10,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [dayLogs]);

  const exerciseBurn = useMemo(
    () => dayWorkouts.reduce((sum, w) => sum + w.caloriesBurned, 0),
    [dayWorkouts]
  );
  const workedOut = dayWorkouts.length > 0;
  const includeExercise = profile.includeExerciseInBudget !== false;
  const effectiveTargetCalories =
    targets.calories + (includeExercise ? exerciseBurn : 0);
  const effectiveWaterTarget = targets.waterMl + (workedOut ? 500 : 0);

  const diff = totals.calories - effectiveTargetCalories;
  const ratio = totals.calories / Math.max(1, effectiveTargetCalories);
  const proteinRemaining = Math.max(
    0,
    Math.round((targets.protein - totals.protein) * 10) / 10
  );
  const proteinPercent = Math.min(
    100,
    Math.round((totals.protein / Math.max(1, targets.protein)) * 100)
  );
  const carbsPercent = Math.min(
    100,
    Math.round((totals.carbs / Math.max(1, targets.carbs)) * 100)
  );
  const fatPercent = Math.min(
    100,
    Math.round((totals.fat / Math.max(1, targets.fat)) * 100)
  );
  const waterPercent = Math.min(
    100,
    Math.round((waterMl / Math.max(1, effectiveWaterTarget)) * 100)
  );

  const goalMeta = GOAL_CONFIG[profile.goal];

  // Status banner ("吃超没有"提醒)
  let statusType: 'good' | 'warn' | 'danger' = 'good';
  let statusTitle = '热量控制平稳';
  let statusDesc = `距今日${workedOut && includeExercise ? '（含运动抵扣）' : ''}上限还剩 ${Math.abs(diff)} kcal`;

  if (totals.calories === 0) {
    statusType = 'good';
    statusTitle = '今日尚未记录饮食';
    statusDesc = `当前目标为${goalMeta.label}，今日预算 ${effectiveTargetCalories} kcal，蛋白质 ${targets.protein}g`;
  } else if (diff > 0) {
    statusType = 'danger';
    statusTitle = `已超出今日目标 ${diff} kcal`;
    const walkMins = Math.max(10, Math.round(diff / 5));
    statusDesc =
      profile.goal === 'bulk'
        ? `超出增肌计划 ${diff} kcal，建议控制高油高糖食物`
        : `建议减少后续碳水或零食，或快走约 ${walkMins} 分钟消耗多余热量`;
  } else if (ratio >= 0.85) {
    statusType = 'warn';
    statusTitle = `接近今日上限，剩余 ${Math.abs(diff)} kcal`;
    statusDesc =
      proteinRemaining > 15
        ? `热量额度不多，蛋白质还差 ${proteinRemaining}g，建议补充鸡胸肉、虾仁或蛋白粉`
        : '临近今日预算，晚餐或加餐建议以低卡蔬菜和优质蛋白为主';
  }

  const isFavorited = (entry: FoodLogEntry) =>
    favorites.some((f) => f.name === entry.name && f.grams === entry.grams);

  return (
    <>
      {/* Top date switcher & goal badge */}
      <div className="top-header">
        <div className="date-switcher">
          <button
            className="icon-btn"
            aria-label="前一天"
            onClick={() => onSelectDate(getDateOffsetStr(selectedDate, -1))}
          >
            <ChevronLeft size={18} />
          </button>
          <span className="date-label">{formatFriendlyDate(selectedDate)}</span>
          <button
            className="icon-btn"
            aria-label="后一天"
            disabled={isToday}
            onClick={() => onSelectDate(getDateOffsetStr(selectedDate, 1))}
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            className="goal-pill"
            style={{ padding: '0 8px' }}
            aria-label={isDarkTheme ? '切换浅色模式' : '切换深色模式'}
            title={isDarkTheme ? '切换浅色模式' : '切换深色模式'}
            onClick={onToggleDarkTheme}
          >
            {isDarkTheme ? (
              <Sun size={16} strokeWidth={1.5} color="var(--text-secondary)" />
            ) : (
              <Moon size={16} strokeWidth={1.5} color="var(--text-secondary)" />
            )}
          </button>
          <button className="goal-pill" onClick={onGoToProfile}>
            <GoalIcon goal={profile.goal} size={15} />
            <span>{goalMeta.label}</span>
            <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
              {profile.weightKg}kg
            </span>
          </button>
        </div>
      </div>

      {/* Only show alert banner when approaching limit or overeating */}
      {statusType !== 'good' && (
        <div className={`status-banner ${statusType}`} role="status">
          {statusType === 'danger' ? (
            <AlertTriangle size={16} strokeWidth={1.5} style={{ flexShrink: 0, marginTop: 2 }} />
          ) : (
            <Flame size={16} strokeWidth={1.5} style={{ flexShrink: 0, marginTop: 2 }} />
          )}
          <div>
            <div className="status-banner-title">{statusTitle}</div>
            <div>{statusDesc}</div>
          </div>
        </div>
      )}

      {/* Hero calorie & macro card */}
      <div className="card hero-card">
        {statusType === 'good' && (
          <div className="hero-meta-row">
            <span>
              <span className="hero-status-dot" />
              {totals.calories === 0
                ? `${goalMeta.label} · 预算 ${effectiveTargetCalories} kcal`
                : `距上限剩余 ${Math.abs(diff)} kcal`}
            </span>
            <span>蛋白目标 {targets.protein}g</span>
          </div>
        )}
        <div className="hero-grid">
          <CalorieRing consumed={totals.calories} target={effectiveTargetCalories} />
          <div className="hero-stats">
            <div className="stat-row">
              <span className="stat-label">今日预算</span>
              <span className="stat-num">{effectiveTargetCalories} kcal</span>
            </div>
            <div className="stat-row">
              <span className="stat-label">饮食摄入</span>
              <span
                className="stat-num"
                style={{ color: diff > 0 ? 'var(--danger)' : 'var(--text)' }}
              >
                {totals.calories} kcal
              </span>
            </div>
            <div className="stat-row">
              <span className="stat-label">运动消耗</span>
              <span
                className="stat-num"
                style={{ color: exerciseBurn > 0 ? 'var(--primary)' : 'var(--text-muted)' }}
              >
                {exerciseBurn > 0 ? `-${exerciseBurn} kcal` : '未锻炼'}
              </span>
            </div>
          </div>
        </div>

        {/* Macro progress section - Protein highlighted */}
        <div className="macro-section">
          <div className="macro-protein-box">
            <div className="macro-row-head">
              <span className="macro-name">
                <MacroDot type="protein" />
                蛋白质
              </span>
              <span className="macro-values">
                <strong>{totals.protein}g</strong> / {targets.protein}g · {proteinPercent}%
              </span>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${proteinPercent}%`,
                  background: 'var(--primary)',
                }}
              />
            </div>
            <div className="macro-tip">
              {proteinRemaining <= 0
                ? '今日蛋白质已达标'
                : `还差 ${proteinRemaining}g，约 ${Math.max(1, Math.round(proteinRemaining / 24))} 块100g鸡胸肉或 ${Math.max(1, Math.round(proteinRemaining / 7))} 个鸡蛋`}
            </div>
          </div>

          <div className="macro-sub-grid">
            <div className="macro-mini-card">
              <div className="macro-row-head">
                <span className="macro-name" style={{ fontSize: 12 }}>
                  <MacroDot type="carbs" />
                  碳水
                </span>
                <span className="macro-values">
                  <strong>{totals.carbs}</strong>/{targets.carbs}g
                </span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${carbsPercent}%`, background: 'var(--blue)' }}
                />
              </div>
            </div>

            <div className="macro-mini-card">
              <div className="macro-row-head">
                <span className="macro-name" style={{ fontSize: 12 }}>
                  <MacroDot type="fat" />
                  脂肪
                </span>
                <span className="macro-values">
                  <strong>{totals.fat}</strong>/{targets.fat}g
                </span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${fatPercent}%`, background: 'var(--amber)' }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Today's Workout Toggle & Burn Card */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Dumbbell size={16} strokeWidth={1.5} color="var(--text-secondary)" />
            今日锻炼
          </h3>
          <span style={{ fontSize: 12, color: workedOut ? 'var(--primary)' : 'var(--text-muted)' }}>
            {workedOut ? `消耗 ${exerciseBurn} kcal` : '休息日'}
          </span>
        </div>

        <div className="segment-group" style={{ marginBottom: workedOut ? 12 : 0 }}>
          <button
            className={`segment-btn ${!workedOut ? 'active' : ''}`}
            onClick={() => {
              if (workedOut) {
                dayWorkouts.forEach((w) => onDeleteWorkout(w.id));
              }
            }}
          >
            今日休息
          </button>
          <button
            className={`segment-btn ${workedOut ? 'active' : ''}`}
            onClick={onOpenWorkoutModal}
          >
            {workedOut ? '再记一项锻炼' : '记录今日锻炼'}
          </button>
        </div>

        {workedOut && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {dayWorkouts.map((w) => (
              <div
                key={w.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: 'var(--surface-soft)',
                  border: '1px solid var(--border)',
                  fontSize: 13,
                }}
              >
                <div>
                  <span style={{ fontWeight: 500 }}>{w.name}</span>
                  <span style={{ color: 'var(--text-muted)', marginLeft: 8, fontSize: 12 }}>
                    {w.minutes} 分钟
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontWeight: 500, color: 'var(--primary)' }}>
                    -{w.caloriesBurned} kcal
                  </span>
                  <button
                    className="delete-btn"
                    aria-label={`删除 ${w.name}`}
                    onClick={() => onDeleteWorkout(w.id)}
                  >
                    <Trash2 size={14} strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            ))}

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 12,
                color: 'var(--text-secondary)',
                paddingTop: 4,
                cursor: 'pointer',
              }}
            >
              <span>将运动消耗计入今日可吃额度</span>
              <input
                type="checkbox"
                checked={includeExercise}
                onChange={onToggleIncludeExercise}
                style={{ width: 16, height: 16, accentColor: 'var(--primary)' }}
              />
            </label>
          </div>
        )}
      </div>

      {/* Water Intake Card */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Droplets size={16} strokeWidth={1.5} color="var(--text-secondary)" />
            今日饮水
          </h3>
          <span
            style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', cursor: 'pointer' }}
            onClick={() => setShowCustomWater((v) => !v)}
            title="点击自定义饮水量"
          >
            {waterMl} / {effectiveWaterTarget} ml
          </span>
        </div>

        <div className="progress-track" style={{ marginBottom: 12 }}>
          <div
            className="progress-fill"
            style={{
              width: `${waterPercent}%`,
              background: 'var(--primary)',
            }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {workedOut
                ? '锻炼日目标已加 500ml'
                : `按 35ml/kg 推荐 · ${waterPercent}%`}
            </span>
            <button
              className={`chip ${showCustomWater ? 'active' : ''}`}
              onClick={() => setShowCustomWater((v) => !v)}
            >
              {showCustomWater ? '收起' : '自定义'}
            </button>
          </div>

          <div className="chip-row">
            <button
              className="chip"
              disabled={waterMl <= 0}
              onClick={() => onAdjustWater(-100)}
              aria-label="减少100毫升"
            >
              -100ml
            </button>
            {[100, 250, 350, 500].map((ml) => (
              <button
                key={ml}
                className="chip"
                onClick={() => onAdjustWater(ml)}
              >
                +{ml}ml
              </button>
            ))}
          </div>

          {showCustomWater && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--surface-soft)',
                border: '1px solid var(--border)',
                borderRadius: 10,
                padding: 8,
              }}
            >
              <input
                type="text"
                inputMode="numeric"
                className="input"
                style={{ flex: 1, minHeight: 34, padding: '4px 8px', fontSize: 13, minWidth: 0 }}
                placeholder="输入毫升数"
                value={customWaterInput}
                onChange={(e) => setCustomWaterInput(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
              />
              <button
                className="chip active"
                disabled={!Number(customWaterInput)}
                onClick={() => {
                  const val = Number(customWaterInput);
                  if (val > 0) {
                    onAdjustWater(val);
                    setCustomWaterInput('');
                  }
                }}
              >
                加上
              </button>
              <button
                className="chip"
                disabled={!Number(customWaterInput) || waterMl <= 0}
                onClick={() => {
                  const val = Number(customWaterInput);
                  if (val > 0) {
                    onAdjustWater(-val);
                    setCustomWaterInput('');
                  }
                }}
              >
                减去
              </button>
              <button
                className="chip"
                disabled={customWaterInput === ''}
                onClick={() => {
                  const val = Number(customWaterInput);
                  if (Number.isFinite(val)) {
                    onSetWater(val);
                    setCustomWaterInput('');
                  }
                }}
              >
                设为总量
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Customizable Daily Supplements Check-in Card */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Pill size={16} strokeWidth={1.5} color="var(--text-secondary)" />
            今日补剂
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {checkedSupplementIds.length}/{supplements.length}
            </span>
            <button
              className={`chip ${showManageSupps ? 'active' : ''}`}
              onClick={() => setShowManageSupps((v) => !v)}
            >
              {showManageSupps ? '完成' : '编辑'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {supplements.map((item) => {
            const checked = checkedSupplementIds.includes(item.id);
            return (
              <div
                key={item.id}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                <button
                  className={`chip ${checked ? 'active' : ''}`}
                  onClick={() => onToggleSupplement(item.id)}
                >
                  {item.name}
                </button>
                {showManageSupps && supplements.length > 1 && (
                  <button
                    className="icon-btn"
                    style={{ width: 24, height: 24, color: 'var(--danger)' }}
                    aria-label={`删除补剂 ${item.name}`}
                    onClick={() => onRemoveSupplement(item.id)}
                  >
                    <X size={14} strokeWidth={1.5} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {showManageSupps && (
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <input
              className="input"
              style={{ flex: 1, minHeight: 36, padding: '6px 10px', fontSize: 13 }}
              placeholder="新增补剂名称"
              value={newSuppName}
              onChange={(e) => setNewSuppName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newSuppName.trim()) {
                  onAddSupplement(newSuppName.trim());
                  setNewSuppName('');
                }
              }}
            />
            <button
              className="btn btn-primary"
              style={{ height: 36, padding: '0 14px', fontSize: 13 }}
              disabled={!newSuppName.trim()}
              onClick={() => {
                if (newSuppName.trim()) {
                  onAddSupplement(newSuppName.trim());
                  setNewSuppName('');
                }
              }}
            >
              添加
            </button>
          </div>
        )}
      </div>

      {/* Quick actions */}
      <div className="quick-actions">
        <button className="btn btn-primary" onClick={() => onOpenPhotoModal()}>
          <Camera size={16} strokeWidth={1.5} />
          拍照识热量
        </button>
        <button className="btn btn-secondary" onClick={() => onOpenSearchModal()}>
          <Search size={16} strokeWidth={1.5} />
          搜食物记录
        </button>
      </div>

      {/* Previously Eaten 1-Tap Quick Re-Add Strip */}
      {recentFoods.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <History size={16} strokeWidth={1.5} color="var(--text-secondary)" />
              吃过的食物
            </h3>
            <select
              aria-label="一键添加目标餐次"
              value={quickAddMeal}
              onChange={(e) => setQuickAddMeal(e.target.value as MealType)}
              style={{
                fontSize: 12,
                fontWeight: 500,
                padding: '4px 8px',
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'var(--surface-soft)',
                color: 'var(--text-secondary)',
                outline: 'none',
              }}
            >
              {MEAL_ORDER.map((m) => (
                <option key={m} value={m}>
                  加到{MEAL_CONFIG[m].label}
                </option>
              ))}
            </select>
          </div>

          <div className="chip-row">
            {recentFoods.map(({ entry }) => (
              <button
                key={`${entry.name}-${entry.grams}-${entry.calories}`}
                onClick={() => onQuickReAddFood(entry, quickAddMeal)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 2,
                  padding: '8px 12px',
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  background: 'var(--surface-soft)',
                  cursor: 'pointer',
                  flexShrink: 0,
                  minWidth: 112,
                  maxWidth: 160,
                  textAlign: 'left',
                }}
              >
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 500,
                    color: 'var(--text)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    width: '100%',
                  }}
                >
                  {entry.name}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {entry.grams}g · {entry.calories} kcal
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Copy yesterday shortcut when yesterday has logs */}
      {yesterdayHasLogs && dayLogs.length === 0 && (
        <button
          className="btn btn-soft"
          style={{ width: '100%', padding: '10px 14px', fontSize: 13 }}
          onClick={onCopyYesterdayLogs}
        >
          <Copy size={15} />
          一键复制昨日饮食记录
        </button>
      )}

      {/* Meal sections */}
      <div className="meal-group">
        {MEAL_ORDER.map((mealType) => {
          const meta = MEAL_CONFIG[mealType];
          const entries = dayLogs.filter((l) => l.mealType === mealType);
          const mealKcal = entries.reduce((sum, e) => sum + e.calories, 0);

          return (
            <div key={mealType} className="meal-card">
              <div className="meal-head">
                <div className="meal-head-left">
                  <MealIcon mealType={mealType} />
                  <span>{meta.label}</span>
                </div>
                <div className="meal-head-right">
                  <span>{mealKcal} kcal</span>
                  <button
                    className="meal-add-mini"
                    title={`添加${meta.label}`}
                    onClick={() => onOpenSearchModal(mealType)}
                  >
                    <Plus size={15} />
                  </button>
                </div>
              </div>

              {entries.length === 0 ? (
                <div className="empty-meal">暂无记录</div>
              ) : (
                entries.map((entry) => {
                  const fav = isFavorited(entry);
                  return (
                    <div key={entry.id} className="food-row">
                      {entry.imageThumb ? (
                        <img
                          src={entry.imageThumb}
                          alt={entry.name}
                          className="food-thumb"
                        />
                      ) : (
                        <div className="food-thumb-placeholder">
                          <MealIcon mealType={mealType} size={16} />
                        </div>
                      )}
                      <div
                        className="food-info"
                        style={{ cursor: 'pointer' }}
                        onClick={() => onEditLog(entry)}
                        title="点击修改这条记录"
                      >
                        <div className="food-name-line">
                          <span className="food-name">{entry.name}</span>
                          {(entry.source === 'ai-photo' || entry.source === 'demo-photo') && (
                            <span className="badge-ai">AI</span>
                          )}
                        </div>
                        <div className="food-meta" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <select
                            aria-label={`修改 ${entry.name} 的餐次`}
                            value={entry.mealType}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              e.stopPropagation();
                              onQuickChangeMealType(entry.id, e.target.value as MealType);
                            }}
                            style={{
                              fontSize: 11,
                              fontWeight: 500,
                              padding: '1px 6px',
                              borderRadius: 4,
                              border: '1px solid var(--border)',
                              background: 'var(--surface-soft)',
                              color: 'var(--text-secondary)',
                              cursor: 'pointer',
                            }}
                          >
                            {MEAL_ORDER.map((m) => (
                              <option key={m} value={m}>
                                {MEAL_CONFIG[m].label}
                              </option>
                            ))}
                          </select>
                          <span>
                            {entry.grams}g · 蛋白 {entry.protein}g · 碳水 {entry.carbs}g · 脂{' '}
                            {entry.fat}g
                          </span>
                        </div>
                      </div>
                      <div
                        className="food-kcal"
                        style={{ cursor: 'pointer' }}
                        onClick={() => onEditLog(entry)}
                      >
                        <div className="food-kcal-num">{entry.calories}</div>
                        <div className="food-kcal-unit">kcal</div>
                      </div>
                      <button
                        className="delete-btn"
                        aria-label={`修改 ${entry.name}`}
                        title="修改记录"
                        onClick={() => onEditLog(entry)}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        className="delete-btn"
                        style={{ color: fav ? '#F59E0B' : undefined }}
                        aria-label={fav ? '已收藏到常用' : '收藏到常用'}
                        title={fav ? '已在常用餐单中' : '收藏到常用餐单'}
                        onClick={() => onToggleFavoriteFromLog(entry)}
                      >
                        <Star size={15} fill={fav ? '#F59E0B' : 'none'} />
                      </button>
                      <button
                        className="delete-btn"
                        aria-label={`删除 ${entry.name}`}
                        onClick={() => onDeleteLog(entry.id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          );
        })}
      </div>
    </>
  );
};
