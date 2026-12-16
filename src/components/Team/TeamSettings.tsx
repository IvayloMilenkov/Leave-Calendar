import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useTeam } from '../../context/TeamContext';
import { MEMBER_COLORS } from '../../lib/colors';
import styles from './TeamSettings.module.css';

interface Props {
  onClose: () => void;
}

export function TeamSettings({ onClose }: Props) {
  const { user, signOut } = useAuth();
  const { team, members, myColor, leaveTeam, removeMember, updateMyColor, updateMyDisplayName, updateTeamName, regenerateInviteCode, clearActiveTeam } = useTeam();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const myDisplayName = members.find(m => m.user_id === user?.id)?.display_name ?? '';
  const [nameInput, setNameInput] = useState(myDisplayName);
  const [teamNameInput, setTeamNameInput] = useState(team?.name ?? '');
  const panelRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const teamNameInputRef = useRef<HTMLInputElement>(null);

  // Close on Escape and move focus into the dialog on mount.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    panelRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Keep inputs in sync with server/realtime updates unless the user is editing them.
  useEffect(() => {
    if (document.activeElement !== nameInputRef.current) setNameInput(myDisplayName);
  }, [myDisplayName]);

  useEffect(() => {
    if (document.activeElement !== teamNameInputRef.current) setTeamNameInput(team?.name ?? '');
  }, [team?.name]);

  if (!team) return null;

  const inviteLink = `${window.location.origin}${window.location.pathname}?join=${team.invite_code}`;
  const isOwner = team.owner_id === user?.id;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy the link. Copy the code manually.');
    }
  }

  async function handleSaveName() {
    try { await updateMyDisplayName(nameInput); setError(''); }
    catch { setError('Failed to save your name.'); }
  }

  async function handleSaveTeamName() {
    try { await updateTeamName(teamNameInput); setError(''); }
    catch { setError('Failed to rename the team.'); }
  }

  async function handleLeave() {
    if (!confirm('Leave this team? Your leave data will be removed.')) return;
    try { await leaveTeam(); onClose(); }
    catch { setError('Failed to leave the team.'); }
  }

  async function handleRemove(memberId: string, memberEmail: string) {
    if (!confirm(`Remove ${memberEmail} from the team?`)) return;
    try { await removeMember(memberId); setError(''); }
    catch { setError('Failed to remove the member.'); }
  }

  async function handleColor(color: string) {
    try { await updateMyColor(color); setError(''); }
    catch { setError('Failed to update your colour.'); }
  }

  async function handleRegenerate() {
    try { await regenerateInviteCode(); setError(''); }
    catch { setError('Failed to regenerate the invite code.'); }
  }

  function handlePanelKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;
    const focusable = panel.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <motion.div
      className={styles.overlay}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
    >
      <motion.div
        ref={panelRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="team-settings-title"
        tabIndex={-1}
        onKeyDown={handlePanelKeyDown}
        initial={{ y: 8, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 8, opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className={styles.panelHeader}>
          <h2 id="team-settings-title" className={styles.panelTitle}>{team.name}</h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close">✕</button>
        </div>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Invite link</h3>
          <div className={styles.inviteRow}>
            <code className={styles.code}>{team.invite_code}</code>
            <button className={styles.smallBtn} onClick={handleCopy}>{copied ? 'Copied!' : 'Copy link'}</button>
            {isOwner && (
              <button className={styles.smallBtn} onClick={handleRegenerate} title="Generate a new code">Regenerate</button>
            )}
          </div>
        </section>

        {isOwner && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>Team name</h3>
            <div className={styles.nameRow}>
              <input
                ref={teamNameInputRef}
                className={styles.nameInput}
                value={teamNameInput}
                onChange={e => setTeamNameInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleSaveTeamName(); }}
                maxLength={50}
                placeholder="Team name"
              />
              <button className={styles.smallBtn} onClick={handleSaveTeamName}>Save</button>
            </div>
          </section>
        )}

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Your colour</h3>
          <div className={styles.palette}>
            {MEMBER_COLORS.map(c => {
              const occupant = members.find(m => m.user_id !== user?.id && m.color === c);
              const taken = Boolean(occupant) && myColor !== c;
              const occupantLabel = occupant?.display_name ?? (occupant ? occupant.user_id.slice(0, 6) : '');
              return (
                <button
                  key={c}
                  className={`${styles.swatch} ${myColor === c ? styles.swatchActive : ''}`}
                  style={{ background: c }}
                  onClick={() => handleColor(c)}
                  disabled={taken}
                  title={taken ? `Used by ${occupantLabel}` : c}
                  aria-label={taken ? `${c} (used by ${occupantLabel})` : c}
                />
              );
            })}
          </div>
        </section>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Your name</h3>
          <div className={styles.nameRow}>
            <input
              ref={nameInputRef}
              className={styles.nameInput}
              value={nameInput}
              onChange={e => setNameInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleSaveName(); }}
              maxLength={40}
              placeholder="Display name"
            />
            <button className={styles.smallBtn} onClick={handleSaveName}>Save</button>
          </div>
        </section>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Members</h3>
          <ul className={styles.memberList}>
            {members.map(m => {
              const isMe = m.user_id === user?.id;
              const label = isMe ? 'You' : (m.display_name ?? m.user_id.slice(0, 8));
              return (
                <li key={m.user_id} className={styles.memberItem}>
                  <span className={styles.dot} style={{ background: m.color }} />
                  <span className={styles.memberName}>{label}{m.user_id === team.owner_id ? ' (owner)' : ''}</span>
                  {isOwner && !isMe && (
                    <button className={styles.removeBtn} onClick={() => handleRemove(m.user_id, label)}>Remove</button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {error && <p className={styles.error}>{error}</p>}

        <div className={styles.footer}>
          <button className={styles.dangerBtn} onClick={handleLeave}>Leave team</button>
          <button className={styles.smallBtn} onClick={() => { clearActiveTeam(); onClose(); }}>Switch team</button>
          <button className={styles.smallBtn} onClick={signOut}>Sign out</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
