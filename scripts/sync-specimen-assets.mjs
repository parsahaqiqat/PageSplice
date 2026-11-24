import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const manifest = JSON.parse(
  await readFile("design/asset-manifest.json", "utf8"),
);
const token = process.env.SPECIMEN_API_TOKEN ?? process.env.API_KEY;
if (!token) throw new Error("Set SPECIMEN_API_TOKEN");
const base = new URL(
  process.env.SPECIMEN_BASE_URL ?? "https://specimen.ariaashrafi.com/api/v1",
);
if (base.protocol !== "https:") throw new Error("Asset sync requires HTTPS");
await mkdir("apps/desktop/public", { recursive: true });
for (const asset of manifest.assets) {
  if (
    !/^[a-z0-9.-]+$/.test(asset.file) ||
    !asset.source.startsWith(`/api/v1/brands/${manifest.brand}/assets/`)
  )
    throw new Error("Invalid asset manifest path");
  const response = await fetch(new URL(asset.source, base.origin), {
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": "PageSplice/0.1.0",
    },
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok)
    throw new Error(`Asset download failed: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== asset.sha256)
    throw new Error(`Asset checksum mismatch: ${asset.file}`);
  await writeFile(`apps/desktop/public/${asset.file}`, bytes);
  console.log(`Verified ${asset.file}, version ${asset.version}`);
}
