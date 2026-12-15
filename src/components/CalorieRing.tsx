import React from 'react';

interface CalorieRingProps {
  consumed: number;
  target: number;
}

const TICK_COUNT = 36;

export const CalorieRing: React.FC<CalorieRingProps> = ({ consumed, target }) => {
  const safeTarget = Math.max(1, target);
  const ratio = consumed / safeTarget;
  const clampedProgress = Math.min(1, ratio);
  const remaining = target - consumed;
  const isOver = remaining < 0;
  const isNear = !isOver && ratio >= 0.85;

  const size = 152;
  const cx = size / 2;
  const cy = size / 2;
  const strokeWidth = 8;
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clampedProgress);

  const strokeColor = isOver
    ? 'var(--danger)'
    : isNear
      ? 'var(--amber)'
      : 'var(--primary)';

  // Signature detail: precision kitchen-scale radial ticks around outer rim
  const ticks = Array.from({ length: TICK_COUNT }, (_, i) => {
    const angle = (i * 360) / TICK_COUNT - 90;
    const rad = (angle * Math.PI) / 180;
    const isMajor = i % 9 === 0;
    const innerR = 68;
    const outerR = isMajor ? 74 : 71;
    const x1 = cx + innerR * Math.cos(rad);
    const y1 = cy + innerR * Math.sin(rad);
    const x2 = cx + outerR * Math.cos(rad);
    const y2 = cy + outerR * Math.sin(rad);
    return { x1, y1, x2, y2, isMajor, key: i };
  });

  return (
    <div className="ring-wrap" aria-label={`已摄入 ${consumed} 千卡，目标 ${target} 千卡`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Calibrated dial ticks */}
        {ticks.map((t) => (
          <line
            key={t.key}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke="var(--text-muted)"
            strokeOpacity={t.isMajor ? 0.45 : 0.2}
            strokeWidth={t.isMajor ? 1.4 : 1}
            strokeLinecap="round"
          />
        ))}

        {/* Track */}
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="var(--track-bg)"
          strokeWidth={strokeWidth}
        />

        {/* Progress arc */}
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${cx} ${cy})`}
          style={{
            transition: 'stroke-dashoffset 400ms cubic-bezier(0.22, 1, 0.36, 1), stroke 180ms ease',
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
