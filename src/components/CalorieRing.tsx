import React from 'react';

interface CalorieRingProps {
  consumed: number;
  target: number;
}

export const CalorieRing: React.FC<CalorieRingProps> = ({ consumed, target }) => {
  const safeTarget = Math.max(1, target);
  const ratio = consumed / safeTarget;
  const clampedProgress = Math.min(1, ratio);
  const remaining = target - consumed;
  const isOver = remaining < 0;
  const isNear = !isOver && ratio >= 0.85;

  const size = 146;
  const strokeWidth = 12;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clampedProgress);

  const strokeColor = isOver ? '#EF4444' : isNear ? '#F59E0B' : '#10B981';

  return (
    <div className="ring-wrap" aria-label={`已摄入 ${consumed} 千卡，目标 ${target} 千卡`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--track-bg)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset 0.45s ease, stroke 0.25s ease' }}
        />
      </svg>
      <div className="ring-center">
        <span className="ring-sub">{isOver ? '已超标' : '还可摄入'}</span>
        <span className="ring-value" style={{ color: isOver ? 'var(--danger)' : 'var(--text)' }}>
          {Math.abs(Math.round(remaining))}
        </span>
        <span className="ring-unit">kcal · {Math.round(ratio * 100)}%</span>
      </div>
    </div>
  );
};
