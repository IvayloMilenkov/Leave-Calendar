import {
  createContext, useContext, useEffect, useState, useCallback, type ReactNode,
} from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, type TeamRow, type TeamMemberRow, type LeaveDayRow, type LeaveStatus } from '../lib/supabase';
import { MEMBER_COLORS } from '../lib/colors';
import { useAuth } from './AuthContext';

const ACTIVE_TEAM_KEY = 'leave-calendar-active-team';

function generateInviteCode(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, b => alphabet[b % alphabet.length]).join('');
}

interface TeamContextValue {
  team: TeamRow | null;
  allTeams: TeamRow[];
  members: TeamMemberRow[];
  myColor: string;
  teamLeaveDays: LeaveDayRow[];
  loading: boolean;
  createTeam: (name: string) => Promise<void>;
  joinTeam: (inviteCode: string) => Promise<void>;
  leaveTeam: () => Promise<void>;
  removeMember: (userId: string) => Promise<void>;
  updateMyColor: (color: string) => Promise<void>;
  updateMyDisplayName: (name: string) => Promise<void>;
  updateTeamName: (name: string) => Promise<void>;
  regenerateInviteCode: () => Promise<void>;
  syncLeaveDay: (date: string, status: LeaveStatus | null) => Promise<void>;
  selectTeam: (id: string) => Promise<void>;
  clearActiveTeam: () => void;
}

const TeamContext = createContext<TeamContextValue | null>(null);

function displayNameFor(user: User): string | null {
  return user.user_metadata?.full_name ?? user.user_metadata?.name ?? user.email ?? null;
}

