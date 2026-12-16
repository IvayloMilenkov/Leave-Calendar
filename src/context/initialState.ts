import type { AppState } from './reducer';

const STORAGE_KEY = 'leave-calendar-v1';

const now = new Date();

export const defaultState: AppState = {
  config: { totalAllowanceDays: 20 },
  leaveDays: {},
  ui: { viewYear: now.getFullYear(), viewMonth: now.getMonth() + 1, viewMode: 'month' },
};

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const savedUi = (parsed.ui ?? {}) as Partial<AppState['ui']>;
    const rawDays = parsed.leaveDays ?? {};
    const leaveDays: AppState['leaveDays'] = {};
    for (const [k, v] of Object.entries(rawDays)) {
      if (v === 'planned' || v === 'approved') leaveDays[k] = v;
    }
    const allowance = parsed.config?.totalAllowanceDays;
    const config = typeof allowance === 'number' && Number.isFinite(allowance) && allowance >= 0
      ? { totalAllowanceDays: allowance }
      : defaultState.config;
    const validYear = typeof savedUi.viewYear === 'number' && Number.isInteger(savedUi.viewYear);
    const validMonth = typeof savedUi.viewMonth === 'number'
      && Number.isInteger(savedUi.viewMonth) && savedUi.viewMonth >= 1 && savedUi.viewMonth <= 12;
    return {
      config,
      leaveDays,
      ui: {
        viewYear:  validYear  ? savedUi.viewYear!  : defaultState.ui.viewYear,
        viewMonth: validMonth ? savedUi.viewMonth! : defaultState.ui.viewMonth,
        viewMode:  savedUi.viewMode === 'year' || savedUi.viewMode === 'month' ? savedUi.viewMode : 'month',
      },
    };
  } catch {
    return defaultState;
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota/private-mode storage failures; the app still works in memory.
  }
}
