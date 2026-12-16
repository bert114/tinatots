/**
 * Client NTP-midpoint clock offset estimator & shutter delay calculator (`TOG-08`, `TOG-09`).
 * Keeps both participants' timed shutters synchronized within `<= 150 ms` across skewed clocks.
 */
export async function estimateTogetherClockOffset(
  fetchServerTime,
  { samples = 3, now = () => Date.now() } = {}
) {
  if (typeof fetchServerTime !== 'function') {
    return { offsetMs: 0, rttMs: null, synced: false };
  }

  let bestSample = null;
  const count = Math.max(1, Number(samples) || 1);

  for (let idx = 0; idx < count; idx += 1) {
    const t0 = now();
    try {
      const response = await fetchServerTime();
      const t1 = now();
      const serverNowMs = Number(response?.serverNowMs);
      if (!Number.isFinite(serverNowMs)) {
        continue;
      }
      const rttMs = Math.max(0, t1 - t0);
      const midpointMs = (t0 + t1) / 2;
      const offsetMs = Math.round(serverNowMs - midpointMs);
      if (!bestSample || rttMs < bestSample.rttMs) {
        bestSample = { offsetMs, rttMs };
      }
    } catch {
      // Ignore transient time-sync probe errors and try remaining samples.
    }
  }

  if (!bestSample) {
    return { offsetMs: 0, rttMs: null, synced: false };
  }

  return {
    offsetMs: bestSample.offsetMs,
    rttMs: bestSample.rttMs,
    synced: true,
  };
}

/** Computes remaining delay until `countdownEndsAtIso` adjusted by local clock offset. */
export function computeScheduledShutterDelayMs(
  countdownEndsAtIso,
  { clockOffsetMs = 0, now = () => Date.now() } = {}
) {
  const targetMs = Date.parse(countdownEndsAtIso);
  if (!Number.isFinite(targetMs)) {
    return 0;
  }
  const estimatedServerNowMs = now() + (Number(clockOffsetMs) || 0);
  return Math.max(0, Math.round(targetMs - estimatedServerNowMs));
}
