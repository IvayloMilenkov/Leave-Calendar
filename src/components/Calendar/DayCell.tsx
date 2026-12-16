import { useState, useRef, useCallback, useEffect } from 'react';
import { useAppContext } from '../../context/AppContext';
import { useTeam } from '../../context/TeamContext';
import { nextLeaveStatus } from '../../context/reducer';
import { isWeekend, isToday } from './calendarUtils';
import { DayTooltip, type TooltipEntry } from './DayTooltip';
import styles from './DayCell.module.css';

interface TeamDot {
  color: string;
  label: string;
  status: 'planned' | 'approved';
}

interface Props {
  dateStr: string;
  holidayName?: string;
  teamDots?: TeamDot[];
}

const LONG_PRESS_MS = 500;

export function DayCell({ dateStr, holidayName, teamDots = [] }: Props) {
  const { state, dispatch } = useAppContext();
  const { team, syncLeaveDay, myColor } = useTeam();
  const weekend = isWeekend(dateStr);
  const today = isToday(dateStr);
  const dayState = state.leaveDays[dateStr];
  const planned = dayState === 'planned';
  const approved = dayState === 'approved';
  const blocked = weekend || Boolean(holidayName);
  const day = parseInt(dateStr.split('-')[2], 10);

  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout>>();
  const longPressFired = useRef(false);

  const openTooltip = useCallback(() => {
    if (btnRef.current) setAnchorRect(btnRef.current.getBoundingClientRect());
  }, []);

  const closeTooltip = useCallback(() => setAnchorRect(null), []);

  useEffect(() => {
    if (!anchorRect) return;
    const close = () => {
      if (longPressFired.current) return;
      setAnchorRect(null);
    };
    document.addEventListener('touchstart', close, { once: true });
    document.addEventListener('click', close, { once: true });
    return () => {
      document.removeEventListener('touchstart', close);
      document.removeEventListener('click', close);
    };
  }, [anchorRect]);

  useEffect(() => () => clearTimeout(longPressTimer.current), []);

  function handleClick() {
    if (blocked) return;
    // A long press opens the tooltip; the click synthesised on touch release
    // must not toggle the day (and must not immediately close the tooltip).
    if (longPressFired.current) return;
    const prev = dayState;
    const next = nextLeaveStatus(dayState);
    dispatch({ type: 'TOGGLE_LEAVE_DAY', payload: dateStr });
    if (team) {
      syncLeaveDay(dateStr, next).catch(() => {
        dispatch({ type: 'SET_LEAVE_DAY', payload: { date: dateStr, status: prev ?? null } });
      });
    }
  }

  const tooltipEntries: TooltipEntry[] = [
    ...(dayState ? [{ color: myColor, name: 'You', status: dayState }] : []),
    ...teamDots.map(d => ({ color: d.color, name: d.label, status: d.status })),
  ];

  const hasTooltip = tooltipEntries.length > 0 && !holidayName;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={[
          styles.cell,
          weekend ? styles.weekend : '',
          holidayName && !weekend ? styles.holiday : '',
          today && !planned && !approved && !holidayName ? styles.today : '',
          planned ? styles.planned : '',
          approved ? styles.approved : '',
        ].filter(Boolean).join(' ')}
        onClick={handleClick}
        disabled={blocked}
        title={holidayName}
        aria-label={`${dateStr}${holidayName ? ` — ${holidayName}` : ''}${planned ? ' (planned)' : approved ? ' (approved)' : ''}`}
        aria-pressed={planned || approved}
        onMouseEnter={hasTooltip ? openTooltip : undefined}
        onMouseLeave={hasTooltip ? closeTooltip : undefined}
        onTouchStart={hasTooltip ? () => {
          clearTimeout(longPressTimer.current);
          longPressFired.current = false;
          longPressTimer.current = setTimeout(() => {
            longPressFired.current = true;
            openTooltip();
          }, LONG_PRESS_MS);
        } : undefined}
        onTouchEnd={hasTooltip ? (e) => {
          clearTimeout(longPressTimer.current);
          if (longPressFired.current) e.preventDefault();
        } : undefined}
        onTouchCancel={() => clearTimeout(longPressTimer.current)}
        onTouchMove={() => clearTimeout(longPressTimer.current)}
      >
        <span
          key={dayState ?? 'none'}
          className={`${styles.dayNum} ${today && !holidayName ? styles.todayRing : ''}`}
        >
          {day}
        </span>
        {approved && (
          <svg className={styles.check} viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2.5 6.2 5 8.6 9.5 3.6" />
          </svg>
        )}
        {teamDots.length > 0 && (
          <span className={styles.dots}>
            {teamDots.slice(0, 3).map((d, i) => (
              <span key={i} className={styles.dot} style={{ background: d.color }} />
            ))}
            {teamDots.length > 3 && (
              <span className={styles.more}>+{teamDots.length - 3}</span>
            )}
          </span>
        )}
      </button>
      {anchorRect && <DayTooltip entries={tooltipEntries} anchorRect={anchorRect} />}
    </>
  );
}
