import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { type DocumentView } from "./api";
import { Icon, Tool } from "./components";
import { SelectField } from "./SelectField";
import {
  chats,
  chatBook,
  newSession,
  chatSize,
  connectionFor,
  type Connection,
  type DocumentChats,
  type InsertPosition,
  type PageProposal,
  errorText,
  keyStatus,
  modelsFor,
  preferences,
  providers,
  saveModel,
  validModelId,
  type ChatMessage,
  type ChatSession,
  type Model,
  type Provider,
} from "./aiClient";

type PanelProps = {
  document: DocumentView;
  selection: string[];
  onClose: () => void;
  onSettings: () => void;
  onPage: (id: string) => void;
  canInsert: boolean;
  onInsert: (
    pages: string[],
    position: InsertPosition,
  ) => Promise<number | undefined>;
};
export default function AiPanel(props: PanelProps) {
  const [book, setBook] = useState<DocumentChats>(() =>
    chatBook(props.document.id),
  );
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState("");
  const [deleted, setDeleted] = useState<ChatSession | null>(null);
  const session = book.sessions.find((s) => s.id === book.activeId)!;
  useEffect(() => {
    chats.set(props.document.id, book);
  }, [props.document.id, book]);
  const saveSession = useCallback(
    (session: ChatSession) =>
      setBook((book) => ({
        ...book,
        sessions: book.sessions.map((s) =>
          s.id === session.id
            ? { ...s, ...session, title: s.renamed ? s.title : session.title }
            : s,
        ),
      })),
    [],
  );
  const addChat = () => {
    if (book.sessions.length >= 20) return;
    const session = newSession(book.nextNumber);
    setBook({
      ...book,
      activeId: session.id,
      nextNumber: book.nextNumber + 1,
      sessions: [...book.sessions, session],
    });
    setRenaming(false);
  };
  const removeChat = () => {
    setDeleted(session);
    let sessions = book.sessions.filter((s) => s.id !== session.id);
    let nextNumber = book.nextNumber;
    if (!sessions.length) {
      sessions = [newSession(nextNumber++)];
    }
    setBook({ ...book, activeId: sessions[0].id, sessions, nextNumber });
    setRenaming(false);
  };
  const switcher = (
    <div className="ai-chat-switcher">
      {renaming ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim())
              setBook({
                ...book,
                sessions: book.sessions.map((s) =>
                  s.id === session.id
                    ? { ...s, title: name.trim(), renamed: true }
                    : s,
                ),
              });
            setRenaming(false);
          }}
        >
          <input
            aria-label="Chat name"
            value={name}
            maxLength={60}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                setRenaming(false);
              }
            }}
          />
          <button className="button outlined small" type="submit">
            Done
          </button>
        </form>
      ) : (
        <>
          <SelectField
            label="PDF chat"
            compact
            value={session.id}
            options={book.sessions.map((s) => ({
              value: s.id,
              label: s.title,
            }))}
            onChange={(id) => setBook({ ...book, activeId: id })}
          />
          <Tool
            label="Rename chat"
            icon="edit"
            onClick={() => {
              setName(session.title);
              setRenaming(true);
            }}
          />
          <Tool label="Delete chat" icon="delete" onClick={removeChat} />
        </>
      )}
      {deleted && (
        <div role="status" className="ai-chat-undo">
          Chat deleted.
          <button
            disabled={book.sessions.length >= 20}
            onClick={() => {
              if (book.sessions.length < 20) {
                setBook({
                  ...book,
                  activeId: deleted.id,
                  sessions: [...book.sessions, deleted],
                });
                setDeleted(null);
              }
            }}
          >
            Undo
          </button>
        </div>
      )}
    </div>
  );
  return (
    <ChatSessionPanel
      key={session.id}
      {...props}
      session={session}
      onSave={saveSession}
      inserted={book.inserted}
      onInsert={async (id, pages, position) => {
        if (book.inserted.has(id)) return;
        const count = await props.onInsert(pages, position);
        if (count) {
          book.inserted.set(id, count);
          setBook((current) => ({ ...current }));
        }
      }}
      onNew={addChat}
      canAdd={book.sessions.length < 20}
      canContinue={
        chatSize(book) < 4 * 1024 * 1024 - 128 * 1024 &&
        session.messages.length < 100
      }
      switcher={switcher}
    />
  );
}

