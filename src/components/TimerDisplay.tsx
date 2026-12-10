import React, { useEffect, useRef } from 'react';
import { formatMs } from '../data/provinces';

interface TimerDisplayProps {
  isRunning: boolean;
  startTimeMs: number | null;
  finalMs: number;
  inactive?: boolean;
  className?: string;
}

export const TimerDisplay: React.FC<TimerDisplayProps> = ({
  isRunning,
  startTimeMs,
  finalMs,
  inactive = false,
  className = 'text-[13px]',
}) => {
  const spanRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (inactive) {
      if (spanRef.current) spanRef.current.textContent = '--:--.-';
      return;
    }
    if (!isRunning || startTimeMs === null) {
      if (spanRef.current) spanRef.current.textContent = formatMs(finalMs);
      return;
    }

    const update = () => {
      if (spanRef.current && startTimeMs !== null) {
        spanRef.current.textContent = formatMs(performance.now() - startTimeMs);
      }
    };
    update();
    const id = window.setInterval(update, 100);
    return () => window.clearInterval(id);
  }, [isRunning, startTimeMs, finalMs, inactive]);

  return (
    <span
      ref={spanRef}
      className={`font-pixel-display text-[#73eff7] tabular-nums ${className}`}
    >
      {inactive ? '--:--.-' : formatMs(finalMs)}
    </span>
  );
};
