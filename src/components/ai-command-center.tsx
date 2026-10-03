"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Command, Send, Sparkles } from "lucide-react";

export const AI_COMMAND_EVENT = "compliance-ai-command";

/** Global launcher. The full conversation lives in /copilot, not in a cramped modal. */
export function AiCommandCenter() {
  const router = useRouter();
  const [query, setQuery] = useState("");

  function openCopilot(prompt?: string) {
    const suffix = prompt?.trim() ? `?q=${encodeURIComponent(prompt.trim())}` : "";
    router.push(`/copilot${suffix}`);
  }

  useEffect(() => {
    const handleCommand = (event: Event) => {
      const prompt = (event as CustomEvent<{ prompt?: string }>).detail?.prompt;
      openCopilot(prompt);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openCopilot();
      }
    };
    window.addEventListener(AI_COMMAND_EVENT, handleCommand);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener(AI_COMMAND_EVENT, handleCommand);
      window.removeEventListener("keydown", handleKeyDown);
    };
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    openCopilot(query);
    setQuery("");
  }

  return (
    <form onSubmit={submit} className="hidden w-[min(46vw,620px)] lg:block">
      <div className="flex h-11 items-center gap-2 rounded-xl border border-border bg-surface px-2 shadow-sm transition focus-within:border-accent/45 focus-within:ring-4 focus-within:ring-accent/10">
        <Sparkles className="ml-2 h-4 w-4 shrink-0 text-accent" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ask AI to review, find, prepare, or explain…" className="min-w-0 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground" aria-label="Ask Compliance Copilot" />
        <span className="hidden items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[10px] text-muted-foreground xl:flex"><Command className="h-3 w-3" />K</span>
        <button type="submit" className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-foreground" aria-label="Open Copilot"><Send className="h-3.5 w-3.5" /></button>
      </div>
    </form>
  );
}

