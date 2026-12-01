"use client";

import { Extension, mergeAttributes, Node } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useId, useState } from "react";
import form from "@/components/admin/add-order/add-order.module.css";
import { FieldError } from "@/components/ui/field-error";
import { PLACEHOLDERS, type Placeholder } from "@/lib/placeholders";
import {
  fromDoc,
  PLACEHOLDER_LABELS,
  safeHref,
  toDoc,
  type Doc,
} from "@/lib/rich-text";
import styles from "./content.module.css";

/** A business value in the text (§11.8): one chip that cannot be edited, stored as {name}. */
const Chip = Node.create({
  name: "placeholder",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      name: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-placeholder"),
        renderHTML: (a) => ({ "data-placeholder": a.name }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-placeholder]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        class: styles.chip,
        contenteditable: "false",
      }),
      PLACEHOLDER_LABELS[node.attrs.name as Placeholder] ?? node.attrs.name,
    ];
  },
  renderText({ node }) {
    return `{${node.attrs.name}}`;
  },
});

/** A section heading's fixed anchor (“## Cookies {#cookies}”): kept while Linda edits its words. */
const Anchor = Extension.create({
  name: "headingAnchor",
  addGlobalAttributes() {
    return [
      {
        types: ["heading"],
        attributes: {
          anchor: {
            default: null,
            parseHTML: (el) => el.getAttribute("data-anchor"),
            renderHTML: (a) => (a.anchor ? { "data-anchor": a.anchor } : {}),
            keepOnSplit: false,
          },
        },
      },
    ];
  },
});

/**
 * The admin text editor (§9.12, §11.8): plain text with links and business details as chips; pasted text keeps only
 * that (anything else is dropped). The value is the stored small format (rich-text.ts).
 */
/** A click on a format button leaves the cursor (and the selection) in the text, so typing goes on there. */
const keepCursor = (e: React.MouseEvent) => e.preventDefault();

