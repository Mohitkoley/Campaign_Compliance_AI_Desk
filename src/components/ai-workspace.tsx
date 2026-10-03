"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Bot, ChevronLeft, Clock3, ExternalLink, LoaderCircle, MessageSquareText, PanelLeft, Plus, Send, Sparkles, Trash2, X } from "lucide-react";

import { AssistantActions, AssistantDynamicUi } from "@/components/assistant-dynamic-ui";
import type { AssistantReply } from "@/lib/ai/workspace-assistant-types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type ChatMessage = { id: string; role: "user" | "assistant"; text: string; reply?: AssistantReply; createdAt: string };
type Conversation = { id: string; title: string; createdAt: string; updatedAt: string; messages: ChatMessage[] };
type ActiveWorkflow = { path: string; label: string };

const starterPrompts = ["Show my live compliance overview", "What needs attention right now?", "Help me review a new creative", "Open the public monitoring triage"];

type StoredMessage = { id: string; role: "user" | "assistant"; content: string; response: AssistantReply | null; created_at: string };
type StoredConversation = { id: string; title: string; created_at: string; updated_at: string; copilot_messages?: StoredMessage[] };

function fromStoredConversation(conversation: StoredConversation): Conversation {
  return {
    id: conversation.id,
    title: conversation.title,
    createdAt: conversation.created_at,
    updatedAt: conversation.updated_at,
    messages: (conversation.copilot_messages ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at)).map((message) => ({
      id: message.id,
      role: message.role,
      text: message.content,
      reply: message.response ?? undefined,
      createdAt: message.created_at,
    })),
  };
}

