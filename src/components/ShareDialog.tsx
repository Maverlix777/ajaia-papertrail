'use client';

import { LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { DEMO_USERS, type Share, type User } from '../lib/contracts';
import { api, messageOf } from './api';
import { Modal } from './Modal';
import { initials } from './utils';

type Props = {
  docId: string;
  owner: User;
  shares: Share[];
  onChange: (shares: Share[]) => void;
  onClose: () => void;
};

export function ShareDialog({ docId, owner, shares, onChange, onClose }: Props) {
  const candidates = DEMO_USERS.filter((u) => u.id !== owner.id);
  const [userId, setUserId] = useState(candidates[0]?.id ?? '');
  const [role, setRole] = useState<'viewer' | 'editor'>('viewer');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function grant(e: FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setBusy('grant');
    setError(null);
    try {
      const res = await api.putShare(docId, userId, role);
      onChange(res.shares);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(null);
    }
  }

  async function revoke(target: User) {
    setBusy(target.id);
    setError(null);
    try {
      const res = await api.deleteShare(docId, target.id);
      onChange(res.shares ?? shares.filter((s) => s.user.id !== target.id));
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal title="Share document" onClose={onClose}>
      <section aria-label="People with access" className="people">
        <ul className="people-list">
          <li>
            <span className="avatar sm" aria-hidden="true">{initials(owner.name)}</span>
            <span className="person-name">{owner.name}</span>
            <span className="person-role">Owner</span>
          </li>
          {shares.map((s) => (
            <li key={s.user.id}>
              <span className="avatar sm" aria-hidden="true">{initials(s.user.name)}</span>
              <span className="person-name">{s.user.name}</span>
              <span className="person-role">{s.role === 'editor' ? 'Can edit' : 'Can view'}</span>
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                aria-label={`Revoke access for ${s.user.name}`}
                disabled={busy !== null}
                onClick={() => revoke(s.user)}
              >
                {busy === s.user.id ? <LoaderCircle className="spin" size={14} aria-hidden="true" /> : 'Revoke'}
              </button>
            </li>
          ))}
        </ul>
        {shares.length === 0 && <p className="muted small">Only you can see this document so far.</p>}
      </section>

      <form className="share-form" onSubmit={grant}>
        <div className="field">
          <label htmlFor="share-user">Collaborator</label>
          <select id="share-user" value={userId} onChange={(e) => setUserId(e.target.value)}>
            {candidates.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="share-role">Access level</label>
          <select id="share-role" value={role} onChange={(e) => setRole(e.target.value as 'viewer' | 'editor')}>
            <option value="viewer">Can view</option>
            <option value="editor">Can edit</option>
          </select>
        </div>
        <button type="submit" className="btn btn-primary" disabled={busy !== null || !userId}>
          {busy === 'grant' && <LoaderCircle className="spin" size={16} aria-hidden="true" />}
          Grant access
        </button>
      </form>
      <p className="muted small">Granting again to someone who already has access changes their level.</p>
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}
