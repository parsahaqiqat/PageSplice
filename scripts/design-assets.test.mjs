import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import postcss from "postcss";

const design = new URL("../design/", import.meta.url);
const publicAssets = new URL("../apps/desktop/public/", import.meta.url);
const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));

async function verifyDigest(directory, name, digest) {
  const bytes = await readFile(new URL(name, directory));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), digest, name);
  return bytes.toString("utf8");
}

test("bundled design tokens match the manifests and include both themes", async () => {
  const { files } = await readJson(new URL("token-manifest.json", design));
  const css = await verifyDigest(
    design,
    "tokens.css",
    files["tokens.css"].sha256,
  );
  const json = await verifyDigest(
    design,
    "tokens.json",
    files["tokens.json"].sha256,
  );
  const stylesheet = postcss.parse(css);
  const themes = new Set();
  stylesheet.walkRules((rule) => themes.add(rule.selector));
  assert.ok(themes.has('[data-theme="light"]'));
  assert.ok(themes.has('[data-theme="dark"]'));
  stylesheet.walkAtRules("import", () => assert.fail("Theme must be bundled"));
  stylesheet.walkDecls((decl) =>
    assert.doesNotMatch(decl.value, /\burl\s*\(/i, decl.prop),
  );
  assert.ok(JSON.parse(json).palette);
});

test("bundled artwork matches the recorded checksums", async () => {
  const { assets } = await readJson(new URL("asset-manifest.json", design));
  assert.ok(assets.length > 0);
  for (const { file, sha256 } of assets) {
    await verifyDigest(publicAssets, file, sha256);
  }
});
