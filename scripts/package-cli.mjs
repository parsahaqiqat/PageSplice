import {
  mkdir,
  readFile,
  copyFile,
  writeFile,
  chmod,
  cp,
  readdir,
  rm,
  rename,
  mkdtemp,
} from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
const names = {
  "darwin-arm64": "macos-arm64",
  "darwin-x64": "macos-x64",
  "linux-x64": "linux-x64",
  "linux-arm64": "linux-arm64",
  "win32-x64": "windows-x64",
  "win32-arm64": "windows-arm64",
};
const targetNames = {
  "darwin-arm64": "aarch64-apple-darwin",
  "darwin-x64": "x86_64-apple-darwin",
  "linux-x64": "x86_64-unknown-linux-gnu",
  "linux-arm64": "aarch64-unknown-linux-gnu",
  "win32-x64": "x86_64-pc-windows-msvc",
  "win32-arm64": "aarch64-pc-windows-msvc",
};
const platform = `${process.platform}-${process.arch}`;
if (!names[platform]) throw new Error("Unsupported CLI packaging host");
const version = JSON.parse(await readFile("package.json", "utf8")).version;
const output = path.resolve(
  "artifacts",
  `pagesplice-${version}-${names[platform]}`,
);
const resources = "apps/desktop/src-tauri/resources/pdfium";
const provenance = JSON.parse(
  await readFile(path.join(resources, "provenance.json"), "utf8"),
);
if (provenance.target !== targetNames[platform])
  throw new Error("Staged PDFium architecture does not match this host");
const binary = process.platform === "win32" ? "pagesplice.exe" : "pagesplice";
const library =
  process.platform === "win32"
    ? "pdfium.dll"
    : process.platform === "darwin"
      ? "libpdfium.dylib"
      : "libpdfium.so";
await mkdir(path.dirname(output), { recursive: true });
const staging = await mkdtemp(
  path.join(path.dirname(output), ".pagesplice-package-"),
);
const files = [
  [`target/release/${binary}`, binary],
  [path.join(resources, library), library],
  [path.join(resources, "LICENSE"), "LICENSE-PDFIUM"],
  [path.join(resources, "provenance.json"), "pdfium-provenance.json"],
  ["LICENSE-MIT", "LICENSE-MIT"],
  ["LICENSE-APACHE", "LICENSE-APACHE"],
  ["THIRD_PARTY_NOTICES.md", "THIRD_PARTY_NOTICES.md"],
];
for (const [source, name] of files)
  await copyFile(source, path.join(staging, name));
if (process.platform !== "win32")
  await chmod(path.join(staging, binary), 0o755);
await cp("licenses", path.join(staging, "licenses"), { recursive: true });
await cp("skills/pagesplice", path.join(staging, "skills/pagesplice"), {
  recursive: true,
});
for (const license of ["LICENSE-MIT", "LICENSE-APACHE"]) {
  await copyFile(license, path.join(staging, "skills/pagesplice", license));
}
await mkdir(path.join(staging, "docs"), { recursive: true });
for (const name of ["cli.md", "conversion.md", "mcp.md", "agents.md"])
  await copyFile(path.join("docs", name), path.join(staging, "docs", name));
await copyFile(
  `artifacts/pagesplice-skill-${version}.zip`,
  path.join(staging, "pagesplice-skill.zip"),
);
for (const name of [
  "README.md",
  "install.sh",
  "uninstall.sh",
  "install.ps1",
  "uninstall.ps1",
]) {
  const content = (
    await readFile(path.join("scripts/distribution", name), "utf8")
  ).replaceAll("@VERSION@", version);
  await writeFile(path.join(staging, name), content, {
    mode: name.endsWith(".sh") ? 0o755 : 0o644,
  });
}
await writeFile(
  path.join(staging, "mcp.example.json"),
  JSON.stringify(
    {
      mcpServers: {
        pagesplice: {
          command: "pagesplice",
          args: ["mcp", "serve", "--allow-root", "/absolute/path/to/documents"],
        },
      },
    },
    null,
    2,
  ) + "\n",
);
await writeFile(
  path.join(staging, "package-info.json"),
  JSON.stringify(
    {
      schema_version: "1",
      version,
      platform: names[platform],
      binary,
      library,
      runtime_downloads: false,
    },
    null,
    2,
  ) + "\n",
);
const check = spawnSync(path.join(staging, binary), ["doctor", "--json"], {
  encoding: "utf8",
  env: { ...process.env, PAGESPLICE_PDFIUM_PATH: "" },
});
if (check.status !== 0)
  throw new Error(`Packaged CLI did not start: ${check.stderr}`);
const checksumFiles = [];
async function walk(relative) {
  for (const entry of await readdir(path.join(staging, relative), {
    withFileTypes: true,
  })) {
    const name = path.join(relative, entry.name);
    if (entry.isDirectory()) await walk(name);
    else if (entry.isFile()) checksumFiles.push(name.split(path.sep).join("/"));
    else throw new Error(`Unexpected non-file in package: ${name}`);
  }
}
await walk("");
checksumFiles.sort();
await writeFile(
  path.join(staging, "SHA256SUMS"),
  (
    await Promise.all(
      checksumFiles.map(
        async (name) =>
          `${createHash("sha256")
            .update(await readFile(path.join(staging, name)))
            .digest("hex")}  ${name}`,
      ),
    )
  ).join("\n") + "\n",
);
await rm(output, { recursive: true, force: true });
await rename(staging, output);
const archive = `${output}${process.platform === "win32" ? ".zip" : ".tar.gz"}`;
const temporaryArchive =
  process.platform === "win32" ? `${output}.tmp.zip` : `${archive}.tmp`;
const packed = spawnSync(
  process.platform === "win32" ? "tar.exe" : "tar",
  [
    ...(process.platform === "win32" ? ["-a", "-cf"] : ["-czf"]),
    temporaryArchive,
    "-C",
    path.dirname(output),
    path.basename(output),
  ],
  { encoding: "utf8" },
);
if (packed.status !== 0)
  throw new Error(`Archive creation failed: ${packed.stderr}`);
await rename(temporaryArchive, archive);
const sha256 = createHash("sha256")
  .update(await readFile(archive))
  .digest("hex");
await writeFile(`${archive}.sha256`, `${sha256}  ${path.basename(archive)}\n`);
console.log(
  JSON.stringify(
    {
      folder: output,
      archive,
      checksum: `${archive}.sha256`,
      version,
      platform: names[platform],
    },
    null,
    2,
  ),
);
