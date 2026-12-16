import { useState } from 'react';
import { useAppContext } from '../../context/AppContext';
import { useTeam } from '../../context/TeamContext';
import { monthName } from './calendarUtils';
import styles from './CalendarNav.module.css';

export function CalendarNav() {
  const { state, dispatch } = useAppContext();
  const { team, syncLeaveDay } = useTeam();
  const { viewYear, viewMonth, viewMode } = state.ui;
  const isYearMode = viewMode === 'year';
  const [clearing, setClearing] = useState(false);

  function go(delta: number) {
    if (isYearMode) {
      dispatch({ type: 'SET_VIEW', payload: { year: viewYear + delta, month: viewMonth } });
    } else {
      let m = viewMonth + delta;
      let y = viewYear;
      if (m > 12) { m = 1; y++; }
      if (m < 1) { m = 12; y--; }
      dispatch({ type: 'SET_VIEW', payload: { year: y, month: m } });
    }
  }

  function jumpToToday() {
    const now = new Date();
    dispatch({ type: 'SET_VIEW', payload: { year: now.getFullYear(), month: now.getMonth() + 1 } });
    if (isYearMode) dispatch({ type: 'SET_VIEW_MODE', payload: 'month' });
  }

  async function clearPlanned() {
    const plannedDates = Object.entries(state.leaveDays)
      .filter(([, status]) => status === 'planned')
      .map(([date]) => date);
    if (plannedDates.length === 0) return;
    setClearing(true);
    dispatch({ type: 'CLEAR_ALL' });
    if (team) {
      await Promise.all(plannedDates.map(async (date) => {
        try {
          await syncLeaveDay(date, null);
        } catch {
          dispatch({ type: 'SET_LEAVE_DAY', payload: { date, status: 'planned' } });
        }
      }));
    }
    setClearing(false);
  }

  const hasPlanned = Object.values(state.leaveDays).some(status => status === 'planned');

  return (
    <div className={styles.wrapper}>
      <div className={styles.nav}>
        <button
          type="button"
          className={styles.navBtn}
          onClick={() => go(-1)}
          aria-label={isYearMode ? 'Previous year' : 'Previous month'}
        >
          &#8249;
        </button>
        <h2 className={styles.label}>
          <span key={isYearMode ? `y-${viewYear}` : `m-${viewYear}-${viewMonth}`} className={styles.labelText}>
            {isYearMode ? viewYear : <>{monthName(viewMonth)} <span className={styles.yearMuted}>{viewYear}</span></>}
          </span>
        </h2>
        <button
          type="button"
          className={styles.navBtn}
          onClick={() => go(1)}
          aria-label={isYearMode ? 'Next year' : 'Next month'}
        >
          &#8250;
        </button>
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.actionBtn} onClick={jumpToToday}>Today</button>
        <button
          type="button"
          className={`${styles.actionBtn} ${styles.danger}`}
          onClick={clearPlanned}
          disabled={!hasPlanned || clearing}
          title="Remove all planned days (approved days are kept)"
        >
          {clearing ? 'Clearing…' : 'Clear planned'}
        </button>
        <div className={styles.toggle} role="group" aria-label="Calendar view">
          <span className={`${styles.thumb} ${isYearMode ? styles.thumbYear : ''}`} aria-hidden="true" />
          <button
            type="button"
            className={`${styles.toggleBtn} ${!isYearMode ? styles.toggleActive : ''}`}
            onClick={() => dispatch({ type: 'SET_VIEW_MODE', payload: 'month' })}
          >
            Month
          </button>
          <button
            type="button"
            className={`${styles.toggleBtn} ${isYearMode ? styles.toggleActive : ''}`}
            onClick={() => dispatch({ type: 'SET_VIEW_MODE', payload: 'year' })}
          >
            Year
          </button>
        </div>
      </div>
    </div>
  );
}
