"use client";

import * as React from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import LinkExtension from "@tiptap/extension-link";
import ImageExtension from "@tiptap/extension-image";
import {
  Bold,
  Code,
  Code2,
  Eraser,
  Eye,
  Heading2,
  Heading3,
  Heading4,
  Image as ImageIcon,
  Italic,
  Link2,
  Link2Off,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Redo2,
  Strikethrough,
  Undo2,
} from "lucide-react";
import { Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { ImageInsertDialog, LinkInsertDialog } from "./editor-dialogs";

function ToolbarButton({
  title,
  active,
  disabled,
  onClick,
  children,
}: {
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active || undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-40",
        active && "bg-secondary text-foreground"
      )}
    >
      {children}
    </button>
  );
}

function ToolbarSeparator() {
  return <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />;
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export function TipTapHtmlEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (nextHtml: string) => void;
}) {
  const [mode, setMode] = React.useState<"visual" | "html">("visual");
  const [linkDialog, setLinkDialog] = React.useState<null | {
    initialUrl: string;
    hasSelection: boolean;
    from: number;
    to: number;
  }>(null);
  const [imageDialog, setImageDialog] = React.useState(false);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      LinkExtension.configure({
        openOnClick: false,
      }),
      ImageExtension,
    ],
    content: value,
    editorProps: {
      attributes: {
        class:
          "prose prose-slate dark:prose-invert max-w-none min-h-[420px] p-4 focus:outline-none",
      },
    },
    onUpdate({ editor: instance }) {
      onChange(instance.getHTML());
    },
  });

  function switchMode(targetMode: "visual" | "html") {
    if (targetMode === "visual" && editor && mode === "html") {
      editor.commands.setContent(value, { emitUpdate: false });
    }
    setMode(targetMode);
  }

  function openLinkDialog() {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    setLinkDialog({
      initialUrl: (editor.getAttributes("link").href as string) || "",
      hasSelection: from !== to,
      from,
      to,
    });
  }

  function insertLink(href: string, text?: string) {
    if (!editor || !linkDialog) return;
    const { from, to, hasSelection } = linkDialog;
    setLinkDialog(null);
    if (hasSelection) {
      editor
        .chain()
        .focus()
        .setTextSelection({ from, to })
        .extendMarkRange("link")
        .setLink({ href })
        .run();
    } else {
      editor
        .chain()
        .focus()
        .setTextSelection({ from, to })
        .insertContent({
          type: "text",
          text: text || href,
          marks: [{ type: "link", attrs: { href } }],
        })
        .run();
    }
  }

  function insertImage(src: string, alt: string) {
    setImageDialog(false);
    editor?.chain().focus().setImage({ src, alt }).run();
  }

  const text = mode === "visual" && editor ? editor.getText() : stripHtml(value);
  const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
  const charCount = text.length;

  return (
    <Tabs
      value={mode}
      onValueChange={(next) => switchMode(next as "visual" | "html")}
      className="gap-0 overflow-hidden rounded-lg border border-border bg-background"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {mode === "visual" && editor && (
            <>
              <ToolbarButton
                title="Undo"
                disabled={!editor.can().undo()}
                onClick={() => editor.chain().focus().undo().run()}
              >
                <Undo2 className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Redo"
                disabled={!editor.can().redo()}
                onClick={() => editor.chain().focus().redo().run()}
              >
                <Redo2 className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarSeparator />
              <ToolbarButton
                title="Bold"
                active={editor.isActive("bold")}
                onClick={() => editor.chain().focus().toggleBold().run()}
              >
                <Bold className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Italic"
                active={editor.isActive("italic")}
                onClick={() => editor.chain().focus().toggleItalic().run()}
              >
                <Italic className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Strikethrough"
                active={editor.isActive("strike")}
                onClick={() => editor.chain().focus().toggleStrike().run()}
              >
                <Strikethrough className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Inline Code"
                active={editor.isActive("code")}
                onClick={() => editor.chain().focus().toggleCode().run()}
              >
                <Code className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarSeparator />
              <ToolbarButton
                title="Paragraph"
                active={editor.isActive("paragraph")}
                onClick={() => editor.chain().focus().setParagraph().run()}
              >
                <Pilcrow className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Heading 2"
                active={editor.isActive("heading", { level: 2 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              >
                <Heading2 className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Heading 3"
                active={editor.isActive("heading", { level: 3 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
              >
                <Heading3 className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Heading 4"
                active={editor.isActive("heading", { level: 4 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
              >
                <Heading4 className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarSeparator />
              <ToolbarButton
                title="Bullet List"
                active={editor.isActive("bulletList")}
                onClick={() => editor.chain().focus().toggleBulletList().run()}
              >
                <List className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Numbered List"
                active={editor.isActive("orderedList")}
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
              >
                <ListOrdered className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Blockquote"
                active={editor.isActive("blockquote")}
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
              >
                <Quote className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Horizontal Rule"
                onClick={() => editor.chain().focus().setHorizontalRule().run()}
              >
                <Minus className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarSeparator />
              <ToolbarButton
                title="Insert Link"
                active={editor.isActive("link")}
                onClick={openLinkDialog}
              >
                <Link2 className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                title="Remove Link"
                active={editor.isActive("link")}
                disabled={!editor.isActive("link")}
                onClick={() =>
                  editor.chain().focus().extendMarkRange("link").unsetLink().run()
                }
              >
                <Link2Off className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton title="Insert Image (library or URL)" onClick={() => setImageDialog(true)}>
                <ImageIcon className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarSeparator />
              <ToolbarButton
                title="Clear Formatting"
                onClick={() =>
                  editor.chain().focus().unsetAllMarks().clearNodes().run()
                }
              >
                <Eraser className="h-4 w-4" />
              </ToolbarButton>
            </>
          )}
        </div>

        <TabsList className="h-8">
          <TabsTrigger value="visual" className="text-xs">
            <Eye className="size-3.5" />
            <span>Visual</span>
          </TabsTrigger>
          <TabsTrigger value="html" className="text-xs">
            <Code2 className="size-3.5" />
            <span>Raw HTML</span>
          </TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="visual">
        <EditorContent editor={editor} />
      </TabsContent>
      <TabsContent value="html">
        <Textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={18}
          className="min-h-[420px] rounded-none border-0 font-mono text-xs"
          placeholder="<h2>Section Heading</h2><p>Paste or edit raw HTML from sweeppick-writer…</p>"
        />
      </TabsContent>

      {linkDialog && (
        <LinkInsertDialog
          initialUrl={linkDialog.initialUrl}
          hasSelection={linkDialog.hasSelection}
          onClose={() => setLinkDialog(null)}
          onInsert={insertLink}
          onRemove={() => {
            setLinkDialog(null);
            editor?.chain().focus().extendMarkRange("link").unsetLink().run();
          }}
        />
      )}
      {imageDialog && (
        <ImageInsertDialog onClose={() => setImageDialog(false)} onInsert={insertImage} />
      )}

      <div className="flex items-center justify-between border-t border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
        <span>
          {wordCount.toLocaleString()} words · {charCount.toLocaleString()} characters
        </span>
        <span>{mode === "visual" ? "Visual editor" : "Raw HTML"}</span>
      </div>
    </Tabs>
  );
}
