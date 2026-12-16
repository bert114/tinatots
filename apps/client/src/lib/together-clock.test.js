import { describe, expect, it, vi } from 'vitest';
import {
  computeScheduledShutterDelayMs,
  estimateTogetherClockOffset,
} from './together-clock';

describe('together-clock synchronization helper', () => {
  it('picks the lowest-RTT midpoint offset sample across probes', async () => {
    const nowValues = [
      1000, 1200, // sample 0: RTT 200ms, mid 1100, server 3100 -> offset 2000
      2000, 2020, // sample 1: RTT 20ms, mid 2010, server 4050 -> offset 2040 (winner)
      3000, 3150, // sample 2: RTT 150ms, mid 3075, server 5000 -> offset 1925
    ];
    let nowIdx = 0;
    const now = () => nowValues[nowIdx++];
    const fetchServerTime = vi
      .fn()
      .mockResolvedValueOnce({ serverNowMs: 3100 })
      .mockResolvedValueOnce({ serverNowMs: 4050 })
      .mockResolvedValueOnce({ serverNowMs: 5000 });

    const result = await estimateTogetherClockOffset(fetchServerTime, { samples: 3, now });
    expect(fetchServerTime).toHaveBeenCalledTimes(3);
    expect(result).toEqual({
      offsetMs: 2040,
      rttMs: 20,
      synced: true,
    });
  });

  it('falls back to 0 ms offset when probes fail or time fetcher is unavailable', async () => {
    expect(await estimateTogetherClockOffset(null)).toEqual({
      offsetMs: 0,
      rttMs: null,
      synced: false,
    });

    const failing = vi.fn().mockRejectedValue(new Error('network error'));
    expect(await estimateTogetherClockOffset(failing, { samples: 2 })).toEqual({
      offsetMs: 0,
      rttMs: null,
      synced: false,
    });
  });

  it('compensates skewed local clocks when scheduling countdown shutter', () => {
    const endsAt = '2026-12-16T06:00:05.000Z';
    const endsAtMs = Date.parse(endsAt);
    // Local clock is 2000ms behind server (`clockOffsetMs = +2000`) -> only 1000ms remaining, not 3000ms
    const localNowMs = endsAtMs - 3000;
    expect(
      computeScheduledShutterDelayMs(endsAt, { clockOffsetMs: 2000, now: () => localNowMs })
    ).toBe(1000);
  });
});
