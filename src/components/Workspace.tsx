'use client';

import { FileText, Lock, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Doc, DocSummary, User } from '../lib/contracts';
import { DocumentPane, type PaneHandle } from './DocumentPane';
import { LoginScreen } from './LoginScreen';
import { LogoMark } from './Logo';
import { Sidebar } from './Sidebar';
import { api, messageOf, toSummary, ApiError, type DocList } from './api';

type View =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'error'; status: number; message: string }
  | { state: 'ready'; doc: Doc; nonce: number; fresh: boolean };

type Mode = 'push' | 'replace' | 'none';

function docIdFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get('doc');
}

function writeUrl(id: string | null, mode: Mode) {
  if (mode === 'none') return;
  const url = id ? `/?doc=${encodeURIComponent(id)}` : '/';
  if (window.location.pathname + window.location.search === url) return;
  if (mode === 'push') window.history.pushState(null, '', url);
  else window.history.replaceState(null, '', url);
}

/** Top level: session bootstrap, login or workspace. */
export default function Workspace() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  const boot = useCallback(() => {
    setBooting(true);
    setBootError(null);
    api
      .session()
      .then((r) => setUser(r.user))
      .catch((e) => setBootError(messageOf(e)))
      .finally(() => setBooting(false));
  }, []);

  useEffect(boot, [boot]);

  if (booting) {
    return (
      <main className="boot" aria-busy="true">
        <LogoMark size={40} />
        <span className="sr-only">Loading Papertrail…</span>
        <span className="sk sk-boot" aria-hidden="true" />
      </main>
    );
  }
  if (bootError) {
    return (
      <main className="boot">
        <LogoMark size={40} />
        <p role="alert">{bootError}</p>
        <button type="button" className="btn btn-primary" onClick={boot}>
          Try again
        </button>
      </main>
    );
  }
  if (!user) return <LoginScreen onLogin={setUser} />;
  return <Shell key={user.id} user={user} onSignedOut={() => setUser(null)} />;
}

