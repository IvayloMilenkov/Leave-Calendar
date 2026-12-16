import { useState, useEffect } from 'react';
import { useAppContext } from '../../context/AppContext';
import styles from './AllowanceConfig.module.css';

const MIN_ALLOWANCE = 0;
const MAX_ALLOWANCE = 365;

export function AllowanceConfig() {
  const { state, dispatch } = useAppContext();
  const [value, setValue] = useState(String(state.config.totalAllowanceDays));

  useEffect(() => {
    setValue(String(state.config.totalAllowanceDays));
  }, [state.config.totalAllowanceDays]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setValue(e.target.value);
    const n = parseInt(e.target.value, 10);
    if (!isNaN(n) && n >= MIN_ALLOWANCE && n <= MAX_ALLOWANCE) {
      dispatch({ type: 'SET_ALLOWANCE', payload: n });
    }
  }

  function handleBlur() {
    const n = parseInt(value, 10);
    if (isNaN(n)) {
      setValue(String(state.config.totalAllowanceDays));
      return;
    }
    const clamped = Math.min(MAX_ALLOWANCE, Math.max(MIN_ALLOWANCE, n));
    setValue(String(clamped));
    if (clamped !== state.config.totalAllowanceDays) {
      dispatch({ type: 'SET_ALLOWANCE', payload: clamped });
    }
  }

  function step(delta: number) {
    const next = Math.min(MAX_ALLOWANCE, Math.max(MIN_ALLOWANCE, state.config.totalAllowanceDays + delta));
    setValue(String(next));
    if (next !== state.config.totalAllowanceDays) {
      dispatch({ type: 'SET_ALLOWANCE', payload: next });
    }
  }

  const atMin = state.config.totalAllowanceDays <= MIN_ALLOWANCE;
  const atMax = state.config.totalAllowanceDays >= MAX_ALLOWANCE;

  return (
    <div className={styles.wrapper}>
      <label className={styles.label} htmlFor="allowance-input">Days / year</label>
      <div className={styles.stepper}>
        <input
          id="allowance-input"
          className={styles.input}
          type="number"
          min={MIN_ALLOWANCE}
          max={MAX_ALLOWANCE}
          value={value}
          onChange={handleChange}
          onBlur={handleBlur}
        />
        <div className={styles.arrows}>
          <button
            type="button"
            className={styles.arrowBtn}
            onClick={() => step(1)}
            disabled={atMax}
            aria-label="Increase days per year"
          >
            <Chevron up />
          </button>
          <button
            type="button"
            className={styles.arrowBtn}
            onClick={() => step(-1)}
            disabled={atMin}
            aria-label="Decrease days per year"
          >
            <Chevron />
          </button>
        </div>
      </div>
    </div>
  );
}

function Chevron({ up = false }: { up?: boolean }) {
  return (
    <svg width="8" height="8" viewBox="0 0 8 8" fill="none" aria-hidden="true">
      <path
        d={up ? 'M1 5.5L4 2.5L7 5.5' : 'M1 2.5L4 5.5L7 2.5'}
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
