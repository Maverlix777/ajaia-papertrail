'use client';

import { FileText, LoaderCircle, LogOut, Plus, Upload } from 'lucide-react';
import type { ChangeEvent } from 'react';
import type { DocSummary, User } from '../lib/contracts';
import type { DocList } from './api';
import { DemoNotice } from './LoginScreen';
import { Brand } from './Logo';
import { cx, initials, roleLabel, timeAgo } from './utils';

type Props = {
  user: User;
  list: DocList | null;
  listError: string | null;
  activeId: string | null;
  creating: boolean;
  importing: boolean;
  onOpen: (id: string) => void;
  onNew: () => void;
  onImport: (file: File) => void;
  onRetry: () => void;
  onSignOut: () => void;
};

function DocRow({ doc, active, shared, onOpen }: { doc: DocSummary; active: boolean; shared: boolean; onOpen: (id: string) => void }) {
  const meta = shared ? `${doc.owner.name} · ${roleLabel(doc.role)}` : `Edited ${timeAgo(doc.updatedAt)}`;
  return (
    <li>
      <button
        type="button"
        className={cx('doc-row', active && 'is-active')}
        aria-label={doc.title}
        title={doc.title}
        aria-current={active ? 'true' : undefined}
        onClick={() => onOpen(doc.id)}
      >
        <FileText size={16} aria-hidden="true" className="doc-row-icon" />
        <span className="doc-row-text">
          <span className="doc-row-title">{doc.title || 'Untitled'}</span>
          <span className="doc-row-meta">{meta}</span>
        </span>
      </button>
    </li>
  );
}

function Skeleton() {
  return (
    <ul className="skeleton-list" aria-hidden="true">
      {[70, 55, 80].map((w, i) => (
        <li key={i} className="skeleton-row">
          <span className="sk sk-icon" />
          <span className="sk-col">
            <span className="sk" style={{ width: `${w}%` }} />
            <span className="sk sk-sm" style={{ width: '40%' }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Sidebar(p: Props) {
  function pickFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) p.onImport(f);
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <Brand />
      </div>

      <div className="sidebar-actions">
        <button type="button" className="btn btn-primary btn-block" onClick={p.onNew} disabled={p.creating}>
          {p.creating ? <LoaderCircle className="spin" size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
          New document
        </button>
        <label className={cx('btn btn-quiet btn-block file-btn', p.importing && 'is-busy')}>
          <input type="file" className="sr-only" accept=".txt,.md,.markdown,.docx,.html,.htm" aria-describedby="import-formats" disabled={p.importing} onChange={pickFile} />
          {p.importing ? <LoaderCircle className="spin" size={16} aria-hidden="true" /> : <Upload size={16} aria-hidden="true" />}
          Import file
        </label>
        <span id="import-formats" className="nav-empty">.txt, .md / .markdown, .docx, .html / .htm · 2 MiB max</span>
      </div>

      <nav className="doc-nav" aria-label="Your documents">
        {p.listError ? (
          <div className="state-box">
            <p>{p.listError}</p>
            <button type="button" className="btn btn-quiet btn-sm" onClick={p.onRetry}>
              Try again
            </button>
          </div>
        ) : (
          <>
            <section>
              <h2 className="nav-heading">My documents</h2>
              {!p.list ? (
                <Skeleton />
              ) : p.list.owned.length === 0 ? (
                <p className="nav-empty">Nothing here yet. Create your first document.</p>
              ) : (
                <ul className="doc-list">
                  {p.list.owned.map((d) => (
                    <DocRow key={d.id} doc={d} shared={false} active={d.id === p.activeId} onOpen={p.onOpen} />
                  ))}
                </ul>
              )}
            </section>
            <section>
              <h2 className="nav-heading">Shared with me</h2>
              {!p.list ? (
                <Skeleton />
              ) : p.list.shared.length === 0 ? (
                <p className="nav-empty">Documents others share with you will show up here.</p>
              ) : (
                <ul className="doc-list">
                  {p.list.shared.map((d) => (
                    <DocRow key={d.id} doc={d} shared active={d.id === p.activeId} onOpen={p.onOpen} />
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </nav>

      <div className="sidebar-foot">
        <DemoNotice className="compact" />
        <div className="user-chip">
          <span className="avatar sm" aria-hidden="true">{initials(p.user.name)}</span>
          <span className="user-chip-name">{p.user.name}</span>
          <button type="button" className="icon-btn" onClick={p.onSignOut} aria-label="Sign out" title="Sign out">
            <LogOut size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
