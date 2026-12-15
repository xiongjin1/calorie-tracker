import React, { useState } from 'react';
import { Check, Dumbbell, Flame, X } from 'lucide-react';
import type { WorkoutEntry, WorkoutTypeId } from '../types';
import { calculateWorkoutBurn, WORKOUT_PRESETS } from '../utils/nutrition';

interface WorkoutModalProps {
  selectedDate: string;
  weightKg: number;
  onClose: () => void;
  onAddWorkout: (entry: WorkoutEntry) => void;
}

export const WorkoutModal: React.FC<WorkoutModalProps> = ({
  selectedDate,
  weightKg,
  onClose,
  onAddWorkout,
}) => {
  const [selectedType, setSelectedType] = useState<WorkoutTypeId>('strength');
  const [minutes, setMinutes] = useState<number>(45);
  const [customName, setCustomName] = useState('');
  const [customKcal, setCustomKcal] = useState('250');

  const activePreset = WORKOUT_PRESETS.find((p) => p.typeId === selectedType);

  const handleSelectPreset = (typeId: WorkoutTypeId) => {
    setSelectedType(typeId);
    const preset = WORKOUT_PRESETS.find((p) => p.typeId === typeId);
    if (preset) {
      setMinutes(preset.defaultMinutes);
    }
  };

  const estimatedBurn =
    selectedType === 'custom'
      ? Math.max(0, Math.round(Number(customKcal) || 0))
      : calculateWorkoutBurn(activePreset?.met || 5, weightKg, minutes);

  const handleSave = () => {
    if (estimatedBurn <= 0) return;
    const isCustom = selectedType === 'custom';
    const name = isCustom
      ? customName.trim() || '自定义锻炼'
      : activePreset?.name || '锻炼';
    const met = isCustom
      ? Math.round((estimatedBurn / (Math.max(30, weightKg) * (Math.max(1, minutes) / 60))) * 10) / 10
      : activePreset?.met || 5;

    onAddWorkout({
      id: `wk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: selectedDate,
      typeId: selectedType,
      name,
      minutes: Math.max(1, Math.round(minutes)),
      met,
      caloriesBurned: estimatedBurn,
      createdAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">
            <Dumbbell size={18} style={{ verticalAlign: '-3px', marginRight: 6, color: '#10B981' }} />
            记录今日锻炼
          </h3>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <div className="field">
            <label>选择运动类型（基于国际 MET 代谢当量标准计算）</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {WORKOUT_PRESETS.map((p) => (
                <button
                  key={p.typeId}
                  className={`segment-btn ${selectedType === p.typeId ? 'active' : ''}`}
                  style={{
                    textAlign: 'left',
                    padding: '10px 11px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: 13,
                  }}
                  onClick={() => handleSelectPreset(p.typeId)}
                >
                  <span>
                    {p.emoji} {p.name}
                  </span>
                  <span style={{ fontSize: 11, opacity: 0.7 }}>{p.met} MET</span>
                </button>
              ))}
              <button
                className={`segment-btn ${selectedType === 'custom' ? 'active' : ''}`}
                style={{ textAlign: 'left', padding: '10px 11px', fontSize: 13 }}
                onClick={() => setSelectedType('custom')}
              >
                ✏️ 手表/自定义消耗
              </button>
            </div>
          </div>

          {selectedType === 'custom' ? (
            <div className="form-grid-2">
              <div className="field">
                <label>运动名称</label>
                <input
                  className="input"
                  placeholder="如：羽毛球 / 椭圆机"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                />
              </div>
              <div className="field">
                <label>消耗热量 (kcal)</label>
                <input
                  type="number"
                  className="input"
                  min={1}
                  value={customKcal}
                  onChange={(e) => setCustomKcal(e.target.value)}
                />
              </div>
            </div>
          ) : (
            <div className="field">
              <label>锻炼时长（分钟）</label>
              <input
                type="number"
                className="input"
                min={5}
                max={300}
                value={minutes}
                onChange={(e) => setMinutes(Math.max(1, Number(e.target.value)))}
              />
              <div className="chip-row" style={{ marginTop: 6 }}>
                {[15, 20, 30, 45, 60, 90].map((m) => (
                  <button
                    key={m}
                    className={`chip ${minutes === m ? 'active' : ''}`}
                    onClick={() => setMinutes(m)}
                  >
                    {m} 分钟
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Calculation preview */}
          <div className="status-banner good">
            <Flame size={20} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <div className="status-banner-title">预计额外消耗 {estimatedBurn} kcal</div>
              <div style={{ fontSize: 12 }}>
                {selectedType === 'custom'
                  ? '以你输入的运动手表或自定义消耗为准，同时今日饮水目标会自动 +500ml。'
                  : `公式：${activePreset?.met} MET × ${weightKg}kg × (${minutes}÷60)小时 ≈ ${estimatedBurn} kcal；锻炼日饮水目标自动 +500ml。`}
              </div>
            </div>
          </div>

          <button className="btn btn-primary" onClick={handleSave} disabled={estimatedBurn <= 0}>
            <Check size={18} />
            确认打卡（消耗 {estimatedBurn} kcal）
          </button>
        </div>
      </div>
    </div>
  );
};
