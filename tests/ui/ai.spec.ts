import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const runtimeErrors = new WeakMap<object, string[]>();
test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  runtimeErrors.set(page, errors);
  page.on("pageerror", (error) => errors.push(error.message));
});
test.afterEach(async ({ page }) => {
  expect(
    runtimeErrors.get(page) ?? [],
    "GUI must not throw runtime errors",
  ).toEqual([]);
});

test("PDF chat has explicit sharing, private keys, provider models, context and cancellation", async ({
  page,
}) => {
  const calls: { cmd: string; args: any }[] = [];
  const keys = new Map<string, boolean>();
  const bases: Record<string, string> = {
    openai: "https://api.openai.com/v1",
    anthropic: "https://api.anthropic.com/v1",
    gemini: "https://generativelanguage.googleapis.com/v1beta",
    compatible: "http://localhost:11434/v1",
  };
  const defaults = { ...bases };
  const connection = (provider: string) => ({
    base_url: bases[provider],
    default_base_url: defaults[provider],
    key_optional:
      provider === "compatible" &&
      bases[provider].startsWith("http://localhost"),
    account_url:
      provider === "compatible" ? null : "https://provider.example/keys",
  });
  let pendingReject: ((error: string) => void) | undefined;
  let waitForStop = false;
  const document = {
    id: "10000000-0000-4000-8000-000000000000",
    name: "Research.pdf",
    path: "/test/Research.pdf",
    dirty: false,
    can_undo: false,
    can_redo: false,
    signed: false,
    can_edit: true,
    can_extract: true,
    can_annotate: true,
    can_add_images: true,
    encrypted: false,
    pages: [
      {
        id: "20000000-0000-4000-8000-000000000000",
        source_id: "30000000-0000-4000-8000-000000000000",
        source_index: 0,
        width: 612,
        height: 792,
        highlights: [],
        images: [],
      },
    ],
  };
  const otherDocument = {
    ...document,
    id: "40000000-0000-4000-8000-000000000000",
    name: "Other.pdf",
    path: "/test/Other.pdf",
    pages: [
      { ...document.pages[0], id: "50000000-0000-4000-8000-000000000000" },
    ],
  };
  await page.exposeBinding("testInvoke", async (_, cmd: string, args: any) => {
    // Do not store the mock key in recorded call evidence either.
    calls.push({
      cmd,
      args: cmd === "ai_set_key" ? { ...args, key: "[redacted]" } : args,
    });
    if (cmd === "pending_open_paths")
      return ["/test/Other.pdf", "/test/Research.pdf"];
    if (cmd === "pdf_request") {
      if (args.request.operation === "open")
        return args.request.path === otherDocument.path
          ? otherDocument
          : document;
      if (args.request.operation === "render")
        return {
          data_url:
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
        };
      if (args.request.operation === "get") return document;
      if (args.request.operation === "insert_markdown_pages") {
        expect(args.request).toMatchObject({
          document_id: document.id,
          position: { kind: "after", page_id: document.pages[0].id },
          pages: ["# Summary\n\nResults", "# Appendix\n\nNotes"],
        });
        return {
          ...document,
          dirty: true,
          can_undo: true,
          pages: [
            ...document.pages,
            {
              ...document.pages[0],
              id: "60000000-0000-4000-8000-000000000000",
            },
            {
              ...document.pages[0],
              id: "70000000-0000-4000-8000-000000000000",
            },
          ],
        };
      }
      if (args.request.operation === "undo") return document;
    }
    if (cmd === "ai_connection") return connection(args.provider);
    if (cmd === "ai_set_connection") {
      bases[args.provider] = args.baseUrl.replace(/\/$/, "");
      return connection(args.provider);
    }
    if (cmd === "ai_key_status")
      return {
        configured: keys.has(args.provider + ":" + bases[args.provider]),
        key_optional: connection(args.provider).key_optional,
        remembered:
          keys.get(args.provider + ":" + bases[args.provider]) ?? false,
      };
    if (cmd === "ai_set_key") {
      if (args.key)
        keys.set(args.provider + ":" + bases[args.provider], args.remember);
      else keys.delete(args.provider + ":" + bases[args.provider]);
      return null;
    }
    if (cmd === "ai_models" && args.provider === "compatible") {
      expect(args.baseUrl).toBe(bases.compatible);
      return [{ id: "models/vendor/tool-model:free", name: "Provider model" }];
    }
    if (cmd === "ai_models")
      return [
        { id: "pdf-model", name: "PDF model" },
        { id: "fast-model", name: "Fast model" },
      ];
    if (cmd === "ai_chat") {
      if (args.request.provider === "compatible") {
        expect(args.request.base_url).toBe(bases.compatible);
        expect(
          keys.has("compatible:" + bases.compatible) ||
            connection("compatible").key_optional,
        ).toBe(true);
      }
      if (waitForStop)
        return new Promise((_, reject) => {
          pendingReject = reject;
        });
      if (
        args.request.messages.at(-1).text ===
        "Add a summary and appendix after page 1"
      ) {
        return {
          text: "Review the proposed pages.",
          page_ids: document.pages.map((page) => page.id),
          proposal: {
            pages: ["# Summary\n\nResults", "# Appendix\n\nNotes"],
            position: { kind: "after", page_id: document.pages[0].id },
          },
        };
      }
      await page.evaluate(
        (requestId) =>
          (window as any).emitTestEvent("ai-delta", {
            request_id: requestId,
            delta: "**Finding:** Evidence [p. 1]",
          }),
        args.request.request_id,
      );
      return {
        text: "**Finding:** Evidence [p. 1]",
        page_ids: document.pages.map((p) => p.id),
      };
    }
    if (cmd === "ai_cancel") {
      pendingReject?.("Stopped");
      pendingReject = undefined;
      return null;
    }
    if (cmd === "default_pdf_reader")
      return {
        supported: true,
        is_default: false,
        message: "Open PDFs with PageSplice.",
      };
    return null;
  });
  await page.addInitScript(() => {
    const host = window as any;
    host.isTauri = true;
    let id = 0;
    const callbacks = new Map<number, (event: any) => void>();
    const listeners = new Map<number, { event: string; handler: number }>();
    host.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: (_: string, id: number) => listeners.delete(id),
    };
    host.emitTestEvent = (event: string, payload: any) => {
      for (const [id, l] of listeners)
        if (l.event === event)
          callbacks.get(l.handler)?.({ event, id, payload });
    };
    host.__TAURI_INTERNALS__ = {
      invoke: (cmd: string, args: any) => {
        if (cmd === "plugin:event|listen") {
          const next = ++id;
          listeners.set(next, args);
          return Promise.resolve(next);
        }
        if (cmd === "plugin:event|unlisten") {
          listeners.delete(args.eventId);
          return Promise.resolve();
        }
        return host.testInvoke(cmd, args);
      },
      metadata: {
        currentWindow: { label: "main" },
        currentWebview: { label: "main" },
      },
      transformCallback: (fn: (event: any) => void) => {
        const next = ++id;
        callbacks.set(next, fn);
        return next;
      },
      unregisterCallback: (id: number) => callbacks.delete(id),
    };
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Ask PDF", exact: true }).click();
  const panel = page.getByRole("complementary", {
    name: "Ask PDF",
    exact: true,
  });
  await expect(panel).toBeVisible();
  expect(
    await panel
      .getByRole("log", { name: "PDF conversation", exact: true })
      .evaluate((e) => e.scrollTop),
  ).toBe(0);
  expect(
    calls.filter((c) => c.cmd === "ai_chat" || c.cmd === "ai_models"),
  ).toHaveLength(0);
  await expect(
    panel.getByRole("button", { name: "Send", exact: true }),
  ).toBeDisabled();
  await panel
    .getByRole("button", { name: "Add a provider token in Settings" })
    .click();
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  await settings
    .getByRole("button", {
      name: "Open OpenAI account ↗",
      exact: true,
    })
    .click();
  expect(
    calls.some(
      (c) => c.cmd === "ai_provider_account" && c.args.provider === "openai",
    ),
  ).toBe(true);
  await settings
    .getByLabel("Provider token", { exact: false })
    .fill("test-provider-token");
  await expect(settings.locator("#ai-key")).toHaveAttribute("type", "password");
  await settings
    .getByRole("button", { name: "Save token", exact: true })
    .click();
  await expect(
    settings.getByText("Token saved securely.", { exact: true }),
  ).toBeVisible();
  await expect(settings.locator("#ai-key")).toHaveValue("");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "test-provider-token",
  );
  // Saving disables the focused button; Tab must remain in the dialog.
  await page.keyboard.press("Tab");
  expect(
    await settings.evaluate((dialog) =>
      dialog.contains(document.activeElement),
    ),
  ).toBe(true);
  await settings.getByRole("button", { name: "Close dialog" }).click();
  await panel.getByRole("button", { name: "Load models" }).click();
  await panel.getByRole("combobox", { name: "AI model", exact: true }).click();
  await page.getByRole("option", { name: "PDF model", exact: true }).click();
  await expect(
    panel.getByRole("combobox", { name: "AI model", exact: true }),
  ).toHaveText("PDF model");
  await expect(
    panel.getByText("Send shares this PDF with OpenAI."),
  ).toBeVisible();
  await panel
    .getByRole("textbox", { name: "Ask about this PDF", exact: true })
    .fill("Summarize this PDF");
  await panel.getByRole("button", { name: "Send", exact: true }).click();
  await expect(panel.getByText("Finding:", { exact: true })).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Page 1", exact: true }),
  ).toBeVisible();
  expect(
    calls.filter((c) => c.cmd === "ai_chat")[0].args.request.page_ids,
  ).toBeNull();
  await panel.getByRole("textbox", { name: "Ask about this PDF" }).fill("Why?");
  await panel
    .getByRole("textbox", { name: "Ask about this PDF" })
    .press("Enter");
  await expect(panel.locator("article.assistant")).toHaveCount(2);
  expect(
    calls.filter((c) => c.cmd === "ai_chat")[1].args.request.messages,
  ).toHaveLength(3);
  await panel
    .getByRole("combobox", { name: "PDF pages to share", exact: true })
    .click();
  await page
    .getByRole("option", { name: "Selected pages (1)", exact: true })
    .click();
  await panel
    .getByRole("textbox", { name: "Ask about this PDF" })
    .fill("Only this page");
  await panel.getByRole("button", { name: "Send", exact: true }).click();
  await expect(panel.locator("article.assistant")).toHaveCount(3);
  await expect(
    panel.getByRole("button", { name: "Send", exact: true }),
  ).toBeVisible();
  const selectedRequest = calls.filter((c) => c.cmd === "ai_chat")[2].args
    .request;
  expect(selectedRequest.page_ids).toEqual([document.pages[0].id]);
  expect(selectedRequest.messages).toHaveLength(1);
  await panel.getByRole("button", { name: "Close chat" }).click();
  await page.getByRole("button", { name: "Ask PDF", exact: true }).click();
  await expect(panel.locator("article.assistant")).toHaveCount(3);
  await expect(
    panel.getByRole("combobox", { name: "PDF pages to share", exact: true }),
  ).toHaveText("Selected pages (1)");
  const firstChat = await panel
    .getByRole("combobox", { name: "PDF chat", exact: true })
    .getAttribute("data-value");
  await panel.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(panel.locator("article")).toHaveCount(0);
  await expect(
    panel.getByRole("combobox", { name: "PDF chat", exact: true }),
  ).toHaveText("Chat 2");
  await panel
    .getByRole("textbox", { name: "Ask about this PDF" })
    .fill("A separate conversation");
  await panel.getByRole("button", { name: "Send", exact: true }).click();
  await expect(panel.locator("article.assistant")).toHaveCount(1);
  // Each open PDF has its own chat collection and draft.
  await page.getByRole("button", { name: "Other.pdf", exact: true }).click();
  await expect(
    panel.getByRole("combobox", { name: "PDF chat", exact: true }),
  ).toHaveText("Chat 1");
  await expect(panel.locator("article")).toHaveCount(0);
  await panel
    .getByRole("textbox", { name: "Ask about this PDF", exact: true })
    .fill("Other PDF draft");
  await panel.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(
    panel.getByRole("combobox", { name: "PDF chat", exact: true }),
  ).toHaveText("Chat 2");
  await page.getByRole("button", { name: "Research.pdf", exact: true }).click();
  await expect(
    panel.getByRole("combobox", { name: "PDF chat", exact: true }),
  ).toHaveText("A separate conversation");
  await expect(panel.locator("article.assistant")).toHaveCount(1);
  expect(
    calls.filter((c) => c.cmd === "ai_chat").at(-1)!.args.request.messages,
  ).toHaveLength(1);
  await panel.getByRole("button", { name: "Rename chat", exact: true }).click();
  await panel
    .getByRole("textbox", { name: "Chat name", exact: true })
    .fill("Methods");
  await panel.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    panel.getByRole("combobox", { name: "PDF chat", exact: true }),
  ).toHaveText("Methods");
  await panel.getByRole("combobox", { name: "PDF chat", exact: true }).click();
  await page
    .getByRole("option", { name: "Summarize this PDF", exact: true })
    .click();
  await expect(
    panel.getByRole("combobox", { name: "PDF chat", exact: true }),
  ).toHaveAttribute("data-value", firstChat!);
  await expect(panel.locator("article.assistant")).toHaveCount(3);
  await panel.getByRole("combobox", { name: "PDF chat", exact: true }).click();
  await page.getByRole("option", { name: "Methods", exact: true }).click();
  await panel.getByRole("button", { name: "Delete chat", exact: true }).click();
  await expect(panel.locator("article.assistant")).toHaveCount(3);
  await panel.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    panel.getByRole("combobox", { name: "PDF chat", exact: true }),
  ).toHaveText("Methods");
  await expect(panel.locator("article.assistant")).toHaveCount(1);
  await panel
    .getByRole("combobox", { name: "AI provider", exact: true })
    .click();
  await page.getByRole("option", { name: "Anthropic", exact: true }).click();
  await expect(
    panel.getByRole("button", { name: "Send", exact: true }),
  ).toBeDisabled();
  await panel
    .getByRole("combobox", { name: "AI provider", exact: true })
    .click();
  await page.getByRole("option", { name: "OpenAI", exact: true }).click();
  await expect(
    panel.getByRole("combobox", { name: "AI model", exact: true }),
  ).toHaveText("pdf-model");
  waitForStop = true;
  await panel
    .getByRole("textbox", { name: "Ask about this PDF" })
    .fill("Long answer");
  await panel.getByRole("button", { name: "Send", exact: true }).click();
  await expect(
    panel.getByRole("button", { name: "Stop", exact: true }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(
    panel.getByRole("button", { name: "Send", exact: true }),
  ).toBeVisible();
  expect(calls.some((c) => c.cmd === "ai_cancel")).toBe(true);
  await page.setViewportSize({ width: 880, height: 620 });
  // A user can resize the composer; Send must remain reachable at minimum size.
  await panel
    .getByRole("textbox", { name: "Ask about this PDF" })
    .evaluate((element) => {
      element.style.height = "160px";
    });
  await expect(
    panel.getByRole("textbox", { name: "Ask about this PDF" }),
  ).toBeInViewport({ ratio: 1 });
  await expect(
    panel.getByRole("button", { name: "Send", exact: true }),
  ).toBeInViewport({ ratio: 1 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.screenshot({ path: "artifacts/pdf-chat-light.png" });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("combobox", { name: "Appearance", exact: true }).click();
  await page.getByRole("option", { name: "Dark", exact: true }).click();
  await page.getByRole("button", { name: "Close dialog" }).click();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.screenshot({ path: "artifacts/pdf-chat-dark.png" });
  // A custom endpoint cannot inherit the official provider key.
  await panel.getByRole("button", { name: "AI settings", exact: true }).click();
  await settings
    .getByRole("textbox", { name: "Base URL", exact: true })
    .fill("https://gateway.example/v1");
  await settings
    .getByRole("button", { name: "Save endpoint", exact: true })
    .click();
  await expect(
    settings.getByText("Endpoint saved. Tokens stay separate for each URL.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(settings.locator("#ai-key")).toHaveValue("");
  await expect(settings.getByText("Not set", { exact: true })).toBeVisible();
  await settings.locator("#ai-key").scrollIntoViewIfNeeded();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.screenshot({ path: "artifacts/pdf-chat-settings-dark.png" });
  await settings
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect(
    panel.getByRole("button", { name: "Send", exact: true }),
  ).toBeDisabled();
  await expect(
    panel.getByText("Send shares this PDF with gateway.example."),
  ).toBeVisible();
  await panel
    .getByRole("combobox", { name: "AI provider", exact: true })
    .click();
  await page
    .getByRole("option", { name: "Custom provider", exact: true })
    .click();
  await panel
    .getByRole("textbox", { name: "AI model ID", exact: true })
    .fill("local/vision:latest");
  await panel
    .getByRole("textbox", { name: "Ask about this PDF", exact: true })
    .fill("Use this local model");
  await expect(
    panel.getByRole("button", { name: "Send", exact: true }),
  ).toBeEnabled();
  // A hosted third-party service uses its own URL/key and supports both model entry modes.
  waitForStop = false;
  await panel.getByRole("button", { name: "AI settings", exact: true }).click();
  await expect(
    settings.getByRole("combobox", { name: "AI provider", exact: true }),
  ).toHaveText("Custom provider");
  await expect(
    settings.getByText(
      "Remote or local. Use an OpenAI-compatible API and a model with tools.",
      { exact: true },
    ),
  ).toBeVisible();
  await settings
    .getByRole("textbox", { name: "Base URL", exact: true })
    .fill("https://thirdparty.example/api/v1");
  await settings
    .getByRole("button", { name: "Save endpoint", exact: true })
    .click();
  await expect(
    settings.getByText("Endpoint saved. Tokens stay separate for each URL.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    settings.getByText("Local endpoint. A provider token is optional.", {
      exact: true,
    }),
  ).toHaveCount(0);
  await settings.locator("#ai-key").fill("test-custom-provider-token");
  await settings
    .getByRole("checkbox", {
      name: "Remember token in system keychain",
      exact: true,
    })
    .uncheck();
  await settings
    .getByRole("button", { name: "Save token", exact: true })
    .click();
  await expect(
    settings.getByText("Token set for this session.", { exact: true }),
  ).toBeVisible();
  await settings
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect(
    panel.getByText("Send shares this PDF with thirdparty.example.", {
      exact: true,
    }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Load models", exact: true }).click();
  await panel.getByRole("combobox", { name: "AI model", exact: true }).click();
  await page
    .getByRole("option", { name: "Provider model", exact: true })
    .click();
  await panel
    .getByRole("textbox", { name: "Ask about this PDF", exact: true })
    .fill("Read page one with this provider");
  await panel.getByRole("button", { name: "Send", exact: true }).click();
  await expect(
    panel.getByRole("button", { name: "Send", exact: true }),
  ).toBeVisible();
  let customRequest = calls.filter((c) => c.cmd === "ai_chat").at(-1)!.args
    .request;
  expect(customRequest).toMatchObject({
    provider: "compatible",
    base_url: "https://thirdparty.example/api/v1",
    model: "models/vendor/tool-model:free",
    document_id: document.id,
  });
  expect(customRequest.messages).toHaveLength(1);
  await panel.getByRole("combobox", { name: "AI model", exact: true }).click();
  await page
    .getByRole("option", { name: "Enter model ID…", exact: true })
    .click();
  await panel
    .getByRole("textbox", { name: "AI model ID", exact: true })
    .fill("@vendor/manual-model:free");
  await panel.getByRole("button", { name: "Save model", exact: true }).click();
  await panel
    .getByRole("textbox", { name: "Ask about this PDF", exact: true })
    .fill("Read page one with this other model");
  await panel.getByRole("button", { name: "Send", exact: true }).click();
  await expect(
    panel.getByRole("button", { name: "Send", exact: true }),
  ).toBeVisible();
  customRequest = calls.filter((c) => c.cmd === "ai_chat").at(-1)!.args.request;
  expect(customRequest.model).toBe("@vendor/manual-model:free");
  expect(customRequest.messages).toHaveLength(1);
  await page.screenshot({ path: "artifacts/pdf-chat-custom-provider.png" });
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "test-custom-provider-token",
  );
  expect(
    calls
      .filter((c) => c.cmd === "ai_chat")
      .every((c) => c.args.request.document_id === document.id),
  ).toBe(true);
  await panel
    .getByRole("textbox", { name: "Ask about this PDF", exact: true })
    .fill("Add a summary and appendix after page 1");
  await panel.getByRole("button", { name: "Send", exact: true }).click();
  const proposal = panel.getByRole("region", { name: "Proposed PDF pages" });
  await expect(
    proposal.getByRole("combobox", { name: "Insert position" }),
  ).toHaveText("After page 1");
  const insertCalls = () =>
    calls.filter(
      ({ cmd, args }) =>
        cmd === "pdf_request" &&
        args.request.operation === "insert_markdown_pages",
    );
  expect(insertCalls()).toHaveLength(0);
  await proposal.getByText("Review proposed pages").click();
  await expect(
    proposal.getByRole("heading", { name: "Appendix" }),
  ).toBeVisible();
  await proposal.getByRole("button", { name: "Add pages" }).click();
  await expect(proposal.getByRole("status")).toHaveText("2 pages added");
  expect(insertCalls()).toHaveLength(1);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Undo", exact: true }),
  ).toBeDisabled();
  await panel.getByRole("button", { name: "Close chat" }).click();
  await page.getByRole("button", { name: "Pages only", exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Ask PDF", exact: true }),
  ).toHaveCount(0);

  // Simulate an app restart with only the mock keychain entries carried over.
  for (const [id, remembered] of keys) if (!remembered) keys.delete(id);
  await page.reload();
  await page.getByRole("button", { name: "Ask PDF", exact: true }).click();
  await page.getByRole("button", { name: "Other.pdf", exact: true }).click();
  const modelPicker = panel.getByRole("combobox", {
    name: "AI model",
    exact: true,
  });
  await expect(modelPicker).toHaveText("@vendor/manual-model:free");
  await modelPicker.click();
  await page
    .getByRole("option", { name: "models/vendor/tool-model:free", exact: true })
    .click();
  await panel
    .getByRole("textbox", { name: "Ask about this PDF" })
    .fill("Summarize the other PDF");
  await expect(
    panel.getByRole("button", { name: "Send", exact: true }),
  ).toBeDisabled();
  await panel
    .getByRole("combobox", { name: "AI provider", exact: true })
    .click();
  await page.getByRole("option", { name: "OpenAI", exact: true }).click();
  await expect(modelPicker).toHaveText("pdf-model");
  await panel.getByRole("button", { name: "AI settings", exact: true }).click();
  await settings
    .getByRole("button", { name: "Default URL", exact: true })
    .click();
  await settings
    .getByRole("button", { name: "Save endpoint", exact: true })
    .click();
  await expect(
    settings.getByText("Saved securely", { exact: true }),
  ).toBeVisible();
  await settings
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await panel.getByRole("button", { name: "Send", exact: true }).click();
  await expect(panel.locator("article.assistant")).toHaveCount(1);
  expect(
    calls.filter((c) => c.cmd === "ai_chat").at(-1)!.args.request,
  ).toMatchObject({
    provider: "openai",
    model: "pdf-model",
    document_id: otherDocument.id,
  });
  expect(calls.filter((c) => c.cmd === "ai_set_key")).toHaveLength(2);
});
