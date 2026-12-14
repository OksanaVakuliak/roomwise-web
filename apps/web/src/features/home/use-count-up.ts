'use client';

import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/lib/media';

const DURATION = 700;

export function useCountUp(target: number, jumpKey: string): number {
  const reduced = usePrefersReducedMotion();
  const [state, setState] = useState({ value: target, key: jumpKey });
  const shown = useRef(target);
  const previousKey = useRef(jumpKey);

  useEffect(() => {
    const jump = previousKey.current !== jumpKey || reduced;
    previousKey.current = jumpKey;
    if (jump) {
      shown.current = target;
      setState({ value: target, key: jumpKey });
      return;
    }

    const from = shown.current;
    let start: number | null = null;
    let frame = 0;
    const step = (now: number) => {
      start ??= now;
      const progress = Math.min(1, (now - start) / DURATION);
      const eased = 1 - (1 - progress) ** 3;
      shown.current = Math.round(from + (target - from) * eased);
      setState({ value: shown.current, key: jumpKey });
      if (progress < 1) {
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, jumpKey, reduced]);

  return state.key === jumpKey ? state.value : target;
}
