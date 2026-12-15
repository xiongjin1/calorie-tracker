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

  const size = 152;
  const strokeWidth = 10;
  const radius = (size - strokeWidth - 4) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clampedProgress);

  const strokeColor = isOver ? '#E5484D' : isNear ? '#E69119' : '#0F9D6E';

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
          style={{
            transition: 'stroke-dashoffset 0.5s cubic-bezier(0.22, 1, 0.36, 1), stroke 0.25s ease',
            filter: `drop-shadow(0 2px 6px ${strokeColor}44)`,
          }}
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