function ChatSessionPanel({
  document,
  selection,
  onClose,
  onSettings,
  onPage,
  canInsert,
  onInsert,
  inserted,
  session,
  onSave,
  onNew,
  canAdd,
  canContinue,
  switcher,
}: Omit<PanelProps, "onInsert"> & {
  session: ChatSession;
  onSave: (session: ChatSession) => void;
  onNew: () => void;
  canAdd: boolean;
  canContinue: boolean;
  switcher: React.ReactNode;
  inserted: Map<string, number>;
  onInsert: (
    id: string,
    pages: string[],
    position: InsertPosition,
  ) => Promise<void>;
}) {
  const initial = useRef<ChatSession>(session);
  const [messages, setMessages] = useState(initial.current.messages);
  const [draft, setDraft] = useState(initial.current.draft);
  const [provider, setProvider] = useState<Provider>(
    initial.current.provider ?? preferences().provider,
  );
  const [model, setModel] = useState(
    initial.current.model ?? preferences().models[provider] ?? "",
  );
  const [models, setModels] = useState<Model[]>([]);
  const [savedModels, setSavedModels] = useState(
    () => preferences().savedModels[provider] ?? [],
  );
  const [editingModel, setEditingModel] = useState(false);
  const [scope, setScope] = useState<"all" | "selected">(
    initial.current.scope ?? "all",
  );
  const [connection, setConnection] = useState<Connection | null>(null);
  const [toolStatus, setToolStatus] = useState("");
  const [configured, setConfigured] = useState(false);
  const [checking, setChecking] = useState(true);
  const [loadingModels, setLoadingModels] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [copied, setCopied] = useState(-1);
  const active = useRef("");
  const modelLookup = useRef(0);
  const live = useRef(true);
  const output = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const revision = useMemo(
    () => JSON.stringify(document.pages),
    [document.pages],
  );
  const context = useRef(initial.current.context);
  const [sentRevision, setSentRevision] = useState(initial.current.revision);
  const stale = !!sentRevision && sentRevision !== revision;
  const modelOptions = new Map(savedModels.map((id) => [id, id]));
  for (const item of models) modelOptions.set(item.id, item.name);
  if (model && !modelOptions.has(model)) modelOptions.set(model, model);
  const showModelPicker =
    !editingModel && (models.length > 0 || savedModels.length > 0);

  function chooseModel(id: string) {
    saveModel(provider, id);
    setSavedModels(preferences().savedModels[provider] ?? []);
    setModel(id.trim());
    setEditingModel(false);
  }
  useEffect(() => {
    const saved = {
      ...session,
      title:
        !session.renamed && messages.some((m) => m.role === "user")
          ? messages.find((m) => m.role === "user")!.text.slice(0, 48)
          : session.title,
      messages,
      draft,
      scope,
      revision: sentRevision,
      context: context.current,
      provider,
      model,
    };
    onSave(saved);
  }, [
    document.id,
    messages,
    draft,
    sentRevision,
    provider,
    model,
    scope,
    onSave,
  ]);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      if (active.current)
        void invoke("ai_cancel", { requestId: active.current });
      active.current = "";
    };
  }, []);
  useEffect(() => {
    const update = () => setRefresh((v) => v + 1);
    window.addEventListener("ai-key-changed", update);
    return () => window.removeEventListener("ai-key-changed", update);
  }, []);
  useEffect(() => {
    let current = true;
    modelLookup.current++;
    setLoadingModels(false);
    setChecking(true);
    setConfigured(false);
    setConnection(null);
    setModels([]);
    setError("");
    Promise.all([keyStatus(provider), connectionFor(provider)])
      .then(([value, connection]) => {
        if (current) {
          setConfigured(value.configured || !!value.key_optional);
          setConnection(connection);
        }
      })
      .catch((e: unknown) => {
        if (current) setError(errorText(e));
      })
      .finally(() => {
        if (current) setChecking(false);
      });
    return () => {
      current = false;
    };
  }, [provider, refresh]);
  useEffect(() => {
    if (pinned.current)
      output.current?.scrollTo({
        top: messages.length ? output.current.scrollHeight : 0,
        behavior: "instant",
      });
  }, [messages, pending]);
  async function loadModels() {
    const lookup = ++modelLookup.current;
    setLoadingModels(true);
    setError("");
    try {
      const available = await modelsFor(provider, connection?.base_url);
      if (!live.current || lookup !== modelLookup.current) return;
      setModels(available);
      if (available.length) setEditingModel(false);
      if (!available.length)
        setError(
          provider === "compatible"
            ? "No models listed. Enter a model ID with tool support."
            : "No chat models found. Enter a model ID with PDF/vision support.",
        );
    } catch (e) {
      if (live.current && lookup === modelLookup.current)
        setError(errorText(e));
    } finally {
      if (live.current && lookup === modelLookup.current)
        setLoadingModels(false);
    }
  }
  function stop() {
    const id = active.current;
    if (id) void invoke("ai_cancel", { requestId: id });
  }
  async function send(question = draft) {
    if (!canContinue) {
      setError(
        "Chat limit reached. Start a new chat, or delete a chat to free space.",
      );
      return;
    }
    if (
      active.current ||
      !question.trim() ||
      !configured ||
      !validModelId(model.trim())
    )
      return;
    const pageIds =
      scope === "selected"
        ? document.pages
            .filter((p) => selection.includes(p.id))
            .map((p) => p.id)
        : document.pages.map((p) => p.id);
    if (!document.can_extract) {
      setError("This PDF does not permit sharing its contents with AI.");
      return;
    }
    if (!pageIds.length || pageIds.length > 100) {
      setError("Select 1–100 pages to ask about.");
      return;
    }
    // Editing the PDF, switching model/provider, or changing scope starts fresh context.
    const contextKey = `${revision}|${scope}|${pageIds.join(",")}|${provider}|${model}|${connection?.base_url}`;
    const same = context.current === contextKey;
    const history = same
      ? messages
          .filter(
            (m, i, all) =>
              m.complete &&
              m.context === contextKey &&
              (m.role === "user"
                ? all[i + 1]?.role === "assistant" && all[i + 1]?.complete
                : all[i - 1]?.role === "user" && all[i - 1]?.complete),
          )
          .slice(-12)
      : [];
    while (history[0]?.role === "assistant") history.shift();
    const next: ChatMessage[] = [
      ...messages,
      {
        role: "user",
        text: question.trim(),
        complete: true,
        context: contextKey,
      },
      {
        role: "assistant",
        text: "",
        complete: false,
        pageIds,
        model,
        context: contextKey,
      },
    ];
    setMessages(next);
    setCopied(-1);
    setDraft("");
    setError("");
    setPending(true);
    setToolStatus("Reading your PDF…");
    pinned.current = true;
    const requestId = crypto.randomUUID();
    active.current = requestId;
    let text = "";
    let frame = 0;
    let unlisten: (() => void) | undefined;
    let unlistenTool: (() => void) | undefined;
    try {
      unlisten = await listen<{ request_id: string; delta: string }>(
        "ai-delta",
        ({ payload }) => {
          if (
            !live.current ||
            payload.request_id !== requestId ||
            active.current !== requestId
          )
            return;
          text += payload.delta;
          if (!frame)
            frame = requestAnimationFrame(() => {
              frame = 0;
              if (live.current)
                setMessages((previous) => [
                  ...previous.slice(0, -1),
                  { ...previous[previous.length - 1], text },
                ]);
            });
        },
      );
      unlistenTool = await listen<{ request_id: string; status: string }>(
        "ai-tool",
        ({ payload }) => {
          if (live.current && payload.request_id === requestId)
            setToolStatus(payload.status + "…");
        },
      );
      if (!live.current || active.current !== requestId) return;
      // The request is the sole action that shares this document. Native code builds the PDF.
      const answer = await invoke<{
        text: string;
        page_ids: string[];
        proposal?: PageProposal | null;
      }>("ai_chat", {
        request: {
          request_id: requestId,
          document_id: document.id,
          provider,
          base_url: connection?.base_url,
          model: model.trim(),
          page_ids: scope === "selected" ? pageIds : null,
          messages: [
            ...history.map(({ role, text }) => ({
              role,
              text: text.slice(0, 16000),
            })),
            { role: "user", text: question.trim() },
          ],
        },
      });
      if (live.current) {
        setMessages(
          (previous) =>
            [
              ...previous.slice(0, -1),
              {
                role: "assistant",
                text: answer.text,
                complete: true,
                pageIds: answer.page_ids,
                model,
                context: contextKey,
                proposal: answer.proposal
                  ? { ...answer.proposal, id: requestId }
                  : undefined,
              },
            ] as ChatMessage[],
        );
        context.current = contextKey;
        setSentRevision(revision);
        chooseModel(model);
      }
    } catch (e) {
      if (live.current) {
        setError(errorText(e));
        setDraft(question);
        setMessages((previous) =>
          text
            ? [
                ...previous.slice(0, -1),
                { ...previous[previous.length - 1], text },
              ]
            : previous.slice(0, -1),
        );
      }
    } finally {
      cancelAnimationFrame(frame);
      unlisten?.();
      unlistenTool?.();
      active.current = "";
      if (live.current) setPending(false);
    }
  }
  const providerName = providers.find((p) => p.value === provider)!.label;
  return (
    <aside className="ai-panel" aria-label="Ask PDF">
      <header>
        <h2>
          <Icon name="chat" size={18} />
          Ask PDF
        </h2>
        <div>
          <Tool
            label="New chat"
            icon="add"
            disabled={!canAdd}
            onClick={onNew}
          />
          <Tool label="AI settings" icon="settings" onClick={onSettings} />
          <Tool label="Close chat" icon="close" onClick={onClose} />
        </div>
      </header>
      {switcher}
      <div className="ai-config">
        <SelectField
          label="AI provider"
          compact
          options={providers}
          value={provider}
          disabled={pending || loadingModels}
          onChange={(value) => {
            const next = value as Provider;
            setProvider(next);
            saveModel(next);
            const settings = preferences();
            setModel(settings.models[next] ?? "");
            setSavedModels(settings.savedModels[next] ?? []);
            setModels([]);
            setEditingModel(false);
          }}
        />
        <button
          className="button outlined small"
          disabled={
            !configured || checking || !connection || pending || loadingModels
          }
          onClick={() => void loadModels()}
        >
          {loadingModels ? "Loading…" : "Load models"}
        </button>
        {showModelPicker ? (
          <SelectField
            label="AI model"
            compact
            value={model}
            disabled={pending}
            options={[
              ...(!model
                ? [
                    {
                      value: "",
                      label:
                        provider === "compatible"
                          ? "Choose a tool-capable model"
                          : "Choose a PDF-capable model",
                      disabled: true,
                    },
                  ]
                : []),
              ...Array.from(modelOptions, ([value, label]) => ({
                value,
                label,
              })),
              { value: "?manual", label: "Enter model ID…" },
            ]}
            onChange={(value) => {
              if (value === "?manual") {
                setEditingModel(true);
                setModel("");
              } else chooseModel(value);
            }}
          />
        ) : (
          <form
            className="ai-model-entry"
            onSubmit={(event) => {
              event.preventDefault();
              if (validModelId(model.trim())) chooseModel(model);
            }}
          >
            <input
              aria-label="AI model ID"
              autoFocus={editingModel}
              placeholder={
                provider === "compatible"
                  ? "Model ID (tool calling)"
                  : "Model ID (PDF tools / vision)"
              }
              value={model}
              disabled={pending}
              maxLength={150}
              spellCheck={false}
              onChange={(event) => setModel(event.target.value)}
            />
            <button
              className="button outlined small"
              type="submit"
              disabled={pending || !validModelId(model.trim())}
            >
              Save model
            </button>
          </form>
        )}
      </div>
      <div
        className="ai-messages"
        ref={output}
        role="log"
        aria-label="PDF conversation"
        aria-live="off"
        onScroll={() => {
          const e = output.current!;
          pinned.current = e.scrollHeight - e.scrollTop - e.clientHeight < 70;
        }}
      >
        {messages.map((message, index) => (
          <article key={index} className={`ai-message ${message.role}`}>
            <div className="ai-message-label">
              <strong>{message.role === "user" ? "You" : "Assistant"}</strong>
              {message.role === "assistant" && <small>{message.model}</small>}
            </div>
            {message.role === "user" ? (
              <p>{message.text}</p>
            ) : (
              <div className="ai-markdown">
                <Markdown
                  remarkPlugins={[remarkGfm]}
                  skipHtml
                  components={{
                    img: () => null,
                    a: ({ children }) => <span>{children}</span>,
                  }}
                >
                  {message.text ||
                    (pending && index === messages.length - 1
                      ? toolStatus
                      : "")}
                </Markdown>
              </div>
            )}
            {message.role === "assistant" && message.text && (
              <div className="ai-answer-actions">
                {[
                  ...new Set(
                    Array.from(message.text.matchAll(/\[p\. (\d+)\]/g), (m) =>
                      Number(m[1]),
                    ),
                  ),
                ]
                  .filter((p) => p > 0 && p <= (message.pageIds?.length ?? 0))
                  .map((p) => (
                    <button
                      key={p}
                      disabled={
                        !document.pages.some(
                          (page) => page.id === message.pageIds![p - 1],
                        )
                      }
                      onClick={() => onPage(message.pageIds![p - 1])}
                    >
                      Page {p}
                    </button>
                  ))}
                <button
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(message.text)
                      .then(() => setCopied(index))
                      .catch(() => setError("Could not copy the answer."));
                  }}
                >
                  {copied === index ? "Copied" : "Copy"}
                </button>
                {!message.complete && !pending && <small>Incomplete</small>}
              </div>
            )}
            {message.proposal && (
              <ProposalCard
                document={document}
                proposal={message.proposal}
                canInsert={canInsert && !pending}
                inserted={inserted.get(message.proposal.id)}
                onInsert={(position) =>
                  onInsert(
                    message.proposal!.id,
                    message.proposal!.pages,
                    position,
                  )
                }
              />
            )}
          </article>
        ))}
      </div>
      <div className="ai-composer">
        <div className="ai-attachment">
          <Icon name="file" size={16} />
          <span title={document.name}>{document.name}</span>
          <small>
            {scope === "selected" ? selection.length : document.pages.length}{" "}
            {(scope === "selected"
              ? selection.length
              : document.pages.length) === 1
              ? "page"
              : "pages"}
          </small>
        </div>
        <SelectField
          label="PDF pages to share"
          compact
          value={scope}
          disabled={pending}
          options={[
            { value: "all", label: "Whole PDF" },
            {
              value: "selected",
              label: `Selected pages (${selection.length})`,
            },
          ]}
          onChange={(value) => setScope(value as "all" | "selected")}
        />
        {connection && (
          <p className="ai-endpoint" title={connection.base_url}>
            {connection.base_url}
          </p>
        )}
        {!checking && !configured && (
          <button className="ai-connect" onClick={onSettings}>
            Add a provider token in Settings
          </button>
        )}
        {stale && (
          <p className="ai-hint">
            PDF changed. Your next question uses the latest version.
          </p>
        )}
        {!canContinue && (
          <p className="ai-hint">
            Chat limit reached. Start a new chat, or delete one to free space.
          </p>
        )}
        {error && (
          <p className="ai-error" role="alert">
            {error}
          </p>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <textarea
            autoFocus
            aria-label="Ask about this PDF"
            placeholder="Ask about this PDF…"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={16000}
            disabled={pending}
            rows={3}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                void send();
              }
            }}
          />
          <div className="ai-send-row">
            <small>
              Send shares this PDF with{" "}
              {connection && connection.base_url !== connection.default_base_url
                ? new URL(connection.base_url).host
                : providerName}
              .
            </small>
            {pending ? (
              <button
                type="button"
                className="button outlined small"
                onClick={stop}
              >
                Stop
              </button>
            ) : (
              <button
                type="submit"
                className="button accent small"
                disabled={
                  !draft.trim() ||
                  !canContinue ||
                  !configured ||
                  !validModelId(model.trim()) ||
                  checking ||
                  !document.can_extract
                }
              >
                Send
              </button>
            )}
          </div>
        </form>
        <span className="sr-only" role="status">
          {pending
            ? "AI is answering"
            : messages.length
              ? "Answer finished"
              : ""}
        </span>
      </div>
    </aside>
  );
}

