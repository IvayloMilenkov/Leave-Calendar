import { useAppContext } from '../../context/AppContext';
import styles from './LeaveCounter.module.css';

export function LeaveCounter() {
  const { state } = useAppContext();
  const { viewYear } = state.ui;
  const { totalAllowanceDays } = state.config;

  const used = Object.keys(state.leaveDays).filter(d => d.startsWith(`${viewYear}-`)).length;
  const remaining = totalAllowanceDays - used;
  const progress = totalAllowanceDays > 0
    ? Math.min(100, (used / totalAllowanceDays) * 100)
    : used > 0 ? 100 : 0;

  return (
    <div className={styles.meter}>
      <div className={styles.stats}>
        <Stat value={totalAllowanceDays} label="Total" />
        <Stat value={used} label="Used" tone="used" />
        <Stat value={remaining} label="Remaining" tone={remaining < 0 ? 'over' : 'remaining'} />
      </div>
      <div
        className={styles.track}
        role="progressbar"
        aria-label="Leave allowance used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
      >
        <div
          className={`${styles.fill} ${remaining < 0 ? styles.fillOver : ''}`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

function Stat({ value, label, tone }: { value: number; label: string; tone?: 'used' | 'remaining' | 'over' }) {
  const toneClass = tone === 'used'
    ? styles.used
    : tone === 'remaining'
      ? styles.remaining
      : tone === 'over'
        ? styles.over
        : '';
  return (
    <div className={`${styles.stat} ${toneClass}`}>
      <span className={styles.value}>{value}</span>
      <span className={styles.label}>{label}</span>
    </div>
  );
}
