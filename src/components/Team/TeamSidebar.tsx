import { useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTeam } from '../../context/TeamContext';
import styles from './TeamSidebar.module.css';

function localISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dateLabel(dateStr: string): string {
  const date = new Date(`${dateStr}T00:00:00`);
  return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function TeamSidebar() {
  const { user } = useAuth();
  const { team, members, teamLeaveDays } = useTeam();
  const today = localISO(new Date());

  const upcoming = useMemo(() => {
    const memberMap = new Map(members.map(m => [m.user_id, m]));
    const byDate = new Map<string, { name: string; color: string; status: 'planned' | 'approved' }[]>();
    for (const d of teamLeaveDays) {
      if (d.date < today) continue;
      const member = memberMap.get(d.user_id);
      if (!member) continue;
      const list = byDate.get(d.date) ?? [];
      list.push({
        name: d.user_id === user?.id ? 'You' : (member.display_name ?? d.user_id.slice(0, 8)),
        color: member.color,
        status: d.status,
      });
      byDate.set(d.date, list);
    }
    return [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, 5);
  }, [teamLeaveDays, members, user?.id, today]);

  if (!team) return null;

  return (
    <div className={styles.sidebar}>
      <section className={styles.section}>
        <h3 className={styles.heading}>Team</h3>
        <div className={styles.teamName}>{team.name}</div>
        <ul className={styles.memberList}>
          {members.map(m => {
            const isMe = m.user_id === user?.id;
            const name = isMe ? 'You' : (m.display_name ?? m.user_id.slice(0, 8));
            return (
              <li key={m.user_id} className={styles.memberItem}>
                <span className={styles.dot} style={{ background: m.color }} />
                <span className={styles.memberName}>
                  {name}
                  {m.user_id === team.owner_id && <span className={styles.ownerTag}>(owner)</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className={styles.section}>
        <h3 className={styles.heading}>Upcoming leave</h3>
        {upcoming.length === 0 ? (
          <p className={styles.empty}>Nothing booked yet.</p>
        ) : (
          <ul className={styles.upcomingList}>
            {upcoming.map(([date, entries]) => (
              <li key={date} className={styles.upcomingItem}>
                <span className={styles.date}>{dateLabel(date)}</span>
                <span className={styles.people}>
                  {entries.map((e, i) => (
                    <span key={i} className={styles.person}>
                      <span className={styles.dot} style={{ background: e.color }} />
                      <span className={styles.personName}>{e.name}</span>
                      <span className={`${styles.status} ${styles[e.status]}`}>{e.status}</span>
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className={styles.legend}>
        <span className={styles.legendItem}>
          <span className={styles.legendPlanned} aria-hidden="true" />
          Planned
        </span>
        <span className={styles.legendItem}>
          <span className={styles.legendApproved} aria-hidden="true" />
          Approved
        </span>
      </div>
    </div>
  );
}
