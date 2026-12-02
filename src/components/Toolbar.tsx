'use client';

import type { Editor } from '@tiptap/react';
import { useEditorState } from '@tiptap/react';
import { Bold, Heading1, Heading2, Heading3, Italic, List, ListOrdered, Underline } from 'lucide-react';
import type { ComponentType } from 'react';

type Item = {
  label: string;
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  key: string;
  active: (e: Editor) => boolean;
  run: (e: Editor) => void;
};

const ITEMS: Array<Item | 'sep'> = [
  { label: 'Bold', icon: Bold, key: 'Mod+B', active: (e) => e.isActive('bold'), run: (e) => e.chain().focus().toggleBold().run() },
  { label: 'Italic', icon: Italic, key: 'Mod+I', active: (e) => e.isActive('italic'), run: (e) => e.chain().focus().toggleItalic().run() },
  { label: 'Underline', icon: Underline, key: 'Mod+U', active: (e) => e.isActive('underline'), run: (e) => e.chain().focus().toggleUnderline().run() },
  'sep',
  { label: 'Heading 1', icon: Heading1, key: '', active: (e) => e.isActive('heading', { level: 1 }), run: (e) => e.chain().focus().toggleHeading({ level: 1 }).run() },
  { label: 'Heading 2', icon: Heading2, key: '', active: (e) => e.isActive('heading', { level: 2 }), run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run() },
  { label: 'Heading 3', icon: Heading3, key: '', active: (e) => e.isActive('heading', { level: 3 }), run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run() },
  'sep',
  { label: 'Bullet list', icon: List, key: '', active: (e) => e.isActive('bulletList'), run: (e) => e.chain().focus().toggleBulletList().run() },
  { label: 'Numbered list', icon: ListOrdered, key: '', active: (e) => e.isActive('orderedList'), run: (e) => e.chain().focus().toggleOrderedList().run() },
];

export function Toolbar({ editor }: { editor: Editor | null }) {
  const active = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      const map: Record<string, boolean> = {};
      if (ed) for (const it of ITEMS) if (it !== 'sep') map[it.label] = it.active(ed);
      return map;
    },
    equalityFn: (a, b) => {
      if (!a || !b) return a === b;
      const ka = Object.keys(a);
      return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
    },
  });

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      {ITEMS.map((it, i) => {
        if (it === 'sep') return <span key={`s${i}`} className="toolbar-sep" aria-hidden="true" />;
        const Icon = it.icon;
        const on = Boolean(active?.[it.label]);
        return (
          <button
            key={it.label}
            type="button"
            className="tool-btn"
            aria-label={it.label}
            title={it.key ? `${it.label} (${it.key.replace('Mod', 'Ctrl/⌘')})` : it.label}
            aria-pressed={on}
            disabled={!editor}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor && it.run(editor)}
          >
            <Icon size={18} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