export function AiWorkspace({ organizationId, userId }: { organizationId: string; userId: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestedWorkflow = searchParams.get("workflow");
  const initialWorkflow = requestedWorkflow?.startsWith("/") && !requestedWorkflow.startsWith("//")
    ? { path: requestedWorkflow, label: "Workspace workflow" }
    : null;
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [workflow, setWorkflow] = useState<ActiveWorkflow | null>(initialWorkflow);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const workflowFrameRef = useRef<HTMLIFrameElement>(null);
  const autoPromptHandled = useRef(false);

  const active = useMemo(() => conversations.find((conversation) => conversation.id === activeId) ?? conversations[0], [activeId, conversations]);
  const latestReply = [...(active?.messages ?? [])].reverse().find((message) => message.role === "assistant" && message.reply)?.reply;

  useEffect(() => {
    let activeRequest = true;
    async function loadHistory() {
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase
        .from("copilot_conversations")
        .select("id, title, created_at, updated_at, copilot_messages(id, role, content, response, created_at)")
        .order("updated_at", { ascending: false })
        .limit(30);

      if (!activeRequest) return;
      if (error) console.error("Unable to load Copilot history.", error);
      const history = ((data ?? []) as unknown as StoredConversation[]).map(fromStoredConversation);
      setConversations(history);
      setActiveId(history[0]?.id ?? null);
      setLoaded(true);
    }
    void loadHistory();
    return () => { activeRequest = false; };
  }, []);

  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), [active?.messages, loading]);

  useEffect(() => {
    const prompt = searchParams.get("q")?.trim();
    if (loaded && active && prompt && !autoPromptHandled.current) {
      autoPromptHandled.current = true;
      void ask(prompt);
    }
    // The launcher query should be submitted only once after history hydration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, active?.id, searchParams]);

  useEffect(() => {
    const openWorkflow = (event: Event) => {
      const detail = (event as CustomEvent<Partial<ActiveWorkflow>>).detail;
      if (detail?.path?.startsWith("/") && !detail.path.startsWith("//")) {
        setWorkflow({ path: detail.path, label: detail.label?.slice(0, 80) || "Workspace workflow" });
      }
    };
    window.addEventListener("compliance-workspace-open", openWorkflow);
    return () => window.removeEventListener("compliance-workspace-open", openWorkflow);
  }, []);

  function openWorkflow(path: string, label: string) {
    if (!path.startsWith("/") || path.startsWith("//")) return;
    setWorkflow({ path, label });
  }

  function embeddedWorkflowPath(path: string) {
    const [withoutHash, hash = ""] = path.split("#", 2);
    const separator = withoutHash.includes("?") ? "&" : "?";
    return `${withoutHash}${separator}embed=1${hash ? `#${hash}` : ""}`;
  }

  function keepWorkflowEmbedded() {
    const frame = workflowFrameRef.current;
    if (!frame?.contentWindow) return;
    try {
      const current = new URL(frame.contentWindow.location.href);
      if (current.origin === window.location.origin && current.searchParams.get("embed") !== "1") {
        current.searchParams.set("embed", "1");
        frame.contentWindow.location.replace(current.toString());
      }
    } catch {
      // The workflow is same-origin in normal operation. Ignore transient navigation states.
    }
  }

  function updateConversation(id: string, updater: (conversation: Conversation) => Conversation) {
    setConversations((items) => items.map((item) => item.id === id ? updater(item) : item));
  }

  async function newConversation(): Promise<Conversation | null> {
    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase
      .from("copilot_conversations")
      .insert({ organization_id: organizationId, user_id: userId, title: "New conversation" })
      .select("id, title, created_at, updated_at")
      .single();
    if (error || !data) {
      console.error("Unable to create Copilot conversation.", error);
      return null;
    }
    const conversation = fromStoredConversation(data as StoredConversation);
    setConversations((items) => [conversation, ...items]);
    setActiveId(conversation.id);
    setHistoryOpen(false);
    setTimeout(() => inputRef.current?.focus(), 50);
    return conversation;
  }

  async function removeConversation(id: string) {
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.from("copilot_conversations").delete().eq("id", id);
    if (error) {
      console.error("Unable to delete Copilot conversation.", error);
      return;
    }
    setConversations((items) => {
      const remaining = items.filter((item) => item.id !== id);
      if (activeId === id) setActiveId(remaining[0]?.id ?? null);
      return remaining;
    });
  }

  async function persistMessage(conversationId: string, message: ChatMessage) {
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.from("copilot_messages").insert({
      conversation_id: conversationId,
      organization_id: organizationId,
      user_id: userId,
      role: message.role,
      content: message.text,
      response: message.reply ?? null,
    });
    if (error) throw error;
  }

  async function ask(rawPrompt: string) {
    const prompt = rawPrompt.trim();
    if (!prompt || loading || !loaded) return;
    let conversationId = active?.id;
    if (!conversationId) {
      const conversation = await newConversation();
      if (!conversation) return;
      conversationId = conversation.id;
    }

    const id = conversationId;
    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: "user", text: prompt, createdAt: new Date().toISOString() };
    setInput("");
    updateConversation(id, (conversation) => ({ ...conversation, title: conversation.messages.length === 0 ? prompt.slice(0, 52) : conversation.title, updatedAt: userMessage.createdAt, messages: [...conversation.messages, userMessage] }));
    setLoading(true);

    try {
      await persistMessage(id, userMessage);
      if (active?.messages.length === 0) {
        const supabase = createSupabaseBrowserClient();
        await supabase.from("copilot_conversations").update({ title: prompt.slice(0, 52), updated_at: userMessage.createdAt }).eq("id", id);
      }
      const response = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: prompt, pathname }) });
      const data = await response.json() as AssistantReply & { error?: string };
      if (!response.ok) throw new Error(data.error || "The assistant could not respond.");
      const assistantMessage: ChatMessage = { id: crypto.randomUUID(), role: "assistant", text: data.message, reply: data, createdAt: new Date().toISOString() };
      updateConversation(id, (conversation) => ({ ...conversation, updatedAt: assistantMessage.createdAt, messages: [...conversation.messages, assistantMessage] }));
      await persistMessage(id, assistantMessage);
      await createSupabaseBrowserClient().from("copilot_conversations").update({ updated_at: assistantMessage.createdAt }).eq("id", id);
    } catch (error) {
      const text = error instanceof Error ? error.message : "The assistant is temporarily unavailable.";
      const errorReply: AssistantReply = { message: text, ui: { type: "alert", title: "Couldn’t complete that", detail: "Try again or use the workspace navigation.", tone: "warning" } };
      const assistantMessage: ChatMessage = { id: crypto.randomUUID(), role: "assistant", text, reply: errorReply, createdAt: new Date().toISOString() };
      updateConversation(id, (conversation) => ({ ...conversation, updatedAt: assistantMessage.createdAt, messages: [...conversation.messages, assistantMessage] }));
      try {
        await persistMessage(id, assistantMessage);
        await createSupabaseBrowserClient().from("copilot_conversations").update({ updated_at: assistantMessage.createdAt }).eq("id", id);
      } catch (persistError) {
        console.error("Unable to save Copilot reply.", persistError);
      }
    } finally {
      setLoading(false);
    }
  }

  function submit(event: FormEvent) { event.preventDefault(); void ask(input); }

  return (
    <div className="relative -my-4 flex min-h-[calc(100vh-7.5rem)] overflow-hidden rounded-2xl border border-border bg-surface shadow-sm lg:-my-5">
      <aside className={cn("absolute inset-y-0 left-0 z-20 flex w-72 flex-col border-r border-border bg-background p-3 transition-transform lg:static lg:w-64 lg:translate-x-0", workflow && "xl:hidden", historyOpen ? "translate-x-0" : "-translate-x-full")}>
        <div className="flex items-center justify-between px-1 py-2"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Copilot</p><h2 className="mt-1 font-semibold">Conversation history</h2></div><button onClick={() => setHistoryOpen(false)} className="rounded-lg p-2 hover:bg-surface-strong lg:hidden" aria-label="Close history"><ChevronLeft className="h-4 w-4" /></button></div>
        <button onClick={() => void newConversation()} className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-foreground px-3 py-2.5 text-sm font-semibold text-background"><Plus className="h-4 w-4" />New conversation</button>
        <div className="mt-4 flex-1 space-y-1 overflow-y-auto">
          {conversations.map((conversation) => <div key={conversation.id} className={cn("group flex items-center rounded-xl", active?.id === conversation.id ? "bg-surface-strong" : "hover:bg-surface-strong/70")}><button onClick={() => { setActiveId(conversation.id); setHistoryOpen(false); }} className="min-w-0 flex-1 px-3 py-3 text-left"><p className="truncate text-sm font-medium">{conversation.title}</p><p className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground"><Clock3 className="h-3 w-3" />{new Date(conversation.updatedAt).toLocaleDateString()}</p></button><button onClick={() => void removeConversation(conversation.id)} className="mr-2 rounded-md p-1.5 text-muted-foreground opacity-0 hover:bg-background hover:text-danger group-hover:opacity-100" aria-label={`Delete ${conversation.title}`}><Trash2 className="h-3.5 w-3.5" /></button></div>)}
        </div>
        <p className="border-t border-border px-2 pt-3 text-[10px] leading-4 text-muted-foreground">History is private to your signed-in account and secured in this workspace.</p>
      </aside>

      {historyOpen && <button className="absolute inset-0 z-10 bg-slate-950/20 lg:hidden" onClick={() => setHistoryOpen(false)} aria-label="Close history overlay" />}

      <section className="flex min-w-0 flex-1 flex-col bg-background">
        <header className="flex items-center justify-between border-b border-border bg-surface px-4 py-3"><div className="flex min-w-0 items-center gap-3"><button onClick={() => setHistoryOpen(true)} className="rounded-lg border border-border p-2 lg:hidden" aria-label="Open history"><PanelLeft className="h-4 w-4" /></button><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground"><Bot className="h-4 w-4" /></span><div className="min-w-0"><h1 className="truncate text-sm font-semibold">{active?.title ?? "Compliance Copilot"}</h1><p className="text-[11px] text-muted-foreground">Live workspace context · human-controlled actions</p></div></div><span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Ready</span></header>

        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          {!active?.messages.length ? <div className="mx-auto flex h-full max-w-2xl flex-col justify-center py-10"><span className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-accent"><Sparkles className="h-5 w-5" /></span><p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">AI command center</p><h2 className="mt-2 text-3xl font-semibold tracking-tight">What should we get done?</h2><p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">Ask naturally. I can inspect your live workspace, surface risk, find records, and build the right interface for the task.</p><div className="mt-8 grid gap-2 sm:grid-cols-2">{starterPrompts.map((prompt) => <button key={prompt} onClick={() => void ask(prompt)} className="rounded-xl border border-border bg-surface p-4 text-left text-sm font-medium transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-sm">{prompt}</button>)}</div></div> : <div className="mx-auto max-w-3xl space-y-6">{active.messages.map((message) => <div key={message.id} className={cn("flex gap-3", message.role === "user" && "justify-end")}>{message.role === "assistant" && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent"><Bot className="h-4 w-4" /></span>}<div className={cn("max-w-[85%]", message.role === "user" ? "rounded-2xl rounded-br-md bg-foreground px-4 py-3 text-sm leading-6 text-background" : "space-y-3 pt-1 text-sm leading-6")}><p>{message.text}</p>{message.role === "assistant" && message.reply?.ui && <div className="xl:hidden"><AssistantDynamicUi ui={message.reply.ui} onOpen={openWorkflow} /></div>}{message.role === "assistant" && message.reply?.actions && <AssistantActions actions={message.reply.actions} onOpen={openWorkflow} />}{message.role === "assistant" && message.reply?.suggestedPrompts && <div className="flex flex-wrap gap-2">{message.reply.suggestedPrompts.map((prompt) => <button key={prompt} onClick={() => void ask(prompt)} className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs text-muted-foreground hover:border-accent/40 hover:text-accent">{prompt}</button>)}</div>}</div></div>)}{loading && <div className="flex items-center gap-3 text-sm text-muted-foreground"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/10 text-accent"><LoaderCircle className="h-4 w-4 animate-spin" /></span>Thinking with your workspace…</div>}<div ref={endRef} /></div>}
        </div>

        <form onSubmit={submit} className="border-t border-border bg-surface p-3 sm:p-4"><div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-border bg-background p-2 shadow-sm focus-within:border-accent/50 focus-within:ring-4 focus-within:ring-accent/10"><textarea ref={inputRef} rows={1} value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void ask(input); } }} placeholder="Ask anything about your compliance workspace…" className="max-h-36 min-h-10 flex-1 resize-none bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground" /><button type="submit" disabled={!input.trim() || loading} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground disabled:cursor-not-allowed disabled:opacity-40" aria-label="Send"><Send className="h-4 w-4" /></button></div><p className="mt-2 text-center text-[10px] text-muted-foreground">AI assists with risk detection and preparation. Your reviewers make final decisions.</p></form>
      </section>

      <aside className={cn("shrink-0 flex-col border-l border-border bg-surface", workflow ? "fixed inset-3 z-40 flex rounded-2xl border shadow-2xl xl:static xl:inset-auto xl:z-auto xl:w-[min(58%,780px)] xl:rounded-none xl:border-y-0 xl:border-r-0 xl:shadow-none" : "hidden w-[340px] xl:flex")}>
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">{workflow ? "Live workflow" : "Dynamic workspace"}</p><p className="mt-1 truncate text-xs text-muted-foreground">{workflow?.label ?? "Updates to match the conversation"}</p></div>
          {workflow && <div className="flex items-center gap-1"><a href={workflow.path} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-muted-foreground hover:bg-surface-strong hover:text-foreground" aria-label="Open workflow in a new tab"><ExternalLink className="h-4 w-4" /></a><button type="button" onClick={() => setWorkflow(null)} className="rounded-lg p-2 text-muted-foreground hover:bg-surface-strong hover:text-foreground" aria-label="Close workflow"><X className="h-4 w-4" /></button></div>}
        </div>
        <div className={cn("min-w-0 flex-1 bg-background/60", workflow ? "min-h-0" : "overflow-y-auto p-4")}>
          {workflow ? <iframe ref={workflowFrameRef} key={workflow.path} src={embeddedWorkflowPath(workflow.path)} onLoad={keepWorkflowEmbedded} title={workflow.label} className="h-full min-h-[70vh] w-full bg-background" /> : latestReply?.ui ? <AssistantDynamicUi ui={latestReply.ui} onOpen={openWorkflow} /> : <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-border p-7 text-center"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-strong text-muted-foreground"><MessageSquareText className="h-5 w-5" /></span><h3 className="mt-4 text-sm font-semibold">Your working view appears here</h3><p className="mt-2 text-xs leading-5 text-muted-foreground">Ask for an overview, records, triage help, or a workflow. Copilot will assemble the right interface.</p></div>}
          {!workflow && latestReply?.ui && latestReply.actions && <div className="mt-3"><AssistantActions actions={latestReply.actions} onOpen={openWorkflow} /></div>}
        </div>
      </aside>
    </div>
  );
}
