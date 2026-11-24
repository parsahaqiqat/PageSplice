import { readFile, writeFile, mkdir, cp, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const manifest = JSON.parse(
  await readFile(path.join(root, "design/pdfium-manifest.json"), "utf8"),
);
const targets = {
  "darwin-arm64": "aarch64-apple-darwin",
  "darwin-x64": "x86_64-apple-darwin",
  "linux-arm64": "aarch64-unknown-linux-gnu",
  "linux-x64": "x86_64-unknown-linux-gnu",
  "win32-arm64": "aarch64-pc-windows-msvc",
  "win32-x64": "x86_64-pc-windows-msvc",
};
const target =
  process.argv[2] ?? targets[`${process.platform}-${process.arch}`];
const artifact = manifest.targets[target];
if (!artifact) throw new Error(`Unsupported target: ${target}`);
const directory = path.join(root, "native/pdfium", target);
await mkdir(directory, { recursive: true });
console.log(`Staging PDFium ${manifest.version} for ${target}`);
const response = await fetch(artifact.url, {
  signal: AbortSignal.timeout(120000),
});
if (!response.ok)
  throw new Error(`PDFium download failed: HTTP ${response.status}`);
const bytes = Buffer.from(await response.arrayBuffer());
if (createHash("sha256").update(bytes).digest("hex") !== artifact.sha256)
  throw new Error("PDFium checksum mismatch");
const archive = path.join(directory, "archive.tgz");
await writeFile(archive, bytes);
const listing = execFileSync("tar", ["-tzf", archive], { encoding: "utf8" });
if (
  listing
    .split("\n")
    .some((entry) => entry.startsWith("/") || entry.split("/").includes(".."))
)
  throw new Error("Unsafe archive path");
execFileSync("tar", ["-xzf", archive, "-C", directory]);
await rm(archive);
const library = target.includes("windows")
  ? "pdfium.dll"
  : target.includes("apple")
    ? "libpdfium.dylib"
    : "libpdfium.so";
const resource = path.join(root, "apps/desktop/src-tauri/resources/pdfium");
await mkdir(resource, { recursive: true });
await cp(
  path.join(directory, target.includes("windows") ? "bin" : "lib", library),
  path.join(resource, library),
);
await cp(path.join(directory, "LICENSE"), path.join(resource, "LICENSE"));
await writeFile(
  path.join(resource, "provenance.json"),
  JSON.stringify({ version: manifest.version, target, ...artifact }, null, 2) +
    "\n",
);
console.log(`Verified archive; staged ${library} and upstream notices.`);