function ProposalCard({
  document,
  proposal,
  canInsert,
  inserted,
  onInsert,
}: {
  document: DocumentView;
  proposal: PageProposal;
  canInsert: boolean;
  inserted?: number;
  onInsert: (position: InsertPosition) => Promise<void>;
}) {
  const suggested = proposal.position;
  const [position, setPosition] = useState(suggested.kind);
  const anchor =
    "page_id" in suggested
      ? document.pages.findIndex((page) => page.id === suggested.page_id) + 1
      : null;
  const missing = anchor === 0 && position === suggested.kind;

  return (
    <section className="ai-page-proposal" aria-label="Proposed PDF pages">
      <details>
        <summary>Review proposed pages</summary>
        {proposal.pages.map((markdown, index) => (
          <div className="ai-markdown ai-proposal-page" key={index}>
            <Markdown
              remarkPlugins={[remarkGfm]}
              skipHtml
              components={{
                img: ({ alt }) => (alt ? <span>{alt}</span> : null),
                a: ({ children }) => <span>{children}</span>,
              }}
            >
              {markdown}
            </Markdown>
          </div>
        ))}
      </details>
      {inserted ? (
        <small role="status">
          {inserted === 1 ? "1 page added" : `${inserted} pages added`}
        </small>
      ) : (
        <div className="ai-proposal-actions">
          <SelectField
            compact
            label="Insert position"
            value={position}
            onChange={(value) => setPosition(value as InsertPosition["kind"])}
            options={[
              { value: "start", label: "Start of PDF" },
              { value: "end", label: "End of PDF" },
              ...(anchor !== null
                ? [
                    {
                      value: suggested.kind,
                      label:
                        anchor === 0
                          ? "Page removed"
                          : `${suggested.kind === "before" ? "Before" : "After"} page ${anchor}`,
                      disabled: anchor === 0,
                    },
                  ]
                : []),
            ]}
          />
          <button
            className="button accent small"
            disabled={!canInsert || missing}
            onClick={() =>
              void onInsert(
                position === "start" || position === "end"
                  ? { kind: position }
                  : suggested,
              )
            }
          >
            Add pages
          </button>
        </div>
      )}
    </section>
  );
}
