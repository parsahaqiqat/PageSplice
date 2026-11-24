import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import {
  copyFile,
  mkdtemp,
  readFile,
  rm,
  symlink,
  realpath,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const root = await realpath(
  await mkdtemp(path.join(tmpdir(), "pagesplice-mcp-")),
);
const outside = await realpath(
  await mkdtemp(path.join(tmpdir(), "pagesplice-outside-")),
);
const binary =
  process.env.PAGESPLICE_BINARY ??
  path.resolve(
    `target/debug/pagesplice${process.platform === "win32" ? ".exe" : ""}`,
  );
for (const file of ["A.pdf", "B.pdf", "scanned.pdf"])
  await copyFile(
    path.resolve(process.env.PAGESPLICE_FIXTURES ?? "tests/fixtures", file),
    path.join(root, file),
  );
await copyFile(path.join(root, "A.pdf"), path.join(outside, "private.pdf"));
const child = spawn(binary, ["mcp", "serve", "--allow-root", root], {
  stdio: ["pipe", "pipe", "pipe"],
});
let stderr = "";
child.stderr.on("data", (chunk) => {
  stderr += chunk.toString();
});
let id = 0;
const pending = new Map();
const lines = createInterface({ input: child.stdout });
lines.on("line", (line) => {
  let value;
  try {
    value = JSON.parse(line);
  } catch {
    for (const request of pending.values())
      request.reject(new Error("Non-protocol stdout from MCP"));
    return;
  }
  const item = pending.get(value.id);
  if (item) {
    pending.delete(value.id);
    clearTimeout(item.timer);
    item.resolve(value);
  }
});
child.on("error", (error) => {
  for (const item of pending.values()) item.reject(error);
});
child.on("exit", (code) => {
  for (const item of pending.values()) {
    clearTimeout(item.timer);
    item.reject(new Error(`MCP exited ${code}: ${stderr}`));
  }
  pending.clear();
});
function rpc(method, params = {}) {
  return new Promise((resolve, reject) => {
    const requestId = ++id;
    const timer = setTimeout(() => {
      pending.delete(requestId);
      reject(new Error(`MCP timed out: ${method}: ${stderr}`));
    }, 15000);
    pending.set(requestId, { resolve, reject, timer });
    child.stdin.write(
      JSON.stringify({ jsonrpc: "2.0", id: requestId, method, params }) + "\n",
    );
  });
}
async function tool(name, args) {
  const response = await rpc("tools/call", { name, arguments: args });
  return response.result?.structuredContent ?? response;
}
try {
  const init = await rpc("initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "pagesplice-regression", version: "1" },
  });
  assert.equal(init.result.serverInfo.name, "pagesplice");
  child.stdin.write(
    JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) +
      "\n",
  );
  const list = await rpc("tools/list");
  assert.deepEqual(
    list.result.tools.map((t) => t.name).sort(),
    [
      "pdf_info",
      "pdf_delete_pages",
      "pdf_insert_pages",
      "pdf_move_pages",
      "pdf_extract_pages",
      "pdf_to_markdown",
      "markdown_to_pdf",
    ].sort(),
  );
  for (const entry of list.result.tools)
    assert.equal(entry.inputSchema.additionalProperties, false);
  const a = path.join(root, "A.pdf");
  const b = path.join(root, "B.pdf");
  assert.equal((await tool("pdf_info", { input: a })).page_count, 3);
  for (const [name, pages, before, expected] of [
    ["pdf_delete_pages", "2", undefined, ["A1", "A3"]],
    ["pdf_extract_pages", "3,1", undefined, ["A3", "A1"]],
    ["pdf_move_pages", "1", 3, ["A2", "A3", "A1"]],
  ]) {
    const output = path.join(root, `${name}.pdf`);
    const args = {
      input: a,
      output,
      pages,
      ...(before === undefined ? {} : { before }),
    };
    assert.equal(
      (await tool(name, { ...args, dry_run: true })).output_page_count,
      expected.length,
    );
    await assert.rejects(readFile(output));
    assert.equal((await tool(name, args)).output_page_count, expected.length);
    assert.equal(
      (await tool("pdf_info", { input: output })).page_count,
      expected.length,
    );
    const markdown = path.join(root, `${name}.md`);
    await tool("pdf_to_markdown", {
      input: output,
      output: markdown,
      engine: "text",
    });
    const content = await readFile(markdown, "utf8");
    for (let index = 1; index < expected.length; index++)
      assert.ok(
        content.indexOf(expected[index - 1]) < content.indexOf(expected[index]),
        name,
      );
    if (name === "pdf_delete_pages") assert.ok(!content.includes("A2"));
  }
  const output = path.join(root, "combined.pdf");
  const args = { input: b, source: a, pages: "1,3", before: 2, output };
  assert.equal(
    (await tool("pdf_insert_pages", { ...args, dry_run: true }))
      .output_page_count,
    4,
  );
  await assert.rejects(readFile(output));
  assert.equal((await tool("pdf_insert_pages", args)).output_page_count, 4);
  assert.equal((await tool("pdf_info", { input: output })).page_count, 4);
  assert.equal(
    (await tool("pdf_insert_pages", args)).error.code,
    "OUTPUT_EXISTS",
  );
  const md = path.join(root, "combined.md");
  const result = await tool("pdf_to_markdown", {
    input: output,
    output: md,
    page_markers: true,
  });
  assert.equal(result.converter, "pdf_oxide");
  assert.equal(result.page_count, 4);
  assert.equal(result.ocr_used, false);
  const markdown = await readFile(md, "utf8");
  assert.ok(markdown.indexOf("B1") < markdown.indexOf("A1"));
  assert.ok(markdown.indexOf("A1") < markdown.indexOf("A3"));
  assert.ok(markdown.indexOf("A3") < markdown.indexOf("B2"));
  const clean = path.join(root, "clean.pdf");
  assert.equal(
    (await tool("markdown_to_pdf", { input: md, output: clean, dry_run: true }))
      .dry_run,
    true,
  );
  await assert.rejects(readFile(clean));
  const printed = await tool("markdown_to_pdf", { input: md, output: clean });
  assert.equal(printed.font, "Alexandria");
  assert.ok((await tool("pdf_info", { input: clean })).page_count > 0);
  assert.equal(
    (await tool("markdown_to_pdf", { input: md, output: clean })).error.code,
    "OUTPUT_EXISTS",
  );
  assert.equal(
    (
      await tool("markdown_to_pdf", {
        input: md,
        output: path.join(outside, "forbidden.pdf"),
      })
    ).error.code,
    "PATH_DENIED",
  );
  assert.equal(
    (
      await tool("pdf_delete_pages", {
        input: a,
        pages: "0",
        output: path.join(root, "invalid.pdf"),
        dry_run: true,
      })
    ).error.code,
    "INVALID_ARGUMENT",
  );
  assert.equal(
    (await tool("pdf_info", { input: path.join(outside, "private.pdf") })).error
      .code,
    "PATH_DENIED",
  );
  assert.equal(
    (await tool("pdf_info", { input: "relative.pdf" })).error.code,
    "INVALID_ARGUMENT",
  );
  assert.equal(
    (
      await tool("pdf_to_markdown", {
        input: a,
        output: path.join(outside, "denied.md"),
      })
    ).error.code,
    "PATH_DENIED",
  );
  const scan = await tool("pdf_to_markdown", {
    input: path.join(root, "scanned.pdf"),
    output: path.join(root, "scan.md"),
  });
  assert.equal(scan.error.code, "NO_TEXT_LAYER");
  await assert.rejects(readFile(path.join(root, "scan.md")));
  const invalid = await rpc("tools/call", {
    name: "pdf_to_markdown",
    arguments: {
      input: a,
      output: path.join(root, "hack.md"),
      overwrite: true,
    },
  });
  assert.ok(
    invalid.error || invalid.result?.isError,
    "Unknown overwrite field must be rejected",
  );
  if (process.platform !== "win32") {
    await symlink(outside, path.join(root, "escape"));
    assert.equal(
      (await tool("pdf_info", { input: path.join(root, "escape/private.pdf") }))
        .error.code,
      "PATH_DENIED",
    );
  }
  console.log(
    "MCP passed: initialize, seven tools, real PDF/Markdown operations, dry run, schema rejection, roots, symlinks and no overwrite.",
  );
} finally {
  for (const item of pending.values()) clearTimeout(item.timer);
  child.stdin.end();
  lines.close();
  child.kill();
  await rm(root, { recursive: true, force: true });
  await rm(outside, { recursive: true, force: true });
}
