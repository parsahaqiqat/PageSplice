import { invoke } from "@tauri-apps/api/core";
export type Provider = "openai" | "anthropic" | "gemini" | "compatible";
export const providers: { value: Provider; label: string }[] = [
  { value: "openai", label: "OpenAI" },
  { value: "anthropic", label: "Anthropic" },
  { value: "gemini", label: "Google Gemini" },
  { value: "compatible", label: "Custom provider" },
];
export type Model = { id: string; name: string };
export type KeyStatus = {
  configured: boolean;
  remembered: boolean;
  key_optional?: boolean;
};
export type Connection = {
  base_url: string;
  default_base_url: string;
  key_optional: boolean;
  account_url: string | null;
};
export const connectionFor = (provider: Provider) =>
  invoke<Connection>("ai_connection", { provider });
export type InsertPosition =
  | { kind: "start" | "end" }
  | { kind: "before" | "after"; page_id: string };
export type PageProposal = {
  pages: string[];
  position: InsertPosition;
};
export type ChatMessage = {
  role: "user" | "assistant";
  text: string;
  complete: boolean;
  context?: string;
  pageIds?: string[];
  model?: string;
  proposal?: PageProposal & { id: string };
};
export type ChatSession = {
  id: string;
  title: string;
  renamed?: boolean;
  messages: ChatMessage[];
  draft: string;
  scope?: "all" | "selected";
  revision?: string;
  context?: string;
  provider?: Provider;
  model?: string;
};
export type DocumentChats = {
  activeId: string;
  nextNumber: number;
  sessions: ChatSession[];
  inserted: Map<string, number>;
};
export const chats = new Map<string, DocumentChats>();
export function newSession(number: number): ChatSession {
  return {
    id: crypto.randomUUID(),
    title: `Chat ${number}`,
    messages: [],
    draft: "",
  };
}
export function chatBook(documentId: string): DocumentChats {
  const existing = chats.get(documentId);
  if (existing) return existing;
  const session = newSession(1);
  const book = {
    activeId: session.id,
    nextNumber: 2,
    sessions: [session],
    inserted: new Map<string, number>(),
  };
  chats.set(documentId, book);
  return book;
}
export function chatSize(book: DocumentChats): number {
  return book.sessions.reduce(
    (sum, session) =>
      sum +
      session.messages.reduce(
        (n, m) =>
          n +
          m.text.length +
          (m.proposal?.pages.reduce((size, page) => size + page.length, 0) ??
            0),
        0,
      ),
    0,
  );
}
export function pruneChats(ids: string[]) {
  for (const id of chats.keys()) if (!ids.includes(id)) chats.delete(id);
}
export function preferences(): {
  provider: Provider;
  models: Partial<Record<Provider, string>>;
  savedModels: Partial<Record<Provider, string[]>>;
} {
  try {
    const value = JSON.parse(localStorage.getItem("pagesplice.ai") ?? "{}");
    return {
      provider: providers.some((p) => p.value === value.provider)
        ? value.provider
        : "openai",
      models: Object.fromEntries(
        providers.flatMap(({ value: id }) =>
          typeof value.models?.[id] === "string" &&
          value.models[id].length <= 150
            ? [[id, value.models[id]]]
            : [],
        ),
      ),
      savedModels: Object.fromEntries(
        providers.map(({ value: id }) => {
          const stored: unknown = value.savedModels?.[id];
          const previous: unknown = value.models?.[id];
          return [
            id,
            [
              ...new Set(
                [previous, ...(Array.isArray(stored) ? stored : [])].filter(
                  validModelId,
                ),
              ),
            ],
          ];
        }),
      ),
    };
  } catch {
    return { provider: "openai", models: {}, savedModels: {} };
  }
}
export function validModelId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-zA-Z0-9_.:/@-]{1,150}$/.test(value) &&
    !value.includes("..")
  );
}
export function saveModel(provider: Provider, model?: string) {
  const settings = preferences();
  const id = model?.trim();
  if (id !== undefined && !validModelId(id)) return;
  // Only provider/model identifiers are persisted. Never keys, messages, or files.
  localStorage.setItem(
    "pagesplice.ai",
    JSON.stringify({
      ...settings,
      provider,
      ...(id && {
        models: { ...settings.models, [provider]: id },
        savedModels: {
          ...settings.savedModels,
          [provider]: [
            id,
            ...(settings.savedModels[provider] ?? []).filter(
              (saved) => saved !== id,
            ),
          ],
        },
      }),
    }),
  );
}
export const keyStatus = (provider: Provider) =>
  invoke<KeyStatus>("ai_key_status", { provider });
export const modelsFor = (provider: Provider, baseUrl?: string) =>
  invoke<Model[]>("ai_models", { provider, baseUrl });
export function errorText(error: unknown): string {
  return typeof error === "string"
    ? error
    : "Could not contact the AI provider. Try again.";
}
