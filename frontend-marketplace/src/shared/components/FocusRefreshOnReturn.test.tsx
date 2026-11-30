import { render, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FocusRefreshOnReturn } from './FocusRefreshOnReturn';

const refreshMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

describe('FocusRefreshOnReturn', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    refreshMock.mockReset();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('refreshes router on focus after blur and cooldown, throttling rapid refocus', () => {
    render(<FocusRefreshOnReturn minIntervalMs={20_000} />);

    // Without prior blur/hidden, focus does not refresh
    act(() => {
      vi.advanceTimersByTime(25_000);
      window.dispatchEvent(new Event('focus'));
    });
    expect(refreshMock).not.toHaveBeenCalled();

    // Blur + focus before cooldown: should not refresh
    act(() => {
      window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);

    // Immediate blur + visibilitychange within cooldown: throttled
    act(() => {
      vi.advanceTimersByTime(5_000);
      window.dispatchEvent(new Event('blur'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);

    // After cooldown elapses: refreshes again
    act(() => {
      vi.advanceTimersByTime(20_000);
      window.dispatchEvent(new Event('focus'));
    });
    expect(refreshMock).toHaveBeenCalledTimes(2);
  });
});