function Shell({ user, onSignedOut }: { user: User; onSignedOut: () => void }) {
  const [list, setList] = useState<DocList | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [view, setView] = useState<View>({ state: 'idle' });
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);

  const paneRef = useRef<PaneHandle | null>(null);
  const reqRef = useRef(0);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 8000);
  }, []);

  const loadList = useCallback(async () => {
    setListError(null);
    try {
      setList(await api.list());
    } catch (e) {
      setListError(messageOf(e));
    }
  }, []);

  const loadDoc = useCallback(async (id: string, mode: Mode) => {
    const token = ++reqRef.current;
    setActiveId(id);
    setView({ state: 'loading' });
    writeUrl(id, mode);
    try {
      const doc = await api.get(id);
      if (token !== reqRef.current) return;
      setView({ state: 'ready', doc, nonce: token, fresh: false });
    } catch (e) {
      if (token !== reqRef.current) return;
      setView({
        state: 'error',
        status: e instanceof ApiError ? e.status : 0,
        message: messageOf(e),
      });
    }
  }, []);

  const showDoc = useCallback((doc: Doc, mode: Mode, fresh: boolean) => {
    const token = ++reqRef.current;
    setActiveId(doc.id);
    setView({ state: 'ready', doc, nonce: token, fresh });
    writeUrl(doc.id, mode);
  }, []);

  const closeDoc = useCallback((mode: Mode) => {
    reqRef.current += 1;
    setActiveId(null);
    setView({ state: 'idle' });
    writeUrl(null, mode);
  }, []);

  /** Save pending edits before leaving the current document. */
  const guard = useCallback(async (): Promise<boolean> => {
    const h = paneRef.current;
    if (!h || !h.isDirty()) return true;
    if (await h.flush()) return true;
    return window.confirm('Your latest edits could not be saved. Leave anyway and lose them?');
  }, []);

  // Initial load + deep link.
  useEffect(() => {
    void loadList();
    const id = docIdFromUrl();
    if (id) void loadDoc(id, 'replace');
  }, [loadList, loadDoc]);

  // Browser back/forward.
  useEffect(() => {
    async function onPop() {
      const id = docIdFromUrl();
      await guard();
      if (id) void loadDoc(id, 'none');
      else closeDoc('none');
    }
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [guard, loadDoc, closeDoc]);

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  const open = useCallback(
    async (id: string) => {
      if (id === activeId && view.state === 'ready') return;
      if (!(await guard())) return;
      void loadDoc(id, 'push');
    },
    [activeId, view.state, guard, loadDoc],
  );

  const onSaved = useCallback((doc: Doc) => {
    const s = toSummary(doc);
    const patch = (arr: DocSummary[]) => arr.map((d) => (d.id === s.id ? s : d));
    setList((l) => (l ? { owned: patch(l.owned), shared: patch(l.shared) } : l));
  }, []);

  async function reloadLatest(id: string) {
    const token = reqRef.current;
    // Leave the dirty editor mounted until the replacement is available.
    const doc = await api.get(id);
    if (token !== reqRef.current) return;
    onSaved(doc);
    showDoc(doc, 'none', false);
  }

  const addToList = useCallback((doc: Doc) => {
    const s = toSummary(doc);
    setList((l) => ({ owned: [s, ...(l?.owned ?? []).filter((d) => d.id !== s.id)], shared: l?.shared ?? [] }));
  }, []);

  async function createDoc() {
    if (!(await guard())) return;
    setCreating(true);
    try {
      const { document } = await api.create({});
      addToList(document);
      showDoc(document, 'push', true);
    } catch (e) {
      showNotice(messageOf(e));
    } finally {
      setCreating(false);
    }
  }

  async function importFile(file: File) {
    if (!(await guard())) return;
    setImporting(true);
    try {
      const { document } = await api.importFile(file);
      addToList(document);
      showDoc(document, 'push', false);
    } catch (e) {
      showNotice(messageOf(e));
    } finally {
      setImporting(false);
    }
  }

  async function signOut() {
    if (!(await guard())) return;
    try {
      await api.logout();
    } catch (e) {
      showNotice(messageOf(e));
      return;
    }
    writeUrl(null, 'replace');
    onSignedOut();
  }

  function onDeleted(id: string) {
    setList((l) => (l ? { owned: l.owned.filter((d) => d.id !== id), shared: l.shared.filter((d) => d.id !== id) } : l));
    closeDoc('replace');
  }

  const mobileView = activeId ? 'doc' : 'list';

  return (
    <div className="shell" data-view={mobileView}>
      <Sidebar
        user={user}
        list={list}
        listError={listError}
        activeId={activeId}
        creating={creating}
        importing={importing}
        onOpen={open}
        onNew={createDoc}
        onImport={importFile}
        onRetry={loadList}
        onSignOut={signOut}
      />

      <main className="main" aria-busy={view.state === 'loading'}>
        {notice && (
          <div className="toast" role="alert">
            <span>{notice}</span>
            <button type="button" className="icon-btn" aria-label="Dismiss message" onClick={() => setNotice(null)}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        {view.state === 'ready' && (
          <DocumentPane
            key={`${view.doc.id}:${view.nonce}`}
            doc={view.doc}
            user={user}
            autoFocusTitle={view.fresh}
            handleRef={paneRef}
            onSaved={onSaved}
            onDeleted={onDeleted}
            onReload={reloadLatest}
            onCopyCreated={(d) => {
              addToList(d);
              showDoc(d, 'push', false);
            }}
            onBack={async () => {
              if (await guard()) closeDoc('push');
            }}
            onError={showNotice}
          />
        )}

        {view.state === 'loading' && <PaperSkeleton onBack={() => closeDoc('push')} />}

        {view.state === 'error' && (
          <div className="empty" role="alert">
            <div className="empty-art">
              <Lock size={28} aria-hidden="true" />
            </div>
            <h1>{view.status === 404 || view.status === 403 ? 'Document unavailable' : 'Couldn’t open the document'}</h1>
            <p>
              {view.status === 404 || view.status === 403
                ? 'It may have been deleted, or it hasn’t been shared with you.'
                : view.message}
            </p>
            <div className="empty-actions">
              {view.status !== 404 && view.status !== 403 && activeId && (
                <button type="button" className="btn btn-primary" onClick={() => void loadDoc(activeId, 'none')}>
                  Try again
                </button>
              )}
              <button type="button" className="btn btn-quiet" onClick={() => closeDoc('replace')}>
                Back to documents
              </button>
            </div>
          </div>
        )}

        {view.state === 'idle' && (
          <div className="empty">
            <div className="empty-art">
              <FileText size={28} aria-hidden="true" />
            </div>
            <h1>Hello, {user.name.split(' ')[0]}.</h1>
            <p>Choose a document from the list, or start a blank page whenever you’re ready.</p>
          </div>
        )}
      </main>
    </div>
  );
}

function PaperSkeleton({ onBack }: { onBack: () => void }) {
  return (
    <section className="doc" aria-label="Loading document" aria-busy="true">
      <header className="doc-head">
        <button type="button" className="btn btn-quiet btn-sm back-btn" onClick={onBack} aria-label="Back to documents">
          <span>Documents</span>
        </button>
        <span className="sk sk-pill" aria-hidden="true" />
      </header>
      <div className="doc-scroll">
        <div className="paper" aria-hidden="true">
          <span className="sk sk-title" />
          <span className="sk" style={{ width: '96%' }} />
          <span className="sk" style={{ width: '88%' }} />
          <span className="sk" style={{ width: '92%' }} />
          <span className="sk" style={{ width: '60%' }} />
        </div>
      </div>
    </section>
  );
}
