export const PHASE = {
  CALM: 'calm',
  WARNING: 'warning',
  URGENT: 'urgent',
  DONE: 'done',
};

export const THRESHOLDS = { warning: 120_000, urgent: 30_000 };

export const PHASE_COLORS = {
  calm:    { bg: '#E9F542', border: '#BBD400', text: '#3d4a00' },
  warning: { bg: '#FAC775', border: '#EF9F27', text: '#633806' },
  urgent:  { bg: '#E24B4A', border: '#A32D2D', text: '#ffffff' },
  done:    { bg: '#501313', border: '#E24B4A', text: '#ffffff' },
};

export function computeEndTimestamp(mode, input, now) {
  if (mode === 'duration') {
    return now + input;
  }
  // mode === 'clock', input = { hours, minutes }
  const d = new Date(now);
  const target = new Date(
    d.getFullYear(), d.getMonth(), d.getDate(),
    input.hours, input.minutes, 0, 0,
  );
  if (target.getTime() <= now) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}

export function computeRemainingMs(state, now) {
  if (state.isPaused) return state.pausedRemainingMs;
  return state.endTimestamp - now;
}

export function getPhase(remainingMs) {
  if (remainingMs <= 0) return PHASE.DONE;
  if (remainingMs <= THRESHOLDS.urgent) return PHASE.URGENT;
  if (remainingMs <= THRESHOLDS.warning) return PHASE.WARNING;
  return PHASE.CALM;
}

export function formatRemaining(remainingMs) {
  const over = remainingMs < 0;
  const totalSec = Math.ceil(Math.abs(remainingMs) / 1000);
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return `${over ? '+' : ''}${mm}:${ss}`;
}
