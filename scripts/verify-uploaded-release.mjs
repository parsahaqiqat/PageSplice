import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { verifyReleaseAssets } from "./verify-release-assets.mjs";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
const release = JSON.parse(await readFile(process.argv[2], "utf8"));
assert.equal(release.tag_name, `v${version}`, "Uploaded release tag mismatch");
const files = await verifyReleaseAssets(process.argv[3], version);
assert.equal(
  release.assets.length,
  files.length,
  "Uploaded asset count mismatch",
);
for (const file of files) {
  const name = path.basename(file);
  const matches = release.assets.filter((asset) => asset.name === name);
  assert.equal(matches.length, 1, `Missing/duplicate uploaded asset: ${name}`);
  const asset = matches[0];
  assert.equal(asset.state, "uploaded", `Incomplete upload: ${name}`);
  assert.equal(
    asset.size,
    (await stat(file)).size,
    `Uploaded size mismatch: ${name}`,
  );
  const digest = createHash("sha256")
    .update(await readFile(file))
    .digest("hex");
  assert.equal(
    asset.digest,
    `sha256:${digest}`,
    `Uploaded checksum mismatch: ${name}`,
  );
}
console.log(
  `Verified all ${files.length} uploaded assets against GitHub SHA-256 digests.`,
);
