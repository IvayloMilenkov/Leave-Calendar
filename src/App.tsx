import { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { motion, MotionConfig } from 'motion/react';
import { AppProvider, useAppContext } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { TeamProvider, useTeam } from './context/TeamContext';
import { CalendarGrid } from './components/Calendar/CalendarGrid';
import { Header } from './components/Header/Header';
import { LeaveCounter } from './components/LeaveCounter/LeaveCounter';
import { CalendarNav } from './components/Calendar/CalendarNav';
import { YearView } from './components/Calendar/YearView';
import { LoginPage } from './components/Auth/LoginPage';
import { TeamSetup } from './components/Team/TeamSetup';
import { TeamPicker } from './components/Team/TeamPicker';
import { TeamSidebar } from './components/Team/TeamSidebar';
import styles from './App.module.css';

function createMediaQuery(query: string) {
  const mql = window.matchMedia(query);
  return () => useSyncExternalStore(
    cb => { mql.addEventListener('change', cb); return () => mql.removeEventListener('change', cb); },
    () => mql.matches,
  );
}

const mobileQuery = window.matchMedia('(max-width: 599px)');
function useIsMobile() {
  return useSyncExternalStore(
    cb => { mobileQuery.addEventListener('change', cb); return () => mobileQuery.removeEventListener('change', cb); },
    () => mobileQuery.matches,
  );
}

const useIsSpread = createMediaQuery('(min-width: 1020px)');

function CalendarView() {
  const { state, dispatch } = useAppContext();
  const { teamLeaveDays } = useTeam();
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const isSpread = useIsSpread();
  const { viewYear, viewMonth, viewMode } = state.ui;
  const yearMode = viewMode === 'year';
  const nextMonth = viewMonth === 12 ? 1 : viewMonth + 1;
  const nextYear = viewMonth === 12 ? viewYear + 1 : viewYear;

  // Sync authoritative Supabase data into local state whenever teamLeaveDays loads/changes.
  useEffect(() => {
    const myDays: Record<string, 'planned' | 'approved'> = {};
    for (const d of teamLeaveDays) {
      if (d.user_id === user?.id) myDays[d.date] = d.status;
    }
    dispatch({ type: 'SET_LEAVE_DAYS', payload: myDays });
  }, [teamLeaveDays, user?.id, dispatch]);

  // Determine the kind of navigation that just happened so the stage can
  // animate with spatial continuity (zoom between views, slide between months).
  const prevRef = useRef({ year: viewYear, month: viewMonth, mode: viewMode });
  const prev = prevRef.current;
  const modeChanged = prev.mode !== viewMode;
  const dateChanged = prev.year !== viewYear || prev.month !== viewMonth;
  const direction = viewYear * 12 + viewMonth >= prev.year * 12 + prev.month ? 1 : -1;

  useEffect(() => {
    prevRef.current = { year: viewYear, month: viewMonth, mode: viewMode };
  }, [viewYear, viewMonth, viewMode]);

  // Anchor the month <-> year zoom at this month's tile in the year grid.
  const cols = isMobile ? 3 : 4;
  const rows = 12 / cols;
  const monthIndex = viewMonth - 1;
  const originX = ((monthIndex % cols + 0.5) / cols) * 100;
  const originY = ((Math.floor(monthIndex / cols) + 0.5) / rows) * 100;
  const origin = `${originX}% ${originY}%`;

  let initial: { opacity: number; scale?: number; x?: number } | false = false;
  if (modeChanged) {
    initial = yearMode
      ? { opacity: 0, scale: 1.12 }
      : { opacity: 0, scale: 0.22 };
  } else if (dateChanged) {
    initial = { opacity: 0, x: direction * (yearMode ? 16 : 24) };
  }

  const transition = modeChanged
    ? { duration: 0.28, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] }
    : { duration: 0.22, ease: [0.2, 0.9, 0.25, 1] as [number, number, number, number] };

  return (
    <div className={styles.card}>
      <Header />
      <div className={styles.layout}>
        <main className={styles.main}>
          <LeaveCounter />
          <CalendarNav />
          <div className={styles.stage}>
            <motion.div
              key={`${viewMode}-${viewYear}-${viewMonth}`}
              initial={initial}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              transition={transition}
              style={modeChanged ? { transformOrigin: origin } : undefined}
            >
              {yearMode ? (
                <YearView />
              ) : isSpread ? (
                <div className={styles.spread}>
                  <div className={styles.monthPane}>
                    <CalendarGrid year={viewYear} month={viewMonth} />
                  </div>
                  <div className={styles.monthPane}>
                    <CalendarGrid year={nextYear} month={nextMonth} />
                  </div>
                </div>
              ) : (
                <CalendarGrid />
              )}
            </motion.div>
          </div>
        </main>
        <div className={styles.sidebarWrap}>
          <TeamSidebar />
        </div>
      </div>
    </div>
  );
}

function AppInner() {
  const { user, loading: authLoading } = useAuth();
  const { team, allTeams, loading: teamLoading } = useTeam();

  const [joinCode] = useState<string | undefined>(
    () => new URLSearchParams(window.location.search).get('join') ?? undefined
  );

  useEffect(() => {
    if (joinCode) window.history.replaceState({}, '', window.location.pathname);
  }, []);

  if (authLoading || teamLoading) return null;
  if (!user) return <LoginPage />;
  if (allTeams.length === 0) return <TeamSetup initialCode={joinCode} />;
  if (!team) return <TeamPicker initialCode={joinCode} />;
  return <CalendarView />;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <TeamProvider>
          <AppProvider>
            <AppInner />
          </AppProvider>
        </TeamProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
