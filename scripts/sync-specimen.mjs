import { readFile, writeFile, rename, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import path from "node:path";
import postcss from "postcss";

const hash = (text) => createHash("sha256").update(text).digest("hex");
export function validateSnapshot(name, body, type) {
  if (!body.trim()) throw new Error(`Empty ${name} response`);
  if (name.endsWith(".json")) {
    if (!/application\/(?:design-tokens\+)?json/i.test(type))
      throw new Error("Expected JSON content type");
    const data = JSON.parse(body);
    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data) ||
      !Object.keys(data).length
    )
      throw new Error("Invalid token tree");
  } else {
    if (!/text\/css/i.test(type)) throw new Error("Expected CSS content type");
    const css = postcss.parse(body);
    css.walkComments((comment) => {
      if (/sourceMappingURL\s*=/i.test(comment.text))
        throw new Error("Source maps are not allowed in token snapshots");
    });
    let declarations = 0;
    css.walkAtRules((rule) => {
      if (rule.name !== "media")
        throw new Error("Only media rules are allowed in token CSS");
    });
    css.walkDecls((decl) => {
      if (
        !decl.prop.startsWith("--") ||
        /url\s*\(|expression\s*\(|javascript:/i.test(decl.value)
      )
        throw new Error("Unsafe token declaration");
      declarations++;
    });
    if (!declarations) throw new Error("No CSS custom properties found");
  }
}

export async function syncSpecimen({
  token,
  brand,
  base = "https://specimen.ariaashrafi.com/api/v1",
  directory = "design",
  fetcher = fetch,
}) {
  if (!token || !brand || !/^[a-z0-9-]+$/.test(brand))
    throw new Error("Set SPECIMEN_API_TOKEN and a valid SPECIMEN_BRAND_SLUG");
  if (new URL(base).protocol !== "https:")
    throw new Error("Specimen requires HTTPS");
  let previous = {};
  try {
    previous = JSON.parse(
      await readFile(path.join(directory, "token-manifest.json"), "utf8"),
    );
  } catch {
    /* First sync. */
  }
  const files = {};
  const responses = [];
  for (const name of ["tokens.css", "tokens.json"]) {
    let cached;
    try {
      cached = await readFile(path.join(directory, name), "utf8");
    } catch {
      /* Missing snapshots must not send an ETag. */
    }
    const entry = previous.brand === brand ? previous.files?.[name] : undefined;
    const validCache = cached && entry?.sha256 === hash(cached);
    const headers = {
      Authorization: `Bearer ${token}`,
      "User-Agent": "PageSplice/0.1.0",
      Accept: name.endsWith(".css") ? "text/css" : "application/json",
    };
    if (validCache && entry.etag) headers["If-None-Match"] = entry.etag;
    let response;
    try {
      response = await fetcher(
        `${base}/brands/${encodeURIComponent(brand)}/${name}`,
        { headers, redirect: "error", signal: AbortSignal.timeout(30000) },
      );
    } catch {
      throw new Error(
        "Specimen network request failed; the bundled snapshot was retained",
      );
    }
    if (response.status === 304) {
      if (!validCache)
        throw new Error("Received 304 without a verified local snapshot");
      files[name] = entry;
      continue;
    }
    if (!response.ok) {
      const detail =
        {
          401: "credential expired or invalid",
          403: "read permission denied",
          429: "rate limited; retry later",
        }[response.status] ?? "service unavailable";
      throw new Error(
        `Specimen HTTP ${response.status}: ${detail}; snapshot retained`,
      );
    }
    const body = await response.text();
    validateSnapshot(name, body, response.headers.get("content-type") ?? "");
    files[name] = {
      sha256: hash(body),
      etag: response.headers.get("etag"),
      content_version: response.headers.get("x-content-version"),
    };
    responses.push({ name, body });
  }
  // Validate both responses before replacing any known-good files.
  await mkdir(directory, { recursive: true });
  for (const { name, body } of responses) {
    const temp = path.join(directory, `.${name}.${process.pid}.tmp`);
    await writeFile(temp, body);
    await rename(temp, path.join(directory, name));
  }
  const manifest = { brand, source: base, files };
  const temp = path.join(directory, ".token-manifest.tmp");
  await writeFile(temp, JSON.stringify(manifest, null, 2) + "\n");
  await rename(temp, path.join(directory, "token-manifest.json"));
  return manifest;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  syncSpecimen({
    token: process.env.SPECIMEN_API_TOKEN ?? process.env.API_KEY,
    brand: process.env.SPECIMEN_BRAND_SLUG,
    base: process.env.SPECIMEN_BASE_URL,
  })
    .then((result) =>
      console.log(
        `Synced ${result.brand} tokens. No runtime credentials required.`,
      ),
    )
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
