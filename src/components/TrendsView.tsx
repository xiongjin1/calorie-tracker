import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Check,
  Dumbbell,
  Scale,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  FoodLogEntry,
  NutritionTargets,
  SupplementLogMap,
  UserProfile,
  WaterMap,
  WeightEntry,
  WorkoutEntry,
} from '../types';
import { getDateOffsetStr, getTodayDateStr } from '../utils/nutrition';

interface TrendsViewProps {
  profile: UserProfile;
  targets: NutritionTargets;
  logs: FoodLogEntry[];
  workouts: WorkoutEntry[];
  weights: WeightEntry[];
  water: WaterMap;
  supplementLogs: SupplementLogMap;
  selectedDate: string;
  onSelectDateAndGoToday: (date: string) => void;
  onLogWeight: (weightKg: number, date: string) => void;
  onUpdateTargetWeight: (targetWeightKg: number) => void;
}

export const TrendsView: React.FC<TrendsViewProps> = ({
  profile,
  targets,
  logs,
  workouts,
  weights,
  water,
  supplementLogs,
  selectedDate,
  onSelectDateAndGoToday,
  onLogWeight,
  onUpdateTargetWeight,
}) => {
  const todayStr = getTodayDateStr();
  const [weightInput, setWeightInput] = useState<string>(String(profile.weightKg));
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetInput, setTargetInput] = useState<string>(
    String(profile.targetWeightKg || profile.weightKg)
  );

  // Sort weight records ascending by date
  const sortedWeights = useMemo(
    () => [...weights].sort((a, b) => a.date.localeCompare(b.date)),
    [weights]
  );

  const recentWeights = useMemo(() => sortedWeights.slice(-14), [sortedWeights]);

  // 7-day weekly report stats
  const weekStats = useMemo(() => {
    const days: Array<{
      date: string;
      label: string;
      kcal: number;
      protein: number;
      burned: number;
      waterMl: number;
    }> = [];

    for (let i = -6; i <= 0; i++) {
      const d = getDateOffsetStr(todayStr, i);
      const dLogs = logs.filter((l) => l.date === d);
      const kcal = dLogs.reduce((s, l) => s + l.calories, 0);
      const protein = Math.round(dLogs.reduce((s, l) => s + l.protein, 0) * 10) / 10;
      const burned = workouts
        .filter((w) => w.date === d)
        .reduce((s, w) => s + w.caloriesBurned, 0);
      days.push({
        date: d,
        label: i === 0 ? '今' : `${Number(d.slice(8))}日`,
        kcal,
        protein,
        burned,
        waterMl: water[d] || 0,
      });
    }

    const recordedDays = days.filter((d) => d.kcal > 0);
    const avgKcal =
      recordedDays.length > 0
        ? Math.round(
            recordedDays.reduce((s, d) => s + d.kcal, 0) / recordedDays.length
          )
        : 0;
    const avgProtein =
      recordedDays.length > 0
        ? Math.round(
            (recordedDays.reduce((s, d) => s + d.protein, 0) / recordedDays.length) *
              10
          ) / 10
        : 0;
    const proteinHitDays = recordedDays.filter(
      (d) => d.protein >= targets.protein * 0.9
    ).length;
    const overDays = recordedDays.filter((d) => {
      const budget =
        targets.calories + (profile.includeExerciseInBudget !== false ? d.burned : 0);
      return d.kcal > budget;
    }).length;
    const workoutDays = days.filter((d) => d.burned > 0).length;
    const totalBurned = days.reduce((s, d) => s + d.burned, 0);
    const supplementDays = days.filter(
      (d) => Array.isArray(supplementLogs[d.date]) && supplementLogs[d.date].length > 0
    ).length;

    return {
      days,
      recordedCount: recordedDays.length,
      avgKcal,
      avgProtein,
      proteinHitDays,
      overDays,
      workoutDays,
      totalBurned,
      supplementDays,
    };
  }, [logs, workouts, water, supplementLogs, todayStr, targets.calories, targets.protein, profile.includeExerciseInBudget]);

  // Weight SVG line chart calculation
  const chartSvg = useMemo(() => {
    if (recentWeights.length < 2) return null;
    const w = 320;
    const h = 110;
    const padX = 18;
    const padY = 16;

    const vals = recentWeights.map((p) => p.weightKg);
    const minV = Math.min(...vals) - 0.8;
    const maxV = Math.max(...vals) + 0.8;
    const span = Math.max(0.5, maxV - minV);

    const points = recentWeights.map((pt, idx) => {
      const x =
        padX + (idx / Math.max(1, recentWeights.length - 1)) * (w - padX * 2);
      const y = padY + (1 - (pt.weightKg - minV) / span) * (h - padY * 2);
      return { x, y, ...pt };
    });

    const linePath = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${h - padY} L ${points[0].x.toFixed(1)} ${h - padY} Z`;

    return { w, h, points, linePath, areaPath };
  }, [recentWeights]);

  const latestWeight =
    sortedWeights.length > 0
      ? sortedWeights[sortedWeights.length - 1].weightKg
      : profile.weightKg;
  const firstWeight =
    sortedWeights.length > 0 ? sortedWeights[0].weightKg : profile.weightKg;
  const weightDelta = Math.round((latestWeight - firstWeight) * 10) / 10;
  const targetWeight = profile.targetWeightKg || profile.weightKg;
  const toGoalDiff = Math.round((latestWeight - targetWeight) * 10) / 10;

  const bmiColor =
    targets.bmiCategory === '正常'
      ? '#059669'
      : targets.bmiCategory === '偏瘦'
        ? '#2563EB'
        : targets.bmiCategory === '超重'
          ? '#D97706'
          : '#DC2626';

  const handleSaveWeight = () => {
    const val = Number(weightInput);
    if (!val || val < 30 || val > 250) return;
    onLogWeight(Math.round(val * 10) / 10, todayStr);
  };

  const handleSaveTarget = () => {
    const val = Number(targetInput);
    if (!val || val < 30 || val > 250) return;
    onUpdateTargetWeight(Math.round(val * 10) / 10);
    setEditingTarget(false);
  };

  return (
    <>
      {/* Weight & BMI card */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Scale size={17} color="#10B981" />
            体重记录与 BMI 趋势
          </h2>
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              padding: '3px 9px',
              borderRadius: 999,
              background: 'var(--surface-soft)',
              border: '1px solid var(--border)',
              color: bmiColor,
            }}
          >
            BMI {targets.bmi} · {targets.bmiCategory}
          </span>
        </div>

        {/* Summary metrics */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 12 }}>
          <div className="target-box">
            <div className="target-box-val">{latestWeight}kg</div>
            <div className="target-box-lbl">当前体重</div>
          </div>
          <div
            className="target-box"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setTargetInput(String(targetWeight));
              setEditingTarget((v) => !v);
            }}
          >
            <div className="target-box-val" style={{ color: 'var(--primary-dark)' }}>
              {targetWeight}kg
            </div>
            <div className="target-box-lbl">目标体重 ✎</div>
          </div>
          <div className="target-box">
            <div
              className="target-box-val"
              style={{
                color: toGoalDiff === 0 ? '#059669' : '#2563EB',
                fontSize: 15,
              }}
            >
              {toGoalDiff === 0
                ? '已达成'
                : toGoalDiff > 0
                  ? `还差 -${toGoalDiff}kg`
                  : `还差 +${Math.abs(toGoalDiff)}kg`}
            </div>
            <div className="target-box-lbl">距离目标</div>
          </div>
        </div>

        {editingTarget && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input
              type="number"
              step="0.5"
              className="input"
              placeholder="设置目标体重 (kg)"
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
            />
            <button className="btn btn-primary" style={{ padding: '8px 14px' }} onClick={handleSaveTarget}>
              <Check size={16} />
            </button>
          </div>
        )}

        {/* Log today's weight */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          <input
            type="number"
            step="0.1"
            className="input"
            placeholder="输入今日空腹体重 (kg)"
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
          />
          <button
            className="btn btn-primary"
            style={{ whiteSpace: 'nowrap', padding: '10px 14px' }}
            onClick={handleSaveWeight}
          >
            记录今日体重
          </button>
        </div>

        {/* Weight SVG line chart */}
        {chartSvg ? (
          <div
            style={{
              background: 'var(--surface-soft)',
              borderRadius: 14,
              padding: '10px 8px 6px',
              border: '1px solid var(--border)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '0 8px 4px',
                fontSize: 11,
                color: 'var(--text-secondary)',
              }}
            >
              <span>近 {recentWeights.length} 次体重曲线</span>
              <span style={{ fontWeight: 700, color: weightDelta <= 0 ? '#059669' : '#2563EB' }}>
                {weightDelta <= 0 ? (
                  <TrendingDown size={12} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                ) : (
                  <TrendingUp size={12} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                )}
                累计变化 {weightDelta > 0 ? `+${weightDelta}` : weightDelta} kg
              </span>
            </div>
            <svg
              viewBox={`0 0 ${chartSvg.w} ${chartSvg.h}`}
              style={{ width: '100%', height: 118, display: 'block' }}
            >
              <defs>
                <linearGradient id="weightArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <path d={chartSvg.areaPath} fill="url(#weightArea)" />
              <path
                d={chartSvg.linePath}
                fill="none"
                stroke="#10B981"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {chartSvg.points.map((pt) => (
                <g key={pt.date}>
                  <circle cx={pt.x} cy={pt.y} r="3.6" fill="#fff" stroke="#059669" strokeWidth="2" />
                  <text
                    x={pt.x}
                    y={pt.y - 7}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="700"
                    fill="#14221B"
                  >
                    {pt.weightKg}
                  </text>
                </g>
              ))}
            </svg>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '0 10px',
                fontSize: 10,
                color: 'var(--text-muted)',
              }}
            >
              <span>{recentWeights[0].date.slice(5)}</span>
              <span>{recentWeights[recentWeights.length - 1].date.slice(5)}</span>
            </div>
          </div>
        ) : (
          <div className="empty-meal" style={{ background: 'var(--surface-soft)', borderRadius: 12 }}>
            再记录 1 天以上的体重，即可自动生成体重变化折线图 📈（中国成人 BMI 正常范围：18.5 - 23.9）
          </div>
        )}
      </div>

      {/* 7-day Weekly Report */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Award size={17} color="#F59E0B" />
            近 7 天饮食与运动周报
          </h2>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            已记录 {weekStats.recordedCount}/7 天
          </span>
        </div>

        <div className="form-grid-2" style={{ marginBottom: 14 }}>
          <div className="target-box" style={{ textAlign: 'left', padding: '11px 12px' }}>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>日均摄入热量</div>
            <div style={{ fontSize: 18, fontWeight: 800, marginTop: 3 }}>
              {weekStats.avgKcal} <span style={{ fontSize: 11, fontWeight: 600 }}>kcal</span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
              超标天数：{weekStats.overDays} 天
            </div>
          </div>

          <div className="target-box" style={{ textAlign: 'left', padding: '11px 12px' }}>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>日均蛋白质 / 达标率</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#059669', marginTop: 3 }}>
              {weekStats.avgProtein}g
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
              达标（≥90%）：{weekStats.proteinHitDays}/{Math.max(1, weekStats.recordedCount)} 天
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--blue-soft)',
            border: '1px solid #BFDBFE',
            borderRadius: 12,
            padding: '10px 12px',
            marginBottom: 14,
            fontSize: 12.5,
            color: '#1E40AF',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700 }}>
            <Dumbbell size={15} />
            锻炼 {weekStats.workoutDays} 天（消耗 {weekStats.totalBurned} kcal）
          </span>
          <span style={{ fontWeight: 800, color: '#059669' }}>
            💊 补剂打卡 {weekStats.supplementDays}/7 天
          </span>
        </div>

        {/* 7-day calorie bar chart */}
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4, display: 'flex', justifyContent: 'space-between' }}>
          <span>
            <Activity size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
            每日热量柱状图（点击柱子查看当天详情）
          </span>
          <span>基准 {targets.calories}</span>
        </div>
        <div className="trend-bars">
          {weekStats.days.map((d) => {
            const budget =
              targets.calories + (profile.includeExerciseInBudget !== false ? d.burned : 0);
            const pct = Math.min(100, Math.round((d.kcal / Math.max(1, budget * 1.15)) * 100));
            const over = d.kcal > budget;
            return (
              <div
                key={d.date}
                className={`trend-col ${d.date === selectedDate ? 'active' : ''}`}
                onClick={() => onSelectDateAndGoToday(d.date)}
                title={`${d.date}: 摄入 ${d.kcal} kcal / 蛋白 ${d.protein}g`}
              >
                <span style={{ fontSize: 10, color: over ? 'var(--danger)' : 'var(--text-muted)' }}>
                  {d.kcal > 0 ? d.kcal : ''}
                </span>
                <div className="trend-bar-wrap">
                  <div
                    className="trend-bar-fill"
                    style={{
                      height: `${d.kcal > 0 ? Math.max(8, pct) : 0}%`,
                      background: over
                        ? '#EF4444'
                        : d.date === selectedDate
                          ? '#059669'
                          : '#34D399',
                    }}
                  />
                </div>
                <span className="trend-day">{d.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
};
