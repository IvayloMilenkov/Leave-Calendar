import { useAppContext } from '../../context/AppContext';
import { useTeam } from '../../context/TeamContext';
import { nextLeaveStatus } from '../../context/reducer';
import { buildCalendarGrid, isWeekend, isToday, monthName, type TeamDot } from './calendarUtils';
import styles from './MiniMonth.module.css';

interface Props {
  year: number;
  month: number;
  holidays: Record<string, string>;
  teamDotsByDate?: Record<string, TeamDot[]>;
  isCurrent?: boolean;
}

export function MiniMonth({ year, month, holidays, teamDotsByDate = {}, isCurrent = false }: Props) {
  const { state, dispatch } = useAppContext();
  const { team, syncLeaveDay } = useTeam();
  const cells = buildCalendarGrid(year, month);

  function switchToMonth() {
    dispatch({ type: 'SET_VIEW', payload: { year, month } });
    dispatch({ type: 'SET_VIEW_MODE', payload: 'month' });
  }

  return (
    <div className={`${styles.month} ${isCurrent ? styles.current : ''}`}>
      <button type="button" className={styles.name} onClick={switchToMonth}>
        {monthName(month)}
      </button>
      <div className={styles.grid}>
        {cells.map((dateStr, i) => {
          if (!dateStr) return <div key={`p-${i}`} />;

          const weekend = isWeekend(dateStr);
          const holiday = holidays[dateStr];
          const today = isToday(dateStr);
          const dayState = state.leaveDays[dateStr];
          const planned = dayState === 'planned';
          const approved = dayState === 'approved';
          const blocked = weekend || Boolean(holiday);
          const day = parseInt(dateStr.split('-')[2], 10);
          const dots = teamDotsByDate[dateStr] ?? [];
          const dotsLabel = dots.map(d => `${d.label}: ${d.status}`).join(', ');

          function handleClick() {
            if (blocked || !dateStr) return;
            const prev = dayState;
            const next = nextLeaveStatus(prev);
            dispatch({ type: 'TOGGLE_LEAVE_DAY', payload: dateStr });
            if (team) {
              syncLeaveDay(dateStr, next).catch(() => {
                dispatch({ type: 'SET_LEAVE_DAY', payload: { date: dateStr, status: prev ?? null } });
              });
            }
          }

          return (
            <button
              key={dateStr}
              type="button"
              className={[
                styles.cell,
                weekend ? styles.weekend : '',
                holiday && !weekend ? styles.holiday : '',
                today && !planned && !approved && !holiday ? styles.today : '',
                planned ? styles.planned : '',
                approved ? styles.marked : '',
              ].filter(Boolean).join(' ')}
              disabled={blocked}
              onClick={handleClick}
              title={holiday ?? (dotsLabel || undefined)}
              aria-label={`${dateStr}${holiday ? ` — ${holiday}` : ''}${planned ? ' (planned)' : approved ? ' (approved)' : ''}${dotsLabel ? ` — ${dotsLabel}` : ''}`}
              aria-pressed={planned || approved}
            >
              {day}
              {dots.length > 0 && (
                <span className={styles.dots} aria-hidden="true">
                  {dots.slice(0, 2).map((d, idx) => (
                    <span key={idx} className={styles.dot} style={{ background: d.color }} />
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
