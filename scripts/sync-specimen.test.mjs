import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { syncSpecimen, validateSnapshot } from "./sync-specimen.mjs";

const token = "unit-test-secret";
const css = ":root { --color-bg: #fff; --color-text: #16171b; }";
const response = (url) =>
  new Response(url.endsWith(".css") ? css : '{"color":{"$value":"#fff"}}', {
    headers: {
      "content-type": url.endsWith(".css")
        ? "text/css"
        : "application/design-tokens+json",
      etag: '"version-1"',
      "x-content-version": "1",
    },
  });
async function fixture(fn) {
  const directory = await mkdtemp(path.join(tmpdir(), "pagesplice-tokens-"));
  const options = { token, brand: "chartaab", directory, fetcher: response };
  try {
    await fn(options);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
test("validates token CSS and rejects unsafe or malformed exports", () => {
  validateSnapshot("tokens.css", css, "text/css");
  for (const value of [
    "",
    ":root {",
    '@import "https://evil.test";',
    ":root { background: red; }",
    ":root { --bad: url(https://evil.test); }",
    ":root { --safe: white; } /*# sourceMappingURL=file:///private/map */",
  ])
    assert.throws(() => validateSnapshot("tokens.css", value, "text/css"));
  assert.throws(() => validateSnapshot("tokens.css", css, "text/html"));
  assert.throws(() =>
    validateSnapshot("tokens.json", "{}", "application/json"),
  );
});
test("200 snapshots are deterministic, hashed and credential-free", () =>
  fixture(async (options) => {
    const first = await syncSpecimen(options);
    const second = await syncSpecimen(options);
    assert.deepEqual(first, second);
    assert.equal(first.files["tokens.css"].sha256.length, 64);
    assert.ok(
      !(
        await readFile(
          path.join(options.directory, "token-manifest.json"),
          "utf8",
        )
      ).includes(token),
    );
  }));
test("304 keeps verified cached snapshots and sends endpoint-specific ETags", () =>
  fixture(async (options) => {
    await syncSpecimen(options);
    await syncSpecimen({
      ...options,
      fetcher: (_url, init) => {
        assert.equal(init.headers["If-None-Match"], '"version-1"');
        return new Response(null, { status: 304 });
      },
    });
    assert.equal(
      await readFile(path.join(options.directory, "tokens.css"), "utf8"),
      css,
    );
  }));
test("missing cached file does not send a stale ETag or accept 304", () =>
  fixture(async (options) => {
    await syncSpecimen(options);
    await unlink(path.join(options.directory, "tokens.css"));
    await assert.rejects(
      syncSpecimen({
        ...options,
        fetcher: (_url, init) => {
          assert.equal(init.headers["If-None-Match"], undefined);
          return new Response(null, { status: 304 });
        },
      }),
      /without a verified/,
    );
  }));
for (const status of [401, 403, 429, 500])
  test(`HTTP ${status} retains known-good snapshots`, () =>
    fixture(async (options) => {
      await syncSpecimen(options);
      await assert.rejects(
        syncSpecimen({
          ...options,
          fetcher: () => new Response("private server text", { status }),
        }),
        new RegExp(`HTTP ${status}`),
      );
      assert.equal(
        await readFile(path.join(options.directory, "tokens.css"), "utf8"),
        css,
      );
    }));
test("network errors do not expose credentials or replace a snapshot", () =>
  fixture(async (options) => {
    await syncSpecimen(options);
    await assert.rejects(
      syncSpecimen({
        ...options,
        fetcher: () => {
          throw new Error(token);
        },
      }),
      (error) => !error.message.includes(token),
    );
    assert.equal(
      await readFile(path.join(options.directory, "tokens.css"), "utf8"),
      css,
    );
  }));
test("both formats validate before replacing either snapshot", () =>
  fixture(async (options) => {
    await syncSpecimen(options);
    await assert.rejects(
      syncSpecimen({
        ...options,
        fetcher: (url) =>
          url.endsWith(".css")
            ? new Response(":root { --new: red; }", {
                headers: { "content-type": "text/css" },
              })
            : new Response("<html>Error</html>", {
                headers: { "content-type": "text/html" },
              }),
      }),
    );
    assert.equal(
      await readFile(path.join(options.directory, "tokens.css"), "utf8"),
      css,
    );
  }));