export function TextEditor({
  id,
  label,
  value,
  onChange,
  max,
  error,
  hint,
  legal = false,
  short = false,
}: {
  /** A field of a sentence or two (a legal page's introduction). */
  short?: boolean;
  /** A legal page: also headings (two levels), bold and lists. */
  legal?: boolean;
  id: string;
  label: string;
  value: string;
  onChange: (stored: string) => void;
  max: number;
  error?: string | null;
  hint?: string;
}) {
  const uid = useId();
  const [linking, setLinking] = useState(false);
  const [href, setHref] = useState("");
  const [hrefError, setHrefError] = useState<string | null>(null);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        italic: false,
        ...(legal
          ? { heading: { levels: [2, 3] } }
          : {
              bold: false,
              bulletList: false,
              heading: false,
              listItem: false,
              listKeymap: false,
              orderedList: false,
            }),
        strike: false,
        underline: false,
        hardBreak: false,
        trailingNode: false,
        link: {
          openOnClick: false,
          autolink: false,
          linkOnPaste: false,
          isAllowedUri: (url) => safeHref(url),
        },
      }),
      Chip,
      ...(legal ? [Anchor] : []),
    ],
    content: toDoc(value),
    editorProps: {
      attributes: {
        id,
        class: `${form.input} ${styles.editable}${short ? ` ${styles.short}` : ""}`,
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": `${uid}-label`,
        "aria-describedby": `${uid}-hint ${id}-error`,
      },
    },
    onUpdate: ({ editor }) => onChange(fromDoc(editor.getJSON() as Doc)),
  });
  const state = useEditorState({
    editor,
    selector: (c) => ({
      link: c.editor?.isActive("link") ?? false,
      h2: c.editor?.isActive("heading", { level: 2 }) ?? false,
      h3: c.editor?.isActive("heading", { level: 3 }) ?? false,
      bold: c.editor?.isActive("bold") ?? false,
      ul: c.editor?.isActive("bulletList") ?? false,
      ol: c.editor?.isActive("orderedList") ?? false,
      empty: c.editor?.state.selection.empty ?? true,
    }),
  });

  const insert = (name: Placeholder) => {
    editor
      ?.chain()
      .focus()
      .insertContent({ type: "placeholder", attrs: { name } })
      .run();
  };
  const applyLink = () => {
    if (!safeHref(href)) {
      setHrefError(
        "A page of the site (/delivery), a place on the page (#cookies), or an https://, mailto: or tel: link.",
      );
      return;
    }
    editor
      ?.chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: href.trim() })
      .run();
    setLinking(false);
  };

  return (
    <div className={form.field}>
      <span id={`${uid}-label`} className={form.label}>
        {label}
      </span>
      <div
        className={styles.toolbar}
        role="toolbar"
        aria-label={`${label}: format`}
      >
        {legal &&
          (
            [
              [
                "h2",
                "Heading",
                () => editor?.chain().focus().toggleHeading({ level: 2 }).run(),
              ],
              [
                "h3",
                "Subheading",
                () => editor?.chain().focus().toggleHeading({ level: 3 }).run(),
              ],
              [
                "bold",
                "Bold",
                () => editor?.chain().focus().toggleBold().run(),
              ],
              [
                "ul",
                "List",
                () => editor?.chain().focus().toggleBulletList().run(),
              ],
              [
                "ol",
                "Numbered list",
                () => editor?.chain().focus().toggleOrderedList().run(),
              ],
            ] as const
          ).map(([k, words, run]) => (
            <button
              key={k}
              type="button"
              className={styles.tool}
              aria-pressed={state?.[k] ?? false}
              disabled={!editor}
              onMouseDown={keepCursor}
              onClick={run}
            >
              {words}
            </button>
          ))}
        <button
          type="button"
          className={styles.tool}
          aria-pressed={state?.link ?? false}
          disabled={!editor || (state?.empty && !state?.link)}
          onMouseDown={keepCursor}
          onClick={() => {
            if (state?.link) {
              editor?.chain().focus().extendMarkRange("link").unsetLink().run();
              return;
            }
            setHref("");
            setHrefError(null);
            setLinking(true);
          }}
        >
          {state?.link ? "Remove the link" : "Link"}
        </button>
        <label className={styles.insert}>
          <span className="visually-hidden">Insert a business detail</span>
          <select
            className={styles.select}
            value=""
            disabled={!editor}
            onChange={(e) => {
              if (e.target.value) insert(e.target.value as Placeholder);
            }}
          >
            <option value="">Insert a business detail…</option>
            {PLACEHOLDERS.map((p) => (
              <option key={p} value={p}>
                {PLACEHOLDER_LABELS[p]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {linking && (
        <div className={styles.linkRow}>
          <label htmlFor={`${uid}-href`} className={form.label}>
            Link to
          </label>
          <input
            id={`${uid}-href`}
            className={form.input}
            value={href}
            autoFocus
            placeholder="/delivery-and-collection"
            aria-invalid={hrefError ? true : undefined}
            aria-describedby={`${uid}-href-error`}
            onChange={(e) => {
              setHref(e.target.value);
              setHrefError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              }
              if (e.key === "Escape") setLinking(false);
            }}
          />
          <div className={styles.linkButtons}>
            <button type="button" className={styles.tool} onClick={applyLink}>
              Add the link
            </button>
            <button
              type="button"
              className={styles.tool}
              onClick={() => setLinking(false)}
            >
              Cancel
            </button>
          </div>
          {hrefError && (
            <p id={`${uid}-href-error`} className={styles.error} role="alert">
              {hrefError}
            </p>
          )}
        </div>
      )}
      <EditorContent
        editor={editor}
        className={error ? styles.invalid : undefined}
      />
      <span id={`${uid}-hint`} className={styles.hint}>
        {hint ? `${hint} ` : ""}
        {value.length} / {max}
      </span>
      <FieldError id={`${id}-error`} message={error ?? null} />
    </div>
  );
}
