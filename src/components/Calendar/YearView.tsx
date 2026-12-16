import { useMemo } from 'react';
import { useAppContext } from '../../context/AppContext';
import { useTeam } from '../../context/TeamContext';
import { useAuth } from '../../context/AuthContext';
import { getHolidays } from './bulgarianHolidays';
import { buildTeamDots } from './calendarUtils';
import { MiniMonth } from './MiniMonth';
import styles from './YearView.module.css';

export function YearView() {
  const { state } = useAppContext();
  const { teamLeaveDays, members } = useTeam();
  const { user } = useAuth();
  const { viewYear, viewMonth } = state.ui;
  const holidays = useMemo(() => getHolidays(viewYear), [viewYear]);
  const teamDotsByDate = useMemo(
    () => buildTeamDots(teamLeaveDays, members, user?.id),
    [teamLeaveDays, members, user?.id],
  );

  return (
    <div className={styles.grid}>
      {Array.from({ length: 12 }, (_, i) => (
        <MiniMonth
          key={i}
          year={viewYear}
          month={i + 1}
          holidays={holidays}
          teamDotsByDate={teamDotsByDate}
          isCurrent={i + 1 === viewMonth}
        />
      ))}
    </div>
  );
}
