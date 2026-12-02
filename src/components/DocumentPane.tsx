'use client';

import StarterKit from '@tiptap/starter-kit';
import { EditorContent, useEditor } from '@tiptap/react';
import {
  AlertTriangle,
  ChevronLeft,
  Download,
  Eye,
  LoaderCircle,
  Save as SaveIcon,
  Share2,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { Doc, Share, User } from '../lib/contracts';
import { ApiError, api, messageOf } from './api';
import { Modal } from './Modal';
import { ShareDialog } from './ShareDialog';
import { Toolbar } from './Toolbar';
import { cx, roleLabel } from './utils';

export type PaneHandle = { flush: () => Promise<boolean>; isDirty: () => boolean };

type Status = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict';

const STATUS_TEXT: Record<Status, string> = {
  saved: 'Saved',
  dirty: 'Unsaved changes',
  saving: 'Saving…',
  error: 'Not saved',
  conflict: 'Conflict',
};

const AUTOSAVE_MS = 1500;

type Props = {
  doc: Doc;
  user: User;
  autoFocusTitle?: boolean;
  handleRef: MutableRefObject<PaneHandle | null>;
  onSaved: (doc: Doc) => void;
  onDeleted: (id: string) => void;
  onReload: (id: string) => Promise<void>;
  onCopyCreated: (doc: Doc) => void;
  onBack: () => void;
  onError: (message: string) => void;
};

export function DocumentPane({ doc, autoFocusTitle, handleRef, onSaved, onDeleted, onReload, onCopyCreated, onBack, onError }: Props) {
  const canEdit = doc.role === 'owner' || doc.role === 'editor';
  const isOwner = doc.role === 'owner';

  const [title, setTitle] = useState(doc.title);
  const [status, setStatus] = useState<Status>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [shares, setShares] = useState<Share[]>(doc.shares ?? []);
  const [shareOpen, setShareOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copying, setCopying] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [reloadError, setReloadError] = useState<string | null>(null);

  const titleRef = useRef(doc.title);
  const titleInput = useRef<HTMLInputElement>(null);
  const revision = useRef(doc.revision);
  const version = useRef(0); // bumped on every local edit
  const savedVersion = useRef(0); // version known to be on the server
  const conflict = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);

  const isDirty = useCallback(() => version.current !== savedVersion.current, []);

  const doSave = useCallback(async (): Promise<boolean> => {
    const ed = editorRef.current;
    if (!canEdit || !ed) return true;
    if (conflict.current) return false;
    if (!isDirty()) return true;
    const sent = version.current;
    setStatus('saving');
    setSaveError(null);
    try {
      const { document: saved } = await api.patch(doc.id, {
        title: titleRef.current.trim() || 'Untitled document',
        html: ed.getHTML(),
        revision: revision.current,
      });
      revision.current = saved.revision;
      savedVersion.current = sent;
      onSaved(saved);
      if (version.current === sent) {
        setStatus('saved');
        if (saved.title !== titleRef.current && titleRef.current.trim() === '') {
          titleRef.current = saved.title;
          setTitle(saved.title);
        }
      } else {
        setStatus('dirty');
        schedule();
      }
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        conflict.current = true;
        setStatus('conflict');
      } else {
        setStatus('error');
        setSaveError(messageOf(e));
      }
      return false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canEdit, doc.id, isDirty, onSaved]);

  const save = useCallback((): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    queue.current = queue.current.then(doSave, doSave);
    return queue.current;
  }, [doSave]);

  const saveRef = useRef(save);
  saveRef.current = save;

  function schedule() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveRef.current(), AUTOSAVE_MS);
  }

  const markDirty = useCallback(() => {
    if (!canEdit || conflict.current) return;
    version.current += 1;
    setStatus((s) => (s === 'saving' ? s : 'dirty'));
    schedule();
  }, [canEdit]);

  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: false })],
    content: doc.html,
    editable: canEdit,
    immediatelyRender: false,
    editorProps: {
      attributes: { 'aria-label': 'Document body', 'aria-multiline': 'true', role: 'textbox', spellcheck: 'true' },
    },
    onUpdate: () => markDirty(),
  });
  editorRef.current = editor;

  // Expose flush/dirty to the workspace so navigation never drops edits.
  useEffect(() => {
    const handle: PaneHandle = { flush: () => saveRef.current(), isDirty };
    handleRef.current = handle;
    return () => {
      if (handleRef.current === handle) handleRef.current = null;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [handleRef, isDirty]);

  // Ctrl/Cmd+S
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (canEdit) void saveRef.current();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canEdit]);

  // Warn before closing the tab with unsaved work.
  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (isDirty()) {
        e.preventDefault();
        e.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (autoFocusTitle && canEdit) {
      titleInput.current?.focus();
      titleInput.current?.select();
    }
  }, [autoFocusTitle, canEdit]);

  function markClean() {
    if (timer.current) clearTimeout(timer.current);
    savedVersion.current = version.current;
    conflict.current = false;
  }

  async function onExport(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!isDirty()) return;
    e.preventDefault();
    const ok = await save();
    if (!ok) {
      onError('Save your changes first so the export includes them.');
      return;
    }
    const a = window.document.createElement('a');
    a.href = api.exportUrl(doc.id);
    a.download = '';
    a.click();
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      await api.remove(doc.id);
      markClean();
      setDeleteOpen(false);
      onDeleted(doc.id);
    } catch (e) {
      setDeleteOpen(false);
      onError(messageOf(e));
    } finally {
      setDeleting(false);
    }
  }

  async function saveCopy() {
    if (!editor) return;
    setCopying(true);
    try {
      const copyTitle = `${titleRef.current.trim() || 'Untitled'} (my copy)`;
      const { document: created } = await api.create({ title: copyTitle });
      const { document: filled } = await api.patch(created.id, {
        title: copyTitle,
        html: editor.getHTML(),
        revision: created.revision,
      });
      markClean();
      onCopyCreated(filled);
    } catch (e) {
      onError(messageOf(e));
    } finally {
      setCopying(false);
    }
  }

  async function reloadLatest() {
    setReloading(true);
    setReloadError(null);
    try {
      await onReload(doc.id);
    } catch (e) {
      setReloadError(messageOf(e));
    } finally {
      setReloading(false);
    }
  }

  return (
    <section className="doc" aria-label="Document">
      <header className="doc-head">
        <button type="button" className="btn btn-quiet btn-sm back-btn" onClick={onBack} aria-label="Back to documents">
          <ChevronLeft size={16} aria-hidden="true" />
          <span>Documents</span>
        </button>
        <span className={cx('pill', `pill-${doc.role}`)}>
          {!canEdit && <Eye size={13} aria-hidden="true" />}
          {roleLabel(doc.role)}
          {!isOwner && <span className="pill-by"> · {doc.owner.name}</span>}
        </span>

        <div className="doc-actions">
          {canEdit && (
            <span className={cx('status', `status-${status}`)} role="status" aria-live="polite">
              {STATUS_TEXT[status]}
            </span>
          )}
          {canEdit && (
            <button type="button" className="btn btn-primary" onClick={() => void save()}>
              {status === 'saving' ? <LoaderCircle className="spin" size={16} aria-hidden="true" /> : <SaveIcon size={16} aria-hidden="true" />}
              <span>Save</span>
            </button>
          )}
          {isOwner && (
            <button type="button" className="btn btn-quiet" onClick={() => setShareOpen(true)}>
              <Share2 size={16} aria-hidden="true" />
              <span>Share</span>
            </button>
          )}
          <a className="btn btn-quiet" href={api.exportUrl(doc.id)} download onClick={onExport}>
            <Download size={16} aria-hidden="true" />
            <span className="label-wide">Export text</span>
          </a>
          {isOwner && (
            <button type="button" className="icon-btn danger" aria-label="Delete document" title="Delete document" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={17} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {canEdit && <Toolbar editor={editor} />}

      <div className="doc-scroll">
        {status === 'conflict' && (
          <div className="banner banner-warn" role="alert">
            <AlertTriangle size={18} aria-hidden="true" />
            <div>
              <strong>Someone saved a newer version.</strong> Saving is paused so nothing gets overwritten. Loading the latest
              version will replace your unsaved edits if it succeeds.
              {reloadError && <p>Couldn’t load the latest version. {reloadError} Your edits are still here.</p>}
              <div className="banner-actions">
                <button type="button" className="btn btn-primary btn-sm" onClick={saveCopy} disabled={copying || reloading}>
                  {copying && <LoaderCircle className="spin" size={14} aria-hidden="true" />}
                  Keep my edits as a copy
                </button>
                <button type="button" className="btn btn-quiet btn-sm" onClick={reloadLatest} disabled={copying || reloading}>
                  {reloading ? 'Loading latest version…' : 'Load latest version'}
                </button>
              </div>
            </div>
          </div>
        )}
        {status === 'error' && (
          <div className="banner banner-error" role="alert">
            <AlertTriangle size={18} aria-hidden="true" />
            <div>
              <strong>Couldn&apos;t save.</strong> {saveError} Your edits are still here. Use Save to try again.
            </div>
          </div>
        )}
        {!canEdit && (
          <div className="banner banner-info">
            <Eye size={18} aria-hidden="true" />
            <div>You have view-only access to this document.</div>
          </div>
        )}

        <article
          className="paper"
          onMouseDown={(e) => {
            if (canEdit && e.target === e.currentTarget) {
              e.preventDefault();
              editor?.commands.focus('end');
            }
          }}
        >
          <input
            ref={titleInput}
            className="title-input"
            aria-label="Document title"
            placeholder="Untitled document"
            value={title}
            maxLength={200}
            readOnly={!canEdit}
            onChange={(e) => {
              setTitle(e.target.value);
              titleRef.current = e.target.value;
              markDirty();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                editor?.commands.focus('start');
              }
            }}
          />
          <EditorContent editor={editor} className="editor" />
        </article>
      </div>

      {shareOpen && (
        <ShareDialog docId={doc.id} owner={doc.owner} shares={shares} onChange={setShares} onClose={() => setShareOpen(false)} />
      )}
      {deleteOpen && (
        <Modal title="Delete this document?" compact onClose={() => !deleting && setDeleteOpen(false)}>
          <p className="muted">
            “{title.trim() || 'Untitled document'}” and its sharing settings will be removed for everyone. This can&apos;t be undone.
          </p>
          <div className="modal-actions">
            <button type="button" className="btn btn-quiet" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={confirmDelete} disabled={deleting}>
              {deleting && <LoaderCircle className="spin" size={16} aria-hidden="true" />}
              Delete permanently
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
