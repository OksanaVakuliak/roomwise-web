import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCountUp } from './use-count-up';

describe('useCountUp', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('moves only towards the target, even when the first frame is stamped before the start', () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.spyOn(performance, 'now').mockReturnValue(1000);
    const { result, rerender } = renderHook(
      ({ target }) => useCountUp(target, 'key'),
      { initialProps: { target: 1000 } },
    );
    rerender({ target: 500 });
    const seen: number[] = [];

    for (const time of [900, 1100, 1300, 1700]) {
      act(() => {
        for (const frame of frames.splice(0)) {
          frame(time);
        }
      });
      seen.push(result.current);
    }

    for (const value of seen) {
      expect(value).toBeLessThanOrEqual(1000);
      expect(value).toBeGreaterThanOrEqual(500);
    }
    expect(seen.at(-1)).toBe(500);
  });
});
