import { createHash } from "node:crypto";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

export function expectedDownloads(version) {
  if (!/^\d+\.\d+\.\d+$/.test(version))
    throw new Error("Invalid release version");
  const names = [`pagesplice-skill-${version}.zip`];
  for (const os of ["macos", "linux", "windows"]) {
    for (const arch of ["arm64", "x64"]) {
      const target = `${os}-${arch}`;
      names.push(
        `pagesplice-${version}-${target}.${os === "windows" ? "zip" : "tar.gz"}`,
      );
      for (const extension of os === "macos"
        ? ["dmg"]
        : os === "linux"
          ? ["deb", "AppImage"]
          : ["msi", "setup.exe"])
        names.push(`PageSplice-${version}-${target}.${extension}`);
    }
  }
  return names;
}

export async function verifyReleaseAssets(directory, version) {
  const files = new Map();
  async function visit(folder) {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) await visit(file);
      else if (entry.isFile()) {
        if (files.has(entry.name))
          throw new Error(`Duplicate release asset: ${entry.name}`);
        files.set(entry.name, file);
      } else throw new Error(`Unsupported release entry: ${file}`);
    }
  }
  await visit(directory);
  const downloads = expectedDownloads(version);
  const expected = downloads.flatMap((name) => [name, `${name}.sha256`]);
  for (const name of expected)
    if (!files.has(name)) throw new Error(`Missing release asset: ${name}`);
  for (const name of files.keys())
    if (!expected.includes(name))
      throw new Error(`Unexpected release asset: ${name}`);
  for (const name of downloads) {
    const file = files.get(name);
    if (!(await stat(file)).size)
      throw new Error(`Empty release asset: ${name}`);
    const digest = createHash("sha256")
      .update(await readFile(file))
      .digest("hex");
    const checksum = await readFile(files.get(`${name}.sha256`), "utf8");
    if (checksum.trim() !== `${digest}  ${name}`)
      throw new Error(`Checksum mismatch: ${name}`);
  }
  return [...files.values()].sort();
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const { version } = JSON.parse(await readFile("package.json", "utf8"));
  const files = await verifyReleaseAssets(
    process.argv[2] ?? "release-assets",
    version,
  );
  console.log(
    `Verified ${files.length} assets: all six targets, CLI packages, skill, and checksums.`,
  );
}
