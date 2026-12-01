import React, { useState } from 'react';
import { Bookmark, Copy, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { FavoriteFoodItem, FoodLogEntry, MealType } from '../types';
import { guessMealTypeByTime, MEAL_CONFIG } from '../utils/nutrition';

interface FavoritesViewProps {
  selectedDate: string;
  favorites: FavoriteFoodItem[];
  yesterdayHasLogs: boolean;
  onAddEntries: (entries: FoodLogEntry[]) => void;
  onRemoveFavorite: (id: string) => void;
  onCopyYesterdayLogs: () => void;
}

const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

const CURATED_COMBOS: Array<{
  title: string;
  tag: string;
  mealType: MealType;
  items: Array<{
    name: string;
    grams: number;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }>;
}> = [
  {
    title: '高蛋白减脂早餐',
    tag: '约 390 kcal · 蛋白 27g',
    mealType: 'breakfast',
    items: [
      { name: '水煮鸡蛋', grams: 110, calories: 158, protein: 14.6, carbs: 1.2, fat: 10.5 },
      { name: '脱脂牛奶', grams: 250, calories: 88, protein: 8.5, carbs: 12.5, fat: 0.5 },
      { name: '全麦吐司面包', grams: 60, calories: 148, protein: 6.3, carbs: 25.8, fat: 2.0 },
    ],
  },
  {
    title: '经典健身减脂午餐',
    tag: '约 430 kcal · 蛋白 45g',
    mealType: 'lunch',
    items: [
      { name: '糙米饭 / 杂粮饭', grams: 150, calories: 167, protein: 3.9, carbs: 34.5, fat: 1.4 },
      { name: '水煮 / 香煎鸡胸肉', grams: 150, calories: 200, protein: 36.9, carbs: 0.8, fat: 4.5 },
      { name: '水煮 / 清炒西兰花', grams: 180, calories: 65, protein: 5.4, carbs: 9.4, fat: 1.1 },
    ],
  },
  {
    title: '练后快速补蛋白加餐',
    tag: '约 220 kcal · 蛋白 24g',
    mealType: 'snack',
    items: [
      { name: '乳清蛋白粉（1勺）', grams: 30, calories: 114, protein: 22.8, carbs: 2.4, fat: 1.4 },
      { name: '香蕉', grams: 120, calories: 107, protein: 1.3, carbs: 27.4, fat: 0.4 },
    ],
  },
];

export const FavoritesView: React.FC<FavoritesViewProps> = ({
  selectedDate,
  favorites,
  yesterdayHasLogs,
  onAddEntries,
  onRemoveFavorite,
  onCopyYesterdayLogs,
}) => {
  const [mealType, setMealType] = useState<MealType>(guessMealTypeByTime());

  const handleQuickAddFavorite = (fav: FavoriteFoodItem) => {
    onAddEntries([
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: selectedDate,
        mealType,
        name: fav.name,
        grams: fav.grams,
        calories: fav.calories,
        protein: fav.protein,
        carbs: fav.carbs,
        fat: fav.fat,
        source: 'favorite',
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  const handleQuickAddCombo = (combo: (typeof CURATED_COMBOS)[number]) => {
    const now = new Date().toISOString();
    onAddEntries(
      combo.items.map((item, idx) => ({
        id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        date: selectedDate,
        mealType,
        ...item,
        source: 'favorite',
        createdAt: now,
      }))
    );
  };

  return (
    <>
      <div className="card">
        <div className="card-header" style={{ marginBottom: 10 }}>
          <h2 className="card-title">
            <Bookmark size={17} color="#10B981" />
            常用餐单与一键复吃
          </h2>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
          选择要一键记入的餐次：
        </div>
        <div className="chip-row" style={{ marginBottom: 12 }}>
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

        <button
          className="btn btn-soft"
          style={{ width: '100%' }}
          disabled={!yesterdayHasLogs}
          onClick={onCopyYesterdayLogs}
        >
          <Copy size={16} />
          {yesterdayHasLogs ? '一键复制昨日全部饮食到今天' : '昨日暂无饮食记录可复制'}
        </button>
      </div>

      {/* My Favorites */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">⭐ 我的收藏食物（{favorites.length}）</h3>
        </div>
        {favorites.length === 0 ? (
          <div className="empty-meal" style={{ background: 'var(--surface-soft)', borderRadius: 12 }}>
            在「今日热量」饮食列表中，点击任意食物右侧的 ⭐ 星标即可收藏到这里，下次一键复吃！
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {favorites.map((fav) => (
              <div
                key={fav.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 12,
                  border: '1px solid var(--border)',
                  background: 'var(--surface-soft)',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{fav.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {fav.grams}g · {fav.calories} kcal · 蛋白 {fav.protein}g
                  </div>
                </div>
                <button
                  className="btn btn-primary"
                  style={{ padding: '7px 11px', fontSize: 12 }}
                  onClick={() => handleQuickAddFavorite(fav)}
                >
                  <Plus size={14} /> 记一笔
                </button>
                <button
                  className="delete-btn"
                  aria-label="取消收藏"
                  onClick={() => onRemoveFavorite(fav.id)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Curated Nutrition Combos */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Sparkles size={16} color="#8B5CF6" />
            推荐高蛋白搭配模板
          </h3>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {CURATED_COMBOS.map((combo, idx) => (
            <div
              key={idx}
              style={{
                padding: '12px',
                borderRadius: 14,
                border: '1px solid var(--border)',
                background: 'var(--surface-soft)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>{combo.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--primary-dark)', fontWeight: 600 }}>
                    {combo.tag}
                  </div>
                </div>
                <button
                  className="btn btn-soft"
                  style={{ padding: '7px 12px', fontSize: 12 }}
                  onClick={() => handleQuickAddCombo(combo)}
                >
                  <Plus size={14} /> 一键加入
                </button>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {combo.items.map((it) => `${it.name} ${it.grams}g`).join(' + ')}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};
