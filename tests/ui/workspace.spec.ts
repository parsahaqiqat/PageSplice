import { test, expect, type Page } from "@playwright/test";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import AxeBuilder from "@axe-core/playwright";
import { pdf } from "../../scripts/pdf-fixture.mjs";
import { imageFixture } from "../../scripts/image-fixture.mjs";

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

async function selectValue(page: Page, label: string, value: string) {
  const labels: Record<string, string> = {
    light: "Light",
    dark: "Dark",
    system: "System",
    single: "One page",
    "single-continuous": "One page continuous",
    two: "Two pages",
    "two-continuous": "Two pages continuous",
    "to-md": "PDF to Markdown",
    "from-md": "Markdown to PDF",
    fast: "Fast Markdown",
    text: "Text only",
    page: "Fit page",
    width: "Fit width",
    actual: "100%",
    workspace: "Workspace",
    "pages-only": "Pages only",
  };
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page
    .getByRole("listbox", { name: label, exact: true })
    .getByRole("option", { name: labels[value], exact: true })
    .click();
}

async function changeAppearance(page: Page, mode: "light" | "dark") {
  await expect(page.getByRole("button", { name: /^Theme:/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await selectValue(page, "Appearance", mode);
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByLabel("Appearance")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
}

async function checkNativePinchZoom(page: Page) {
  const viewer = page.getByRole("main", { name: "PDF page viewer" });
  const original = (await page.locator(".viewer-page").first().boundingBox())!;
  const bounds = (await viewer.boundingBox())!;
  const point = {
    clientX: bounds.x + bounds.width / 2,
    clientY: bounds.y + 250,
  };
  // AppKit magnification is an incremental delta, unlike WebKit's cumulative
  // scale. Coalesced native events must accumulate without duplicate DOM zoom.
  await viewer.evaluate((element, point) => {
    const send = (delta: number, phase: string) =>
      (
        window as unknown as { dispatchNativePinch: (payload: unknown) => void }
      ).dispatchNativePinch({ ...point, delta, phase });
    send(0, "began");
    send(0.2, "changed");
    send(0.25, "changed");
    for (const type of ["gesturestart", "gesturechange", "gestureend"])
      element.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
          scale: 2,
          ...point,
        }),
      );
    element.dispatchEvent(
      new WheelEvent("wheel", {
        ctrlKey: true,
        deltaY: -100,
        bubbles: true,
        cancelable: true,
      }),
    );
    send(0, "ended");
  }, point);
  await expect
    .poll(
      async () =>
        (await page.locator(".viewer-page").first().boundingBox())!.width,
    )
    .toBeCloseTo(original.width * 1.5, 0);
  await page.evaluate((point) => {
    const send = (delta: number, phase: string) =>
      (
        window as unknown as { dispatchNativePinch: (payload: unknown) => void }
      ).dispatchNativePinch({ ...point, delta, phase });
    send(0, "began");
    send(-1 / 3, "changed");
    send(0, "ended");
  }, point);
  await expect
    .poll(
      async () =>
        (await page.locator(".viewer-page").first().boundingBox())!.width,
    )
    .toBeCloseTo(original.width, 0);
  await expect(page.locator('use[href*="icons.svg#cb-eye"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Theme:/ })).toHaveCount(0);
}

async function checkPinchZoom(page: Page) {
  const viewer = page.getByRole("main", { name: "PDF page viewer" });
  const zoom = page.getByTitle("Actual size", { exact: true });
  await zoom.click();
  await expect(zoom).toHaveText("100%");
  const original = await page.locator(".viewer-page").first().boundingBox();
  const toolbar = await page.locator(".reader-toolbar").boundingBox();
  const point = {
    x: original!.x + original!.width / 2,
    y: original!.y + 220,
  };
  // WKWebView sends cumulative GestureEvent scales. A wheel event delivered
  // during that same gesture must not apply the pinch a second time.
  expect(
    await viewer.evaluate((element, point) => {
      const send = (type: string, scale: number) => {
        const event = Object.assign(
          new Event(type, { bubbles: true, cancelable: true }),
          { scale, clientX: point.x, clientY: point.y },
        );
        element.dispatchEvent(event);
        return event.defaultPrevented;
      };
      const cancelled = [
        send("gesturestart", 1),
        send("gesturechange", 1.15),
        send("gesturechange", 1.5),
      ];
      element.dispatchEvent(
        new WheelEvent("wheel", {
          ctrlKey: true,
          deltaY: -100,
          bubbles: true,
          cancelable: true,
        }),
      );
      cancelled.push(send("gestureend", 1.5));
      return cancelled.every(Boolean);
    }, point),
  ).toBe(true);
  await expect(zoom).toHaveText("150%");
  await expect
    .poll(
      async () =>
        (await page.locator(".viewer-page").first().boundingBox())!.width,
    )
    .toBeCloseTo(original!.width * 1.5, 0);
  const enlarged = (await page.locator(".viewer-page").first().boundingBox())!;
  expect(
    Math.abs(enlarged.x + (point.x - original!.x) * 1.5 - point.x),
  ).toBeLessThan(3);
  expect(
    Math.abs(enlarged.y + (point.y - original!.y) * 1.5 - point.y),
  ).toBeLessThan(3);
  expect(await page.locator(".reader-toolbar").boundingBox()).toEqual(toolbar);

  await viewer.evaluate((element) => {
    for (const [type, scale] of [
      ["gesturestart", 1],
      ["gesturechange", 2 / 3],
      ["gestureend", 2 / 3],
    ] as const)
      element.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
          scale,
        }),
      );
  });
  await expect(zoom).toHaveText("100%");
  // Chromium/Firefox trackpads represent a pinch as Ctrl+wheel. Consecutive
  // events in a frame accumulate; plain wheel input keeps its scroll default.
  expect(
    await viewer.evaluate((element) => {
      const ordinary = new WheelEvent("wheel", {
        deltaY: 120,
        bubbles: true,
        cancelable: true,
      });
      element.dispatchEvent(ordinary);
      for (let index = 0; index < 2; index++)
        element.dispatchEvent(
          new WheelEvent("wheel", {
            ctrlKey: true,
            deltaY: -20,
            bubbles: true,
            cancelable: true,
          }),
        );
      return ordinary.defaultPrevented;
    }),
  ).toBe(false);
  await expect(zoom).toHaveText("149%");
  await viewer.evaluate((element) =>
    element.dispatchEvent(
      new WheelEvent("wheel", {
        ctrlKey: true,
        deltaY: 40,
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
  await expect(zoom).toHaveText("100%");
  for (const [deltaY, label] of [
    [1500, "10%"],
    [-1500, "250%"],
  ] as const) {
    await viewer.evaluate(
      (element, deltaY) =>
        element.dispatchEvent(
          new WheelEvent("wheel", {
            ctrlKey: true,
            deltaY,
            bubbles: true,
            cancelable: true,
          }),
        ),
      deltaY,
    );
    await expect(zoom).toHaveText(label);
  }
  for (const layout of [
    "single",
    "two",
    "two-continuous",
    "single-continuous",
  ]) {
    await selectValue(page, "Reading layout", layout);
    await zoom.click();
    await viewer.evaluate((element) => {
      for (const [type, scale] of [
        ["gesturestart", 1],
        ["gesturechange", 0.8],
        ["gestureend", 0.8],
      ] as const)
        element.dispatchEvent(
          Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
            scale,
          }),
        );
    });
    await expect(zoom).toHaveText("80%");
  }
  await page.getByRole("button", { name: "Fit page", exact: true }).click();
  const priorZoom = await zoom.textContent();
  await viewer.hover();
  await page.mouse.wheel(0, 250);
  await expect
    .poll(() => viewer.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  await expect(zoom).toHaveText(priorZoom!);
  await page.getByRole("button", { name: "Page 1", exact: true }).click();
}

test("welcome is offline and uses the bundled font, theme and real icon", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(
    page.getByRole("button", { name: "PDF to Markdown", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Markdown to PDF", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(
      'use[href="/icons.svg#cb-eye"], use[href="/icons.svg#cb-eye-off"]',
    ),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Put your PDFs in order." }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Open a PDF" })).toBeVisible();
  await changeAppearance(page, "dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.getByRole("button", { name: "Settings" }).click();
  await selectValue(page, "Appearance", "light");
  await page.screenshot({ path: "artifacts/settings-select.png" });
  await page.getByRole("button", { name: "Close dialog" }).click();
  expect(
    await page.evaluate(() => getComputedStyle(document.body).fontFamily),
  ).toContain("IBM Plex Sans");
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.screenshot({ path: "artifacts/welcome.png" });
});

test("app dropdowns have usable heights, themed menus and keyboard navigation", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const appearance = page.getByRole("combobox", {
    name: "Appearance",
    exact: true,
  });
  await expect(page.locator("select,option")).toHaveCount(0);
  expect((await appearance.boundingBox())!.height).toBe(44);
  await expect(appearance).toHaveAttribute("data-value", "system");
  await selectValue(page, "Appearance", "light");
  await appearance.click();
  const menu = page.getByRole("listbox", { name: "Appearance", exact: true });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("option")).toHaveCount(3);
  for (const option of await menu.getByRole("option").all())
    expect((await option.boundingBox())!.height).toBe(40);
  await expect(
    menu.getByRole("option", { name: "Light", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.screenshot({ path: "artifacts/app-dropdown-light.png" });
  await appearance.press("ArrowDown");
  await appearance.press("Enter");
  await expect(appearance).toHaveAttribute("data-value", "dark");
  await expect(appearance).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await appearance.press("Space");
  await expect(menu).toBeVisible();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.screenshot({ path: "artifacts/app-dropdown-dark.png" });
  await appearance.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(
    page.getByRole("dialog", { name: "Settings", exact: true }),
  ).toBeVisible();
  await appearance.press("s");
  await appearance.press("Enter");
  await expect(appearance).toHaveAttribute("data-value", "system");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  await appearance.click();
  await appearance.press("Home");
  await appearance.press("Enter");
  await expect(appearance).toHaveAttribute("data-value", "light");
  await appearance.click();
  await appearance.press("Tab");
  await expect(menu).toHaveCount(0);
  await expect(
    page.getByRole("combobox", { name: "Default PDF view", exact: true }),
  ).toBeFocused();
  await appearance.click();
  await page.getByRole("heading", { name: "Settings", exact: true }).click();
  await expect(menu).toHaveCount(0);
  await page.setViewportSize({ width: 880, height: 620 });
  await appearance.click();
  const bounds = (await menu.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(8);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(612);
  expect(bounds.width).toBeGreaterThanOrEqual(168);
  await appearance.press("Escape");
  await appearance.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Convert", exact: true }).click();
  const format = page.getByRole("combobox", {
    name: "Conversion format",
    exact: true,
  });
  expect((await format.boundingBox())!.height).toBe(44);
  await selectValue(page, "Conversion format", "from-md");
  await expect(format).toHaveText("Markdown to PDF");
  await format.click();
  await page.screenshot({ path: "artifacts/app-dropdown-convert.png" });
  await expect(
    page.getByRole("option", { name: "PDF to Markdown", exact: true }),
  ).toBeVisible();
});

test("cross-tab keyboard editing, undo identity, native export and reopen", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const temporary = await mkdtemp(path.join(os.tmpdir(), "pagesplice-ui-"));
  const binary = path.resolve(
    "target/debug/examples/test_bridge" +
      (process.platform === "win32" ? ".exe" : ""),
  );
  const bridge: ChildProcessWithoutNullStreams = spawn(binary);
  const pending: {
    resolve: (data: unknown) => void;
    reject: (error: unknown) => void;
  }[] = [];
  createInterface({ input: bridge.stdout }).on("line", (line) => {
    const result = JSON.parse(line);
    const caller = pending.shift();
    if (result.ok) caller?.resolve(result.value);
    else caller?.reject(result.error);
  });
  bridge.on("error", (error) => {
    for (const item of pending.splice(0)) item.reject(error);
  });
  const nativeRequest = (request: unknown) =>
    new Promise((resolve, reject) => {
      pending.push({ resolve, reject });
      bridge.stdin.write(JSON.stringify(request) + "\n");
    });
  const a = path.resolve("tests/fixtures/A.pdf");
  const b = path.resolve("tests/fixtures/B.pdf");
  const output = path.join(temporary, "edited.pdf");
  let nextOpen: string | string[] = a;
  let nextSave = output;
  let confirmation = "Ok";
  let defaultReader = false;
  let defaultChanges = 0;
  let quitCalls = 0;
  let menuState: Record<string, unknown> = {};
  let pinchRegion: {
    x: number;
    y: number;
    width: number;
    height: number;
  } | null = null;
  await page.exposeBinding(
    "testInvoke",
    async (
      _source,
      cmd: string,
      args: {
        request?: unknown;
        change?: boolean;
        state?: Record<string, unknown>;
        region?: typeof pinchRegion;
      },
    ) => {
      if (cmd === "plugin:window|scale_factor") return 2;
      if (cmd === "sync_menu_state") {
        menuState = args.state ?? {};
        return null;
      }
      if (cmd === "sync_pinch_region") {
        pinchRegion = args.region ?? null;
        return null;
      }
      if (cmd === "quit_app") {
        quitCalls++;
        return null;
      }
      if (cmd === "pdf_request") return nativeRequest(args.request);
      if (cmd === "ai_key_status")
        return { configured: false, remembered: false };
      if (cmd === "ai_connection")
        return {
          base_url: "https://api.openai.com/v1",
          default_base_url: "https://api.openai.com/v1",
          key_optional: false,
          account_url: "https://platform.openai.com/api-keys",
        };
      if (cmd === "default_pdf_reader") {
        if (args.change) {
          defaultChanges++;
          defaultReader = true;
        }
        return {
          supported: true,
          is_default: defaultReader,
          message: defaultReader
            ? "PageSplice opens PDFs by default."
            : "Open PDFs with PageSplice.",
        };
      }
      if (cmd === "plugin:dialog|open")
        return typeof nextOpen === "string" ? [nextOpen] : nextOpen;
      if (cmd === "plugin:dialog|save") return nextSave;
      if (cmd === "plugin:dialog|message") return confirmation;
      return null;
    },
  );
  await page.addInitScript(() => {
    const host = window as unknown as {
      isTauri: boolean;
      __TAURI_INTERNALS__: unknown;
      __TAURI_EVENT_PLUGIN_INTERNALS__: unknown;
      testInvoke: (...args: unknown[]) => unknown;
      dispatchNativeMenu: (action: string) => void;
      dispatchNativePinch: (payload: unknown) => void;
      dispatchFileDrop: (event: string, payload: unknown) => void;
    };
    host.isTauri = true;
    let callbackId = 0;
    const callbacks = new Map<number, (event: unknown) => void>();
    const listeners = new Map<number, { event: string; handler: number }>();
    host.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: (_event: string, id: number) => listeners.delete(id),
    };
    host.dispatchNativeMenu = (action) => {
      for (const [id, listener] of listeners)
        if (listener.event === "menu-action")
          callbacks.get(listener.handler)?.({
            event: "menu-action",
            id,
            payload: action,
          });
    };
    host.dispatchFileDrop = (event, payload) => {
      for (const [id, listener] of listeners)
        if (listener.event === event)
          callbacks.get(listener.handler)?.({ event, id, payload });
    };
    host.dispatchNativePinch = (payload) => {
      for (const [id, listener] of listeners)
        if (listener.event === "native-pinch")
          callbacks.get(listener.handler)?.({
            event: "native-pinch",
            id,
            payload,
          });
    };
    host.__TAURI_INTERNALS__ = {
      invoke: (
        cmd: string,
        args: { event: string; handler: number; eventId: number },
      ) => {
        if (cmd === "plugin:event|listen") {
          const id = ++callbackId;
          listeners.set(id, { event: args.event, handler: args.handler });
          return Promise.resolve(id);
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
      transformCallback: (callback: (event: unknown) => void) => {
        const id = ++callbackId;
        callbacks.set(id, callback);
        return id;
      },
      unregisterCallback: (id: number) => callbacks.delete(id),
    };
  });
  const menu = async (action: string) => {
    await expect.poll(() => menuState.ready).toBe(true);
    await page.evaluate(
      (action) =>
        (
          window as unknown as { dispatchNativeMenu: (action: string) => void }
        ).dispatchNativeMenu(action),
      action,
    );
  };
  try {
    await page.goto("/");
    await expect.poll(() => menuState.document).toBe(false);
    await menu("settings");
    await expect(page.getByLabel("Appearance")).toBeVisible();
    await expect.poll(() => menuState.ready).toBe(false);
    await page.getByRole("button", { name: "Close dialog" }).click();
    await menu("help");
    await expect(
      page.getByRole("heading", { name: "Command line" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Close dialog" }).click();
    await menu("open");
    await expect(
      page.getByRole("button", { name: "A.pdf", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Page 2", exact: true }).click();
    await page.getByRole("button", { name: "Pages only", exact: true }).click();
    await expect(page.locator(".pages-only-workspace")).toHaveCount(1);
    await expect(
      page.locator(
        ".document-header,.document-tabs,.editor-toolbar,.reader-toolbar,.status-bar,.text-panel",
      ),
    ).toHaveCount(0);
    await expect(
      page.getByRole("complementary", { name: "Page thumbnails", exact: true }),
    ).toHaveCount(0);
    const readingViewer = page.getByRole("main", {
      name: "PDF page viewer",
      exact: true,
    });
    await expect(page.getByLabel("Go to page")).toHaveValue("2");
    expect((await readingViewer.boundingBox())!.height).toBe(860);
    await expect.poll(() => pinchRegion?.height).toBe(860);
    await checkNativePinchZoom(page);
    await page.mouse.move(700, 750);
    await expect(
      page.getByRole("navigation", { name: "Reading controls", exact: true }),
    ).toHaveCSS("opacity", "0");
    await page.screenshot({ path: "artifacts/pages-only-light.png" });
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.mouse.move(700, 15);
    await page
      .getByRole("button", { name: "Show thumbnails", exact: true })
      .click();
    await selectValue(page, "Reading layout", "single");
    await expect(page.locator(".viewer-page")).toHaveCount(1);
    await expect(
      page.getByRole("navigation", { name: "Reading controls", exact: true }),
    ).toHaveCSS("opacity", "0");
    await page.mouse.move(700, 15);
    await selectValue(page, "Reading layout", "single-continuous");
    await page.mouse.move(700, 15);
    await expect(
      page.getByRole("complementary", { name: "Page thumbnails", exact: true }),
    ).toHaveCount(1);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await selectValue(page, "Default PDF view", "pages-only");
    await selectValue(page, "Appearance", "dark");
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await page.mouse.move(700, 750);
    await expect(
      page.getByRole("navigation", { name: "Reading controls", exact: true }),
    ).toHaveCSS("opacity", "0");
    await page.screenshot({ path: "artifacts/pages-only-dark-thumbnails.png" });
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(page.locator(".editor-toolbar")).toHaveCount(1);
    await expect(page.getByLabel("Go to page")).toHaveValue("2");
    // A temporary view change must not change the user's saved default.
    expect(
      await page.evaluate(() =>
        JSON.parse(localStorage.getItem("pagesplice.defaultView")!),
      ),
    ).toBe("pages-only");
    nextOpen = b;
    await page.getByRole("button", { name: "Open PDF", exact: true }).click();
    await expect(page.locator(".pages-only-workspace")).toHaveCount(1);
    await expect(
      page.getByRole("complementary", { name: "Page thumbnails", exact: true }),
    ).toHaveCount(1);
    await page.mouse.move(700, 15);
    await page
      .getByRole("combobox", { name: "Open document", exact: true })
      .click();
    await page.getByRole("option", { name: "A.pdf", exact: true }).click();
    await expect(page.getByLabel("Go to page")).toHaveValue("2");
    await page.reload();
    await page.getByRole("button", { name: "Open PDF", exact: true }).click();
    await expect(page.locator(".pages-only-workspace")).toHaveCount(1);
    await expect(
      page.getByRole("complementary", { name: "Page thumbnails", exact: true }),
    ).toHaveCount(1);
    await page.mouse.move(700, 15);
    await page
      .getByRole("button", { name: "Hide thumbnails", exact: true })
      .click();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await selectValue(page, "Default PDF view", "workspace");
    await selectValue(page, "Appearance", "light");
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await expect(page.locator(".editor-toolbar")).toHaveCount(1);
    await menu("view-pages-only");
    await expect(page.locator(".pages-only-workspace")).toHaveCount(1);
    await expect.poll(() => menuState.view).toBe("pages-only");
    await menu("view-workspace");
    await expect(page.locator(".pages-only-workspace")).toHaveCount(0);
    nextOpen = a;
    await page.getByRole("button", { name: "Open PDF", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "A.pdf", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Close B.pdf", exact: true })
      .click();
    const layout = page.getByLabel("Reading layout");
    await expect(layout).toHaveAttribute("data-value", "single-continuous");
    await checkPinchZoom(page);
    await checkNativePinchZoom(page);
    await expect.poll(() => pinchRegion?.width ?? 0).toBeGreaterThan(500);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect.poll(() => pinchRegion).toBeNull();
    const beforeDialogPinch = await page
      .locator(".viewer-page")
      .first()
      .boundingBox();
    await page.evaluate(() =>
      (
        window as unknown as { dispatchNativePinch: (payload: unknown) => void }
      ).dispatchNativePinch({
        delta: 0.5,
        phase: "changed",
        clientX: 700,
        clientY: 400,
      }),
    );
    await expect(page.locator(".viewer-page").first()).toHaveJSProperty(
      "offsetWidth",
      Math.round(beforeDialogPinch!.width),
    );
    await selectValue(page, "Appearance", "dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await selectValue(page, "Appearance", "light");
    await page.getByRole("button", { name: "Close dialog" }).click();
    await expect.poll(() => pinchRegion?.width ?? 0).toBeGreaterThan(500);
    await expect.poll(() => menuState.document).toBe(true);
    await menu("layout-two-continuous");
    await expect(layout).toHaveAttribute("data-value", "two-continuous");
    await expect.poll(() => menuState.layout).toBe("two-continuous");
    await menu("layout-single-continuous");
    await expect(layout).toHaveAttribute("data-value", "single-continuous");
    await page.getByRole("button", { name: "Page 1", exact: true }).click();
    await expect.poll(() => menuState.selected).toBe(true);
    await menu("copy-pages");
    await expect.poll(() => menuState.clipboard).toBe(true);
    await menu("paste-pages");
    await expect(page.locator(".status-bar")).toContainText("4 pages");
    await expect.poll(() => menuState.undo).toBe(true);
    confirmation = "Cancel";
    await menu("quit");
    await page.waitForTimeout(100);
    expect(quitCalls).toBe(0);
    confirmation = "Ok";
    await menu("undo-pages");
    await expect(page.locator(".status-bar")).toContainText("3 pages");
    await expect.poll(() => menuState.redo).toBe(true);
    await expect(page.getByRole("button", { name: /^Theme:/ })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Convert", exact: true }),
    ).toHaveText("Convert");
    await selectValue(page, "Reading layout", "single");
    await expect(page.locator(".viewer-page")).toHaveCount(1);
    await page.getByRole("button", { name: "Next page", exact: true }).click();
    await expect(
      page.getByRole("group", { name: "Document page 2", exact: true }),
    ).toBeVisible();
    await selectValue(page, "Reading layout", "two");
    await expect(page.locator(".viewer-page")).toHaveCount(2);
    await page.getByRole("button", { name: "Next page", exact: true }).click();
    await expect(page.locator(".viewer-page")).toHaveCount(1);
    await expect(
      page.getByRole("group", { name: "Document page 3", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Next page", exact: true }),
    ).toBeDisabled();
    await selectValue(page, "Reading layout", "two-continuous");
    await expect(page.locator('.reader-spread[data-row="1"]')).toBeVisible();
    await selectValue(page, "Reading layout", "single-continuous");
    await page.getByRole("button", { name: "Page 1", exact: true }).click();
    await menu("move");
    await expect(page.getByLabel("New starting position")).toBeFocused();
    await expect(page.getByLabel("New starting position")).toHaveValue("1");
    await page.getByLabel("New starting position").fill("3");
    await page.getByRole("button", { name: "Move page", exact: true }).click();
    await expect(page.getByLabel("Go to page")).toHaveValue("3");
    await page
      .getByRole("button", { name: "Show selectable page text" })
      .click();
    await expect(page.locator(".selectable-text")).toContainText("A1");
    await page.getByRole("button", { name: "Page 1", exact: true }).click();
    await expect(page.locator(".selectable-text")).toContainText("A2");
    // Dragging uses the same insertion boundaries, including after the last page.
    await page.getByRole("button", { name: "Page 1", exact: true }).dragTo(
      page.getByRole("button", {
        name: "Insert after last page",
        exact: true,
      }),
    );
    await expect(page.getByLabel("Go to page")).toHaveValue("3");
    await expect(page.locator(".selectable-text")).toContainText("A2");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Undo", exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Page 3", exact: true }),
    ).toHaveAttribute("data-reorderable", "true");
    // An unselected thumbnail can be dragged directly to the upper half of a page.
    await page
      .getByRole("button", { name: "Page 3", exact: true })
      .dragTo(page.getByRole("button", { name: "Page 1", exact: true }), {
        targetPosition: { x: 70, y: 20 },
      });
    await expect(page.getByLabel("Go to page")).toHaveValue("1");
    await expect(page.locator(".selectable-text")).toContainText("A3");
    await page.getByRole("button", { name: "Page 2", exact: true }).click();
    await expect(page.locator(".selectable-text")).toContainText("A1");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await menu("thumbnails");
    await expect(
      page.getByRole("complementary", { name: "Page thumbnails", exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Show thumbnails", exact: true })
      .click();
    await expect(
      page.getByRole("complementary", { name: "Page thumbnails", exact: true }),
    ).toHaveCount(1);
    await page
      .getByRole("button", { name: "Show selectable page text" })
      .click();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Make default", exact: true }),
    ).toBeEnabled();
    expect(defaultChanges).toBe(0);
    await page
      .getByRole("button", { name: "Make default", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Default reader", exact: true }),
    ).toBeDisabled();
    expect(defaultChanges).toBe(1);
    await page.getByRole("button", { name: "Close dialog" }).click();
    await page.getByRole("button", { name: "Page 2", exact: true }).click();
    await page.getByRole("button", { name: "Delete selected pages" }).click();
    await expect(page.locator(".status-bar")).toContainText("2 pages");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(page.getByLabel("Go to page")).toHaveValue("3");
    await expect(
      page.getByRole("button", { name: "Page 3", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Page 1", exact: true }).click();
    await page
      .getByRole("button", { name: "Page 3", exact: true })
      .click({ modifiers: ["ControlOrMeta"] });
    await page.keyboard.press("ControlOrMeta+c");
    await expect(page.getByRole("status")).toContainText("2 pages copied");
    nextOpen = b;
    await page.getByRole("button", { name: "Open PDF" }).click();
    await expect(
      page.getByRole("button", { name: "B.pdf", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Close A.pdf", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "A.pdf", exact: true }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Insert before page 2" }).click();
    await page.keyboard.press("ControlOrMeta+v");
    await expect(page.locator(".status-bar")).toContainText("4 pages");
    await page.keyboard.press("ControlOrMeta+v");
    await expect(page.locator(".status-bar")).toContainText("6 pages");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(page.locator(".status-bar")).toContainText("4 pages");
    await menu("save");
    await expect(page.getByRole("status")).toContainText("Saved and verified");
    expect((await readFile(output)).subarray(0, 5).toString()).toBe("%PDF-");
    await page.getByRole("button", { name: "Page 4", exact: true }).click();
    await page
      .getByRole("button", { name: "Show selectable page text" })
      .click();
    await expect(page.locator(".selectable-text")).toContainText("B2");
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({ path: "artifacts/editor.png" });
    await changeAppearance(page, "dark");
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await changeAppearance(page, "light");
    nextOpen = output;
    await page.getByRole("button", { name: "Open PDF" }).click();
    await expect(
      page.getByRole("button", { name: "edited.pdf", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".status-bar")).toContainText("4 pages");
    await page.getByRole("button", { name: "Find" }).click();
    await page.getByRole("textbox", { name: "Search document" }).fill("A3");
    await page.getByRole("button", { name: "Run search" }).click();
    await expect(page.locator(".search-summary")).toHaveText("1 / 1");
    await expect(page.locator(".search-highlight").first()).toBeVisible();
    await expect(page.locator(".search-results mark")).toHaveText("A3");
    await expect(page.getByLabel("Go to page")).toHaveValue("3");
    await page.screenshot({ path: "artifacts/search-highlights.png" });
    await page.getByRole("textbox", { name: "Search document" }).fill("page");
    await page.getByRole("button", { name: "Run search" }).click();
    await expect
      .poll(() => page.locator(".search-highlight").count())
      .toBeGreaterThan(1);
    await page.getByRole("button", { name: "Next match" }).click();
    await expect(page.locator(".search-summary")).toHaveText(/^2 \/ /);
    await page.getByRole("button", { name: "Previous match" }).click();
    await expect(page.locator(".search-summary")).toHaveText(/^1 \/ /);
    await page.getByRole("textbox", { name: "Search document" }).fill("A3");
    await expect(page.locator(".search-highlight")).toHaveCount(0);
    const markdown = path.join(temporary, "edited.md");
    nextSave = markdown;
    await page
      .getByRole("button", { name: "Export Markdown", exact: true })
      .click();
    await expect(page.getByLabel("Markdown conversion")).toHaveAttribute(
      "data-value",
      "fast",
    );
    await selectValue(page, "Markdown conversion", "text");
    await expect(page.getByLabel("Markdown conversion")).toHaveText(
      "Text only",
    );
    await selectValue(page, "Markdown conversion", "fast");
    await page
      .getByRole("dialog", { name: "Export Markdown" })
      .getByRole("button", { name: "Export Markdown", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText("Markdown saved in");
    const content = await readFile(markdown, "utf8");
    expect(content.indexOf("B1")).toBeLessThan(content.indexOf("A1"));
    expect(content.indexOf("A1")).toBeLessThan(content.indexOf("A3"));
    expect(content.indexOf("A3")).toBeLessThan(content.indexOf("B2"));
    await page.getByRole("button", { name: "Page 1", exact: true }).click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Delete");
    await expect(page.locator(".status-bar")).toContainText("0 pages");
    await expect(
      page.getByRole("button", { name: "Save as", exact: true }),
    ).toBeDisabled();
    confirmation = "Cancel";
    await page
      .getByRole("button", { name: "Close edited.pdf", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: /^edited.pdf/ }),
    ).toBeVisible();
    confirmation = "Ok";
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(page.locator(".status-bar")).toContainText("4 pages");
    nextOpen = [a, path.resolve("tests/fixtures/scanned.pdf")];
    await page.getByRole("button", { name: "Open PDF" }).click();
    await expect(
      page.getByRole("button", { name: "A.pdf", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "scanned.pdf", exact: true }),
    ).toBeVisible();
    const styled = path.join(temporary, "styled.pdf");
    nextOpen = path.resolve("tests/fixtures/agent-notes.md");
    nextSave = styled;
    await page
      .getByRole("button", { name: "PageSplice home", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Markdown to PDF", exact: true })
      .click();
    await expect(page.getByLabel("Conversion format")).toHaveAttribute(
      "data-value",
      "from-md",
    );
    await page.screenshot({ path: "artifacts/conversion-select.png" });
    await page
      .getByRole("button", { name: "Save new PDF", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "File saved", exact: true }),
    ).toBeVisible();
    expect((await readFile(styled)).subarray(0, 5).toString()).toBe("%PDF-");
    await page
      .getByRole("button", { name: "Open converted PDF", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "styled.pdf", exact: true }),
    ).toBeVisible();
    const agentNotes = path.join(temporary, "agent-ready.md");
    nextOpen = styled;
    nextSave = agentNotes;
    await page
      .getByRole("button", { name: "PageSplice home", exact: true })
      .click();
    await page
      .getByRole("button", { name: "PDF to Markdown", exact: true })
      .click();
    await expect(page.getByLabel("Conversion format")).toHaveAttribute(
      "data-value",
      "to-md",
    );
    await page
      .getByRole("button", { name: "Save new Markdown", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "File saved", exact: true }),
    ).toBeVisible();
    const agentContent = await readFile(agentNotes, "utf8");
    expect(agentContent).toContain("format: pagesplice-agent-markdown-v1");
    expect(agentContent).toContain('"file":"styled.pdf"');
    expect(agentContent).toContain("A clearer handoff");
    expect(agentContent).not.toContain("THIS_METADATA_MUST_NOT_PRINT");
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.getByRole("button", { name: "Done", exact: true }).click();
    // Real PDFium geometry drives on-page text selection and saved annotations.
    await page.getByRole("button", { name: "A.pdf", exact: true }).click();
    await page.getByRole("button", { name: "Page 1", exact: true }).click();
    await page
      .getByRole("button", { name: "Highlight text", exact: true })
      .click();
    const textLayer = page
      .getByRole("group", { name: "Document page 1", exact: true })
      .locator(".pdf-text-layer");
    await expect
      .poll(() => textLayer.locator("[data-char-index]").count())
      .toBeGreaterThan(10);
    for (const color of ["Yellow", "Green", "Blue", "Pink", "Purple"]) {
      await page.getByRole("radio", { name: color, exact: true }).click();
      if (color === "Yellow") {
        const points = await textLayer.evaluate((element) => {
          const spans = [...element.querySelectorAll("[data-char-index]")];
          const offset = spans
            .map((span) => span.textContent)
            .join("")
            .indexOf("A1");
          const first = spans[offset].getBoundingClientRect();
          const last = spans[offset + 1].getBoundingClientRect();
          return {
            x1: first.left + 0.5,
            x2: last.right - 0.5,
            y: first.top + first.height / 2,
          };
        });
        await page.mouse.move(points.x1, points.y);
        await page.mouse.down();
        await page.mouse.move(points.x2, points.y, { steps: 8 });
        await page.mouse.up();
      } else
        await textLayer.evaluate((element) => {
          const spans = [...element.querySelectorAll("[data-char-index]")];
          const text = spans.map((span) => span.textContent).join("");
          const offset = text.indexOf("A1");
          if (offset < 0) throw new Error("Expected fixture text");
          const range = document.createRange();
          range.setStart(spans[offset].firstChild!, 0);
          range.setEnd(spans[offset + 1].firstChild!, 1);
          const selection = window.getSelection()!;
          selection.removeAllRanges();
          selection.addRange(range);
          element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
        });
      await expect(
        page.locator(`.saved-highlight[data-color="${color.toLowerCase()}"]`),
      ).toHaveCount(1);
    }
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(
      page.locator('.saved-highlight[data-color="purple"]'),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Redo", exact: true }).click();
    await expect(
      page.locator('.saved-highlight[data-color="purple"]'),
    ).toHaveCount(1);
    await page
      .getByRole("button", { name: /^Remove purple highlight:/ })
      .click();
    await expect(
      page.locator('.saved-highlight[data-color="purple"]'),
    ).toHaveCount(0);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({ path: "artifacts/highlight-colours.png" });
    await page.getByRole("button", { name: "Done", exact: true }).click();
    const highlighted = path.join(temporary, "highlighted.pdf");
    nextSave = highlighted;
    await page.getByRole("button", { name: "Save as", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Saved and verified");
    expect((await readFile(highlighted)).subarray(0, 5).toString()).toBe(
      "%PDF-",
    );
    nextOpen = highlighted;
    await page.getByRole("button", { name: "Open PDF" }).click();
    await expect(
      page.getByRole("button", { name: "highlighted.pdf", exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: "artifacts/highlight-reopened.png" });
    const longFile = path.join(temporary, "long.pdf");
    await writeFile(
      longFile,
      pdf(
        Array.from({ length: 1000 }, (_, index) => ({
          title: `Page ${index + 1}`,
          subtitle: "Virtualized reader",
          width: index % 2 ? 595 : 612,
          height: index % 2 ? 842 : 792,
        })),
      ),
    );
    nextOpen = longFile;
    await page.getByRole("button", { name: "Open PDF" }).click();
    await expect(page.locator(".status-bar")).toContainText("1000 pages");
    await expect(layout).toHaveAttribute("data-value", "single-continuous");
    expect(await page.locator(".viewer-page").count()).toBeLessThan(6);
    // Edge dragging scrolls a virtualized list even after its source leaves the DOM.
    const sidebar = page.locator(".thumbnail-scroll");
    const sidebarBounds = await sidebar.boundingBox();
    const sourceBounds = await page
      .getByRole("button", { name: "Page 1", exact: true })
      .boundingBox();
    await page.mouse.move(sourceBounds!.x + 70, sourceBounds!.y + 50);
    await page.mouse.down();
    await page.mouse.move(
      sidebarBounds!.x + 80,
      sidebarBounds!.y + sidebarBounds!.height - 3,
      { steps: 10 },
    );
    await expect(page.locator(".page-drop-indicator")).toHaveCount(1);
    await expect
      .poll(async () => sidebar.evaluate((element) => element.scrollTop))
      .toBeGreaterThan(1200);
    await expect(
      page.getByRole("button", { name: "Page 1", exact: true }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(page.locator(".page-drop-indicator")).toHaveCount(0);
    const stoppedAt = await sidebar.evaluate((element) => element.scrollTop);
    await page.waitForTimeout(80);
    expect(await sidebar.evaluate((element) => element.scrollTop)).toBe(
      stoppedAt,
    );
    // Scrolling updates the page indicator without snapping back to a page edge.
    await page.locator(".page-viewport").evaluate((element) => {
      element.scrollTop = 4300;
    });
    await expect
      .poll(async () =>
        Number(await page.getByLabel("Go to page").inputValue()),
      )
      .toBeGreaterThan(2);
    await expect
      .poll(async () =>
        page
          .locator(".page-viewport")
          .evaluate((element) => Math.round(element.scrollTop)),
      )
      .toBe(4300);
    await page.getByLabel("Go to page").fill("999");
    await page.getByLabel("Go to page").press("Enter");
    await expect(
      page.getByRole("group", { name: "Document page 999", exact: true }),
    ).toBeVisible();
    expect(await page.locator(".viewer-page").count()).toBeLessThan(6);
    const largePage = page.getByRole("group", {
      name: "Document page 999",
      exact: true,
    });
    const beforePinch = (await largePage.boundingBox())!;
    const viewBounds = (await page.locator(".page-viewport").boundingBox())!;
    const focalY = viewBounds.y + 200;
    await page.locator(".page-viewport").evaluate(
      (element, point) => {
        for (const [type, scale] of [
          ["gesturestart", 1],
          ["gesturechange", 1.2],
          ["gestureend", 1.2],
        ] as const)
          element.dispatchEvent(
            Object.assign(
              new Event(type, { bubbles: true, cancelable: true }),
              { scale, clientX: point.x, clientY: point.y },
            ),
          );
      },
      { x: viewBounds.x + viewBounds.width / 2, y: focalY },
    );
    await expect
      .poll(async () => (await largePage.boundingBox())?.width ?? 0)
      .toBeCloseTo(beforePinch.width * 1.2, 0);
    const afterPinch = (await largePage.boundingBox())!;
    expect(
      Math.abs(afterPinch.y + (focalY - beforePinch.y) * 1.2 - focalY),
    ).toBeLessThan(3);
    await expect(page.getByLabel("Go to page")).toHaveValue("999");
    expect(await page.locator(".viewer-page").count()).toBeLessThan(6);
    await page.getByRole("button", { name: "Fit page", exact: true }).click();
    await selectValue(page, "Reading layout", "two-continuous");
    await expect(
      page.getByRole("group", { name: "Document page 1000", exact: true }),
    ).toBeVisible();
    expect(await page.locator(".viewer-page").count()).toBeLessThan(10);
    await selectValue(page, "Reading layout", "two");
    await expect(page.locator(".viewer-page")).toHaveCount(2);
    await page.setViewportSize({ width: 880, height: 620 });
    const saveBounds = await page
      .getByRole("button", { name: "Save as", exact: true })
      .boundingBox();
    expect(saveBounds!.x + saveBounds!.width).toBeLessThanOrEqual(880);
    const zoomMode = page.getByRole("combobox", {
      name: "Zoom mode",
      exact: true,
    });
    await expect(zoomMode).toBeVisible();
    expect((await zoomMode.boundingBox())!.height).toBe(32);
    await selectValue(page, "Zoom mode", "actual");
    await expect(zoomMode).toHaveAttribute("data-value", "actual");
    await zoomMode.click();
    await page.screenshot({ path: "artifacts/app-dropdown-reader.png" });
    await page.getByRole("option", { name: "Fit page", exact: true }).click();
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
    await changeAppearance(page, "dark");
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({ path: "artifacts/reader-dark-two-pages.png" });
    await page.reload();
    await page.getByRole("button", { name: "Open PDF", exact: true }).click();
    await expect(layout).toHaveAttribute("data-value", "two");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    // Import and edit an image through the same native PDF service used by the app.
    await page.setViewportSize({ width: 1320, height: 860 });
    const imageBase = path.join(temporary, "image-base.pdf");
    const imagePath = path.join(temporary, "picture.png");
    const imageOutput = path.join(temporary, "with-image.pdf");
    await writeFile(
      imageBase,
      pdf([
        {
          title: "Image editing",
          subtitle: "Keep the original PDF and add a picture.",
        },
      ]),
    );
    await writeFile(imagePath, imageFixture());
    nextOpen = imageBase;
    await page.getByRole("button", { name: "Open PDF", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "image-base.pdf", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await selectValue(page, "Reading layout", "single-continuous");
    await changeAppearance(page, "light");
    nextOpen = imagePath;
    await page.getByRole("button", { name: "Add image", exact: true }).click();
    const placed = page.locator(".viewer-page .placed-image");
    await expect(placed).toHaveCount(1);
    await expect(placed.locator("img")).toHaveJSProperty("complete", true);
    await expect(page.locator(".thumbnail-image .placed-image")).toHaveCount(1);
    const original = (await placed.boundingBox())!;
    const point = {
      x: original.x + original.width / 4,
      y: original.y + original.height / 4,
    };
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.mouse.move(point.x + 45, point.y + 25, { steps: 8 });
    await page.mouse.up();
    await expect
      .poll(async () => (await placed.boundingBox())!.x)
      .toBeCloseTo(original.x + 45, 0);
    const moved = (await placed.boundingBox())!;
    const corner = (await page
      .getByRole("button", { name: "Resize image: picture.png", exact: true })
      .boundingBox())!;
    await page.mouse.move(corner.x + 8, corner.y + 8);
    await page.mouse.down();
    await page.mouse.move(corner.x + 38, corner.y + 28, { steps: 8 });
    await page.mouse.up();
    await expect
      .poll(async () => (await placed.boundingBox())!.width)
      .toBeGreaterThan(moved.width + 20);
    const resized = (await placed.boundingBox())!;
    expect(resized.width / resized.height).toBeCloseTo(
      original.width / original.height,
      2,
    );
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect
      .poll(async () => (await placed.boundingBox())!.width)
      .toBeCloseTo(moved.width, 0);
    await page.getByRole("button", { name: "Redo", exact: true }).click();
    await expect
      .poll(async () => (await placed.boundingBox())!.width)
      .toBeCloseTo(resized.width, 0);
    // Escape cancels a drag, and deleting an image must not delete the PDF page.
    const moveImage = page.getByRole("button", {
      name: "Move image: picture.png",
      exact: true,
    });
    await expect(
      page.getByRole("button", { name: "Save as", exact: true }),
    ).toBeEnabled();
    await page.mouse.move(
      resized.x + resized.width / 4,
      resized.y + resized.height / 4,
    );
    await page.mouse.down();
    await page.mouse.move(
      resized.x + resized.width / 4 - 20,
      resized.y + resized.height / 4 + 10,
      { steps: 5 },
    );
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect
      .poll(async () => (await placed.boundingBox())!.x)
      .toBeCloseTo(resized.x, 0);
    await moveImage.focus();
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(async () => (await placed.boundingBox())!.x)
      .toBeGreaterThan(resized.x);
    await page.keyboard.press("Delete");
    await expect(placed).toHaveCount(0);
    await expect(page.locator(".status-bar")).toContainText("1 page");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(placed).toHaveCount(1);
    await moveImage.click();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await page.screenshot({ path: "artifacts/inserted-image-light.png" });
    await changeAppearance(page, "dark");
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({ path: "artifacts/inserted-image-dark.png" });
    nextSave = imageOutput;
    await page.getByRole("button", { name: "Save as", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Saved and verified");
    expect((await readFile(imageOutput)).subarray(0, 5).toString()).toBe(
      "%PDF-",
    );
    nextOpen = imageOutput;
    await page.getByRole("button", { name: "Open PDF", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "with-image.pdf", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".viewer-page .placed-image")).toHaveCount(0);
    await expect(page.locator(".viewer-page .pdf-image > img")).toBeVisible();
    await expect(
      page.locator(".viewer-page .pdf-image > img"),
    ).toHaveJSProperty("complete", true);
    await page.screenshot({ path: "artifacts/inserted-image-reopened.png" });
    // Pages only reuses workspace highlights, colours, undo, and Save As.
    await page.getByRole("button", { name: "Pages only", exact: true }).click();
    await page.mouse.move(700, 20);
    await page
      .getByRole("button", { name: "Highlight text", exact: true })
      .click();
    await page.getByRole("radio", { name: "Blue", exact: true }).click();
    const readingText = page.locator(".viewer-page .pdf-text-layer");
    await expect
      .poll(() => readingText.locator("[data-char-index]").count())
      .toBeGreaterThan(10);
    await readingText.evaluate((element) => {
      const chars = Array.from(element.querySelectorAll("[data-char-index]"));
      const range = document.createRange();
      range.setStart(chars[0].firstChild!, 0);
      range.setEnd(chars[3].firstChild!, 1);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });
    await expect(
      page.locator('.saved-highlight[data-color="blue"]'),
    ).toHaveCount(1);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(
      page.locator('.saved-highlight[data-color="blue"]'),
    ).toHaveCount(0);
    // Reapply and save without leaving the reading view.
    await readingText.evaluate((element) => {
      const chars = Array.from(element.querySelectorAll("[data-char-index]"));
      const range = document.createRange();
      range.setStart(chars[0].firstChild!, 0);
      range.setEnd(chars[3].firstChild!, 1);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });
    await expect(
      page.locator('.saved-highlight[data-color="blue"]'),
    ).toHaveCount(1);
    await page.setViewportSize({ width: 880, height: 620 });
    for (const color of ["Yellow", "Green", "Blue", "Pink", "Purple"])
      await expect(
        page.getByRole("radio", { name: color, exact: true }),
      ).toBeInViewport({ ratio: 1 });
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    const palette = (await page
      .getByRole("navigation", { name: "Reading controls", exact: true })
      .boundingBox())!;
    const readingPage = (await page
      .locator(".viewer-page")
      .first()
      .boundingBox())!;
    expect(readingPage.y).toBeGreaterThanOrEqual(palette.y + palette.height);
    await page.screenshot({ path: "artifacts/pages-only-highlights.png" });
    await changeAppearance(page, "light");
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: "artifacts/pages-only-highlights-light.png",
    });
    nextSave = path.join(temporary, "reading-highlight.pdf");
    await page.getByRole("button", { name: "Save as", exact: true }).click();
    await expect
      .poll(async () =>
        (await readFile(nextSave).catch(() => Buffer.alloc(0)))
          .subarray(0, 5)
          .toString(),
      )
      .toBe("%PDF-");
    await page
      .getByRole("button", { name: "Finish highlighting", exact: true })
      .click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".editor-toolbar")).toBeVisible();
    // Native drag events use physical coordinates; drop at the first thumbnail.
    const firstThumb = (await page
      .locator('[data-page-index="0"]')
      .boundingBox())!;
    const physical = { x: (firstThumb.x + 40) * 2, y: (firstThumb.y + 8) * 2 };
    await page.evaluate(
      ({ imagePath, physical }) => {
        const dispatch = (
          window as unknown as {
            dispatchFileDrop: (event: string, payload: unknown) => void;
          }
        ).dispatchFileDrop;
        dispatch("tauri://drag-enter", {
          paths: [imagePath, imagePath],
          position: physical,
        });
      },
      { imagePath, physical },
    );
    await expect(
      page.getByRole("heading", { name: "Add image pages", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".image-drop-before")).toHaveAttribute(
      "data-page-index",
      "0",
    );
    await page.evaluate(
      ({ imagePath, physical }) =>
        (
          window as unknown as {
            dispatchFileDrop: (event: string, payload: unknown) => void;
          }
        ).dispatchFileDrop("tauri://drag-drop", {
          paths: [imagePath, imagePath],
          position: physical,
        }),
      { imagePath, physical },
    );
    await expect(page.getByLabel("Go to page")).toHaveAttribute("max", "3");
    await expect(page.locator(".drop-overlay")).toHaveCount(0);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(page.getByLabel("Go to page")).toHaveAttribute("max", "1");
    await page.getByRole("button", { name: "Redo", exact: true }).click();
    await expect(page.getByLabel("Go to page")).toHaveAttribute("max", "3");
    nextSave = path.join(temporary, "dropped-image-pages.pdf");
    await page.getByRole("button", { name: "Save as", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Saved and verified");
    const dropped = (await nativeRequest({
      operation: "file_info",
      input: nextSave,
    })) as { page_count: number };
    expect(dropped.page_count).toBe(3);
    await page.screenshot({ path: "artifacts/dropped-image-pages.png" });
    // Image drops also recover a workspace after its last page was deleted.
    await page.getByRole("button", { name: "Page 1", exact: true }).focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Delete");
    await expect(page.getByLabel("Go to page")).toHaveAttribute("max", "0");
    await page.evaluate(
      (imagePath) =>
        (
          window as unknown as {
            dispatchFileDrop: (event: string, payload: unknown) => void;
          }
        ).dispatchFileDrop("tauri://drag-drop", {
          paths: [imagePath],
          position: { x: 1400, y: 700 },
        }),
      imagePath,
    );
    await expect(page.getByLabel("Go to page")).toHaveAttribute("max", "1");
    await expect(page.getByLabel("Go to page")).toHaveValue("1");
    await expect(page.locator(".viewer-page .pdf-image > img")).toBeVisible();

    // Large-format pages still fit below the manual 10% zoom minimum.
    const largeFormat = path.join(temporary, "large-format.pdf");
    await writeFile(
      largeFormat,
      pdf([
        {
          title: "Large format",
          subtitle: "Automatic fitting",
          width: 12000,
          height: 14400,
        },
      ]),
    );
    nextOpen = largeFormat;
    await page.setViewportSize({ width: 1320, height: 860 });
    await page.getByRole("button", { name: "Open PDF", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "large-format.pdf", exact: true }),
    ).toBeVisible();
    await selectValue(page, "Reading layout", "single-continuous");
    await page.getByRole("button", { name: "Fit width", exact: true }).click();
    await expect(page.getByTitle("Actual size", { exact: true })).toHaveText(
      "7%",
    );
    await page.getByRole("button", { name: "Fit page", exact: true }).click();
    await expect(page.getByTitle("Actual size", { exact: true })).toHaveText(
      "5%",
    );
    await expect(page.locator(".viewer-page .pdf-image > img")).toBeVisible();
  } finally {
    bridge.kill();
    await rm(temporary, { recursive: true, force: true });
  }
});
