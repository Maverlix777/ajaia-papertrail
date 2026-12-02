'use client';

import { Info, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { DEMO_USERS, type User } from '../lib/contracts';
import { api, messageOf } from './api';
import { Brand } from './Logo';
import { firstName, initials } from './utils';

export function DemoNotice({ className = '' }: { className?: string }) {
  return (
    <p className={`demo-note ${className}`.trim()} role="note">
      <Info size={16} aria-hidden="true" />
      <span>
        <strong>Public demo, mock data.</strong> Sample users only. Documents may be visible to other visitors and can be
        reset at any time, so don&apos;t enter anything private.
      </span>
    </p>
  );
}

export function LoginScreen({ onLogin }: { onLogin: (user: User) => void }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(id: string) {
    setBusyId(id);
    setError(null);
    try {
      const { user } = await api.login(id);
      onLogin(user);
    } catch (e) {
      setError(messageOf(e));
      setBusyId(null);
    }
  }

  return (
    <main className="login">
      <div className="login-card">
        <Brand />
        <h1>Write it down. Share it quietly.</h1>
        <p className="lede">A calm place for documents you write alone or with a few people. Pick a demo account to step in.</p>

        <div className="login-users" role="group" aria-label="Demo accounts">
          {DEMO_USERS.map((u) => (
            <button
              key={u.id}
              type="button"
              className="user-btn"
              aria-label={`Continue as ${firstName(u.name)}`}
              disabled={busyId !== null}
              onClick={() => pick(u.id)}
            >
              <span className="avatar" aria-hidden="true">
                {initials(u.name)}
              </span>
              <span className="user-btn-text">
                <span className="user-btn-main">Continue as {firstName(u.name)}</span>
                <span className="user-btn-sub">{u.name}</span>
              </span>
              {busyId === u.id && <LoaderCircle className="spin" size={18} aria-hidden="true" />}
            </button>
          ))}
        </div>

        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}
        <DemoNotice />
      </div>
    </main>
  );
}
