"use client";

import * as React from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import LinkExtension from "@tiptap/extension-link";
import ImageExtension from "@tiptap/extension-image";
import {
  Bold,
  Code2,
  Eye,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
} from "lucide-react";
import { Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function TipTapHtmlEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (nextHtml: string) => void;
}) {
  const [mode, setMode] = React.useState<"visual" | "html">("visual");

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

  function promptLink() {
    if (!editor) return;
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Enter URL", prev || "https://www.amazon.com/dp/");
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {mode === "visual" && editor && (
            <>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleBold().run()}
                className={cn(
                  "rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground",
                  editor.isActive("bold") && "bg-secondary text-foreground"
                )}
                title="Bold"
              >
                <Bold className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleItalic().run()}
                className={cn(
                  "rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground",
                  editor.isActive("italic") && "bg-secondary text-foreground"
                )}
                title="Italic"
              >
                <Italic className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                className={cn(
                  "rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground",
                  editor.isActive("heading", { level: 2 }) && "bg-secondary text-foreground"
                )}
                title="Heading 2"
              >
                <Heading2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                className={cn(
                  "rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground",
                  editor.isActive("heading", { level: 3 }) && "bg-secondary text-foreground"
                )}
                title="Heading 3"
              >
                <Heading3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                className={cn(
                  "rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground",
                  editor.isActive("bulletList") && "bg-secondary text-foreground"
                )}
                title="Bullet List"
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                className={cn(
                  "rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground",
                  editor.isActive("orderedList") && "bg-secondary text-foreground"
                )}
                title="Numbered List"
              >
                <ListOrdered className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
                className={cn(
                  "rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground",
                  editor.isActive("blockquote") && "bg-secondary text-foreground"
                )}
                title="Blockquote"
              >
                <Quote className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={promptLink}
                className={cn(
                  "rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground",
                  editor.isActive("link") && "bg-secondary text-foreground"
                )}
                title="Insert Link"
              >
                <Link2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-md border border-border bg-background p-0.5 text-xs">
          <button
            type="button"
            onClick={() => switchMode("visual")}
            className={cn(
              "inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium",
              mode === "visual" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
            )}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Visual</span>
          </button>
          <button
            type="button"
            onClick={() => switchMode("html")}
            className={cn(
              "inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium",
              mode === "html" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
            )}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Raw HTML</span>
          </button>
        </div>
      </div>

      {mode === "visual" ? (
        <EditorContent editor={editor} />
      ) : (
        <Textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={18}
          className="min-h-[420px] rounded-none border-0 font-mono text-xs"
          placeholder="<h2>Section Heading</h2><p>Paste or edit raw HTML from sweeppick-writer…</p>"
        />
      )}
    </div>
  );
}

