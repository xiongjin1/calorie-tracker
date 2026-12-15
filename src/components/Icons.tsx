import React from 'react';
import {
  Apple,
  Beef,
  Droplet,
  Dumbbell,
  Flame,
  Moon,
  Scale,
  Sun,
  Sunrise,
  Wheat,
} from 'lucide-react';
import type { FitnessGoal, MealType } from '../types';

export const MealIcon: React.FC<{ mealType: MealType; size?: number; badge?: boolean }> = ({
  mealType,
  size = 15,
  badge = true,
}) => {
  const map: Record<MealType, { icon: React.ReactNode; tone: string }> = {
    breakfast: { icon: <Sunrise size={size} />, tone: 'amber' },
    lunch: { icon: <Sun size={size} />, tone: 'emerald' },
    dinner: { icon: <Moon size={size} />, tone: 'purple' },
    snack: { icon: <Apple size={size} />, tone: 'rose' },
  };
  const cfg = map[mealType];
  if (!badge) return <>{cfg.icon}</>;
  return <span className={`icon-badge ${cfg.tone}`}>{cfg.icon}</span>;
};

export const GoalIcon: React.FC<{ goal: FitnessGoal; size?: number; large?: boolean }> = ({
  goal,
  size = 15,
  large = false,
}) => {
  const map: Record<FitnessGoal, { icon: React.ReactNode; tone: string }> = {
    cut: { icon: <Flame size={size} />, tone: 'amber' },
    maintain: { icon: <Scale size={size} />, tone: 'emerald' },
    bulk: { icon: <Dumbbell size={size} />, tone: 'blue' },
  };
  const cfg = map[goal];
  return (
    <span className={`${large ? 'icon-badge-lg' : 'icon-badge'} ${cfg.tone}`}>
      {cfg.icon}
    </span>
  );
};

export const MacroIcon: React.FC<{ type: 'protein' | 'carbs' | 'fat'; size?: number }> = ({
  type,
  size = 14,
}) => {
  if (type === 'protein') {
    return (
      <span className="icon-badge emerald" style={{ width: 22, height: 22, borderRadius: 7 }}>
        <Beef size={size} />
      </span>
    );
  }
  if (type === 'carbs') {
    return (
      <span className="icon-badge blue" style={{ width: 20, height: 20, borderRadius: 6 }}>
        <Wheat size={size - 1} />
      </span>
    );
  }
  return (
    <span className="icon-badge amber" style={{ width: 20, height: 20, borderRadius: 6 }}>
      <Droplet size={size - 1} />
    </span>
  );
};
