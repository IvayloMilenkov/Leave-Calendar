import type { LeaveDayRow, TeamMemberRow } from '../../lib/supabase';

// Week starts Monday. Returns ISO date strings ("YYYY-MM-DD") or null for padding cells.
export function buildCalendarGrid(year: number, month: number): (string | null)[] {
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDayRaw = new Date(year, month - 1, 1).getDay();
  const firstDayMon = (firstDayRaw + 6) % 7; // Sun(0)->6, Mon(1)->0, ...

  const cells: (string | null)[] = Array(firstDayMon).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(month).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    cells.push(`${year}-${mm}-${dd}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function isWeekend(dateStr: string): boolean {
  const day = new Date(dateStr + 'T00:00:00').getDay();
  return day === 0 || day === 6;
}

export function isToday(dateStr: string): boolean {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return dateStr === `${y}-${m}-${d}`;
}

export function monthName(month: number): string {
  return new Date(2000, month - 1, 1).toLocaleString('default', { month: 'long' });
}

export interface TeamDot {
  color: string;
  label: string;
  status: 'planned' | 'approved';
}

// Group other team members' leave by date for rendering dots/tooltips.
export function buildTeamDots(
  teamLeaveDays: LeaveDayRow[],
  members: TeamMemberRow[],
  currentUserId?: string,
): Record<string, TeamDot[]> {
  const memberMap = new Map(members.map(m => [m.user_id, m]));
  const map: Record<string, TeamDot[]> = {};
  for (const d of teamLeaveDays) {
    if (d.user_id === currentUserId) continue; // own days shown as planned/approved
    const member = memberMap.get(d.user_id);
    if (!member) continue;
    if (!map[d.date]) map[d.date] = [];
    map[d.date].push({
      color: member.color,
      label: member.display_name ?? d.user_id.slice(0, 6),
      status: d.status,
    });
  }
  return map;
}
