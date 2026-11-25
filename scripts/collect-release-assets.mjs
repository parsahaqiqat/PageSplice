import { createReadStream } from "node:fs";
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

const [target, tag] = process.argv.slice(2);
const supportedTargets = new Set([
  "macos-arm64",
  "macos-x64",
  "linux-arm64",
  "linux-x64",
  "windows-arm64",
  "windows-x64",
]);
if (!supportedTargets.has(target))
  throw new Error(`Unsupported release target: ${target}`);

const version = JSON.parse(await readFile("package.json", "utf8")).version;
if (tag !== `v${version}`)
  throw new Error(`Expected release tag v${version}, received ${tag}`);

const output = path.resolve("artifacts/release", target);
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const collected = [];

async function add(source, name) {
  const destination = path.join(output, name);
  await copyFile(source, destination);
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(destination)) hash.update(chunk);
  const digest = hash.digest("hex");
  await writeFile(`${destination}.sha256`, `${digest}  ${name}\n`);
  collected.push({ name, sha256: digest });
}

const cliExtension = target.startsWith("windows-") ? "zip" : "tar.gz";
const cliName = `pagesplice-${version}-${target}.${cliExtension}`;
await add(
  path.resolve("artifacts", cliName),
  cliName,
);

if (target.startsWith("macos-")) {
  const arch = target.slice("macos-".length);
  await add(
    path.resolve(`artifacts/PageSplice-${version}-macos-${arch}.dmg`),
    `PageSplice-${version}-${target}.dmg`,
  );
} else {
  const bundleRoot = path.resolve("target/release/bundle");
  const files = await listFiles(bundleRoot);
  const formats = target.startsWith("windows-")
    ? [
        ["msi", (name) => name.toLowerCase().endsWith(".msi")],
        ["setup.exe", (name) => /-setup\.exe$/i.test(name)],
      ]
    : [
        ["deb", (name) => name.toLowerCase().endsWith(".deb")],
        ["AppImage", (name) => name.toLowerCase().endsWith(".appimage")],
      ];

  for (const [format, matches] of formats) {
    const candidates = files.filter((file) => matches(path.basename(file)));
    if (candidates.length !== 1)
      throw new Error(
        `Expected one ${format} installer for ${target}; found ${candidates.length}`,
      );
    const extension = format === "setup.exe" ? "setup.exe" : format;
    const name = `PageSplice-${version}-${target}.${extension}`;
    await add(candidates[0], name);
  }
}

// Publish the portable skill once rather than repeating the same file six times.
if (target === "macos-arm64") {
  await add(
    path.resolve(`artifacts/pagesplice-skill-${version}.zip`),
    `pagesplice-skill-${version}.zip`,
  );
}

await writeFile(
  path.join(output, "release-manifest.json"),
  `${JSON.stringify({ version, tag, target, artifacts: collected }, null, 2)}\n`,
);
console.log(JSON.stringify({ target, output, artifacts: collected }, null, 2));

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await listFiles(fullPath)));
    else if (entry.isFile()) files.push(fullPath);
  }
  return files;
}
