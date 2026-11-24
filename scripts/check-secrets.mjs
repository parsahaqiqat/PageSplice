import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
const ignored = new Set([
  ".git",
  ".cache",
  "node_modules",
  "target",
  "artifacts",
  "native",
  "test-results",
  "playwright-report",
]);
const failures = [];
async function visit(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (
      ignored.has(entry.name) ||
      (entry.name.startsWith(".env") && entry.name !== ".env.example")
    )
      continue;
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await visit(file);
      continue;
    }
    if (!/\.(?:md|mjs|ts|tsx|json|yaml|yml|toml|css|html|rs)$/.test(file))
      continue;
    const text = await readFile(file, "utf8");
    if (/dsp_[a-zA-Z0-9]{24,}|sk-(?:proj-)?[a-zA-Z0-9_-]{24,}/.test(text))
      failures.push(file);
  }
}
await visit(".");
if (failures.length) {
  console.error(`Potential secrets in: ${failures.join(", ")}`);
  process.exitCode = 1;
} else
  console.log(
    "No credential patterns found in project sources or bundled assets.",
  );
