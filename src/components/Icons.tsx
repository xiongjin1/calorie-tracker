import React from 'react';
import {
  Apple,
  Dumbbell,
  Flame,
  Moon,
  Scale,
  Sun,
  Sunrise,
} from 'lucide-react';
import type { FitnessGoal, MealType } from '../types';

export const MealIcon: React.FC<{ mealType: MealType; size?: number }> = ({
  mealType,
  size = 16,
}) => {
  const icons: Record<MealType, React.ReactNode> = {
    breakfast: <Sunrise size={size} strokeWidth={1.5} />,
    lunch: <Sun size={size} strokeWidth={1.5} />,
    dinner: <Moon size={size} strokeWidth={1.5} />,
    snack: <Apple size={size} strokeWidth={1.5} />,
  };
  return <span className="icon-box">{icons[mealType]}</span>;
};

export const GoalIcon: React.FC<{ goal: FitnessGoal; size?: number }> = ({
  goal,
  size = 16,
}) => {
  const icons: Record<FitnessGoal, React.ReactNode> = {
    cut: <Flame size={size} strokeWidth={1.5} />,
    maintain: <Scale size={size} strokeWidth={1.5} />,
    bulk: <Dumbbell size={size} strokeWidth={1.5} />,
  };
  return <span className="icon-box">{icons[goal]}</span>;
};

export const MacroDot: React.FC<{ type: 'protein' | 'carbs' | 'fat' }> = ({ type }) => {
  const color =
    type === 'protein'
      ? 'var(--primary)'
      : type === 'carbs'
        ? 'var(--blue)'
        : 'var(--amber)';
  return <span className="status-dot" style={{ background: color }} />;
};
