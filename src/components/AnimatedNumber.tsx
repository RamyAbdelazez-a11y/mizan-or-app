import React, { useEffect, useRef, useState } from 'react';
import { formatNum, Lang } from '../utils/i18n';

interface AnimatedNumberProps {
  value: number;
  lang: Lang;
  maxDecimals?: number;
  durationMs?: number;
  className?: string;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  lang,
  maxDecimals = 2,
  durationMs = 550,
  className = '',
}) => {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const prevValueRef = useRef<number>(0);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    if (!Number.isFinite(value)) {
      prevValueRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startVal = hasMountedRef.current ? prevValueRef.current : 0;
    hasMountedRef.current = true;
    const targetVal = value;
    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startVal + (targetVal - startVal) * eased;
      setDisplayValue(current);

      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        prevValueRef.current = targetVal;
        setDisplayValue(targetVal);
      }
    };

    frameId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frameId);
      prevValueRef.current = value;
    };
  }, [value, durationMs]);

  return (
    <span className={`tabular-nums ${className}`}>
      {formatNum(displayValue, lang, maxDecimals)}
    </span>
  );
};
