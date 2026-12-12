import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  expectedDownloads,
  verifyReleaseAssets,
} from "./verify-release-assets.mjs";

test("release publication requires every OS/CPU installer and matching checksums", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pagesplice-release-"));
  try {
    for (const name of expectedDownloads("1.0.0")) {
      const bytes = Buffer.from(`fixture ${name}`);
      await writeFile(path.join(root, name), bytes);
      await writeFile(
        path.join(root, `${name}.sha256`),
        `${createHash("sha256").update(bytes).digest("hex")}  ${name}\n`,
      );
    }
    assert.equal((await verifyReleaseAssets(root, "1.0.0")).length, 34);
    const installer = "PageSplice-1.0.0-windows-arm64.setup.exe";
    await writeFile(path.join(root, installer), "corrupt");
    await assert.rejects(
      verifyReleaseAssets(root, "1.0.0"),
      /Checksum mismatch/,
    );
    await rm(path.join(root, installer));
    await assert.rejects(
      verifyReleaseAssets(root, "1.0.0"),
      /Missing release asset/,
    );
    await writeFile(path.join(root, installer), `fixture ${installer}`);
    await mkdir(path.join(root, "duplicate"));
    await writeFile(path.join(root, "duplicate", installer), "duplicate");
    await assert.rejects(
      verifyReleaseAssets(root, "1.0.0"),
      /Duplicate release asset/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