export function TeamProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [allTeams, setAllTeams] = useState<TeamRow[]>([]);
  const [team, setTeam] = useState<TeamRow | null>(null);
  const [members, setMembers] = useState<TeamMemberRow[]>([]);
  const [teamLeaveDays, setTeamLeaveDays] = useState<LeaveDayRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);
  // Treat data belonging to a different user (or not yet loaded) as still loading.
  const effectiveLoading = loading || (!!user && loadedForUserId !== user.id);

  const myColor = members.find(m => m.user_id === user?.id)?.color ?? MEMBER_COLORS[0];

  const loadTeamData = useCallback(async (teamId: string) => {
    const [
      { data: teamData, error: teamError },
      { data: membersData, error: membersError },
      { data: leaveData, error: leaveError },
    ] = await Promise.all([
      supabase.from('teams').select('*').eq('id', teamId).single(),
      supabase.from('team_members').select('*').eq('team_id', teamId),
      supabase.from('leave_days').select('*').eq('team_id', teamId),
    ]);
    if (teamError) throw teamError;
    if (membersError) throw membersError;
    if (leaveError) throw leaveError;
    setTeam(teamData ?? null);
    setMembers(membersData ?? []);
    setTeamLeaveDays(leaveData ?? []);
  }, []);

  const loadAll = useCallback(async () => {
    if (!user) {
      setAllTeams([]);
      setTeam(null);
      setMembers([]);
      setTeamLeaveDays([]);
      localStorage.removeItem(ACTIVE_TEAM_KEY);
      setLoadedForUserId(null);
      setLoading(false);
      return;
    }
    setLoading(true);

    try {
      const { data: memberships } = await supabase
        .from('team_members')
        .select('team_id')
        .eq('user_id', user.id);

      if (!memberships?.length) {
        setAllTeams([]);
        setTeam(null);
        setMembers([]);
        setTeamLeaveDays([]);
        return;
      }

      const { data: teamsData } = await supabase
        .from('teams')
        .select('*')
        .in('id', memberships.map(m => m.team_id));

      const teams = teamsData ?? [];
      setAllTeams(teams);

      const storedId = localStorage.getItem(ACTIVE_TEAM_KEY);
      const validStored = storedId ? teams.find(t => t.id === storedId) : null;

      let targetId: string | null = null;
      if (validStored) {
        targetId = validStored.id;
      } else if (teams.length === 1) {
        targetId = teams[0].id as string;
        localStorage.setItem(ACTIVE_TEAM_KEY, targetId);
      }

      if (targetId) {
        await loadTeamData(targetId);
      } else {
        setTeam(null);
        setMembers([]);
        setTeamLeaveDays([]);
      }
    } catch (err) {
      console.error('Failed to load team data:', err);
    } finally {
      setLoadedForUserId(user.id);
      setLoading(false);
    }
  }, [user, loadTeamData]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Realtime subscriptions for the active team
  const teamId = team?.id ?? null;
  useEffect(() => {
    if (!teamId) return;

    const leaveSub = supabase
      .channel(`leave:${teamId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leave_days', filter: `team_id=eq.${teamId}` },
        () => { loadTeamData(teamId).catch(console.error); })
      .subscribe();

    const memberSub = supabase
      .channel(`members:${teamId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'team_members', filter: `team_id=eq.${teamId}` },
        () => { loadTeamData(teamId).catch(console.error); })
      .subscribe();

    return () => {
      supabase.removeChannel(leaveSub);
      supabase.removeChannel(memberSub);
    };
  }, [teamId, loadTeamData]);

  async function selectTeam(id: string) {
    localStorage.setItem(ACTIVE_TEAM_KEY, id);
    await loadTeamData(id);
  }

  function clearActiveTeam() {
    localStorage.removeItem(ACTIVE_TEAM_KEY);
    setTeam(null);
    setMembers([]);
    setTeamLeaveDays([]);
  }

  async function createTeam(name: string) {
    if (!user) return;
    let newTeam: TeamRow | null = null;
    let lastError: unknown = null;
    // Retry with a fresh invite code if the generated code collides.
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data, error } = await supabase
        .from('teams')
        .insert({ name, owner_id: user.id, invite_code: generateInviteCode() })
        .select()
        .single();
      if (!error && data) { newTeam = data; break; }
      lastError = error;
      if (error?.code !== '23505') break;
    }
    if (!newTeam) throw lastError ?? new Error('Failed to create team.');

    const display_name = displayNameFor(user);
    const { error: memberError } = await supabase.from('team_members').insert({
      team_id: newTeam.id, user_id: user.id, color: MEMBER_COLORS[0], display_name,
    });
    if (memberError) throw memberError;
    setAllTeams(prev => [...prev, newTeam]);
    await selectTeam(newTeam.id);
  }

  async function joinTeam(inviteCode: string) {
    if (!user) return;
    const { data: rows, error } = await supabase
      .rpc('find_team_by_invite_code', { code: inviteCode.trim() });
    if (error) throw error;
    const found = rows?.[0] ?? null;
    if (!found) throw new Error('Team not found — check the invite code.');

    const alreadyMember = allTeams.find(t => t.id === found.id);
    if (alreadyMember) { await selectTeam(found.id); return; }

    const { data: existingMembers } = await supabase
      .from('team_members')
      .select('color')
      .eq('team_id', found.id);

    const usedColors = new Set((existingMembers ?? []).map(m => m.color));
    const color = MEMBER_COLORS.find(c => !usedColors.has(c)) ?? MEMBER_COLORS[0];

    const display_name = displayNameFor(user);
    const { error: insertError } = await supabase
      .from('team_members').insert({ team_id: found.id, user_id: user.id, color, display_name });
    if (insertError) throw insertError;
    setAllTeams(prev => [...prev, found]);
    await selectTeam(found.id);
  }

  async function leaveTeam() {
    if (!user || !team) return;
    const leaving = team;
    const isOwner = leaving.owner_id === user.id;
    let lastMember = false;

    if (isOwner) {
      // Hand ownership to another member so the team isn't left orphaned.
      const { data: others, error: othersError } = await supabase
        .from('team_members')
        .select('user_id')
        .eq('team_id', leaving.id)
        .neq('user_id', user.id);
      if (othersError) throw othersError;
      const successor = others?.[0]?.user_id as string | undefined;
      if (successor) {
        const { error: ownerError } = await supabase
          .from('teams').update({ owner_id: successor }).eq('id', leaving.id);
        if (ownerError) throw ownerError;
      } else {
        lastMember = true;
      }
    }

    const { error } = await supabase
      .from('team_members').delete().eq('team_id', leaving.id).eq('user_id', user.id);
    if (error) throw error;
    const { error: leaveError } = await supabase
      .from('leave_days').delete().eq('team_id', leaving.id).eq('user_id', user.id);
    if (leaveError) throw leaveError;

    if (lastMember) {
      const { error: teamError } = await supabase.from('teams').delete().eq('id', leaving.id);
      if (teamError) console.error('Failed to delete empty team:', teamError);
    }

    const remaining = allTeams.filter(t => t.id !== leaving.id);
    setAllTeams(remaining);
    if (remaining.length === 1) {
      await selectTeam(remaining[0].id);
    } else {
      clearActiveTeam();
    }
  }

  async function removeMember(userId: string) {
    if (!team) return;
    const { error } = await supabase
      .from('team_members').delete().eq('team_id', team.id).eq('user_id', userId);
    if (error) throw error;
    const { error: leaveError } = await supabase
      .from('leave_days').delete().eq('team_id', team.id).eq('user_id', userId);
    if (leaveError) throw leaveError;
    setMembers(prev => prev.filter(m => m.user_id !== userId));
    setTeamLeaveDays(prev => prev.filter(d => d.user_id !== userId));
  }

  async function updateMyColor(color: string) {
    if (!user || !team) return;
    const { error } = await supabase
      .from('team_members').update({ color }).eq('team_id', team.id).eq('user_id', user.id);
    if (error) throw error;
    setMembers(prev => prev.map(m => m.user_id === user.id ? { ...m, color } : m));
  }

  async function updateMyDisplayName(name: string) {
    if (!user || !team) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    const { error } = await supabase
      .from('team_members').update({ display_name: trimmed }).eq('team_id', team.id).eq('user_id', user.id);
    if (error) throw error;
    setMembers(prev => prev.map(m => m.user_id === user.id ? { ...m, display_name: trimmed } : m));
  }

  async function updateTeamName(name: string) {
    if (!team || !user) return;
    if (user.id !== team.owner_id) throw new Error('Only the team owner can rename the team.');
    const trimmed = name.trim();
    if (!trimmed) return;
    const { data, error } = await supabase.from('teams').update({ name: trimmed }).eq('id', team.id).select().single();
    if (error) throw error;
    if (data) {
      setTeam(data);
      setAllTeams(prev => prev.map(t => t.id === team.id ? data : t));
    }
  }

  async function regenerateInviteCode() {
    if (!team || !user) return;
    if (user.id !== team.owner_id) throw new Error('Only the team owner can regenerate the invite code.');
    let updated: TeamRow | null = null;
    let lastError: unknown = null;
    // Retry with a fresh code on unique-constraint collision.
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data, error } = await supabase
        .from('teams')
        .update({ invite_code: generateInviteCode() })
        .eq('id', team.id)
        .select()
        .single();
      if (!error && data) { updated = data; break; }
      lastError = error;
      if (error?.code !== '23505') break;
    }
    if (!updated) throw lastError ?? new Error('Failed to regenerate invite code.');
    setTeam(updated);
    setAllTeams(prev => prev.map(t => t.id === team.id ? updated : t));
  }

  async function syncLeaveDay(date: string, status: LeaveStatus | null) {
    if (!user || !team) return;
    if (status === null) {
      const { error } = await supabase
        .from('leave_days').delete().eq('user_id', user.id).eq('team_id', team.id).eq('date', date);
      if (error) throw error;
      setTeamLeaveDays(prev => prev.filter(d => !(d.user_id === user.id && d.date === date)));
    } else {
      const { data, error } = await supabase.from('leave_days')
        .upsert({ user_id: user.id, team_id: team.id, date, status }, { onConflict: 'user_id,team_id,date' })
        .select().single();
      if (error) throw error;
      if (data) {
        setTeamLeaveDays(prev => {
          const filtered = prev.filter(d => !(d.user_id === user.id && d.date === date));
          return [...filtered, data];
        });
      }
    }
  }

  return (
    <TeamContext.Provider value={{
      team, allTeams, members, myColor, teamLeaveDays, loading: effectiveLoading,
      createTeam, joinTeam, leaveTeam, removeMember,
      updateMyColor, updateMyDisplayName, updateTeamName, regenerateInviteCode, syncLeaveDay, selectTeam, clearActiveTeam,
    }}>
      {children}
    </TeamContext.Provider>
  );
}

export function useTeam(): TeamContextValue {
  const ctx = useContext(TeamContext);
  if (!ctx) throw new Error('useTeam must be used within TeamProvider');
  return ctx;
}
