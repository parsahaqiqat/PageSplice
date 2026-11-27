import {
  cp,
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
  rename,
} from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
const artifacts = path.resolve("artifacts");
await mkdir(artifacts, { recursive: true });
const staging = await mkdtemp(path.join(artifacts, ".pagesplice-skills-"));
const archive = path.join(artifacts, `pagesplice-skill-${version}.zip`);
try {
  async function check(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) await check(path.join(directory, entry.name));
      else if (!entry.isFile())
        throw new Error(
          "Skills may contain only regular files and directories",
        );
    }
  }
  await check("skills/pagesplice");
  await cp("skills/pagesplice", path.join(staging, "pagesplice"), {
    recursive: true,
  });
  for (const license of ["LICENSE-MIT", "LICENSE-APACHE"]) {
    await copyFile(license, path.join(staging, "pagesplice", license));
  }
  const temporary = path.join(staging, "skill.zip");
  const packed =
    process.platform === "win32"
      ? spawnSync("tar.exe", ["-a", "-cf", temporary, "pagesplice"], {
          cwd: staging,
          encoding: "utf8",
        })
      : spawnSync("zip", ["-X", "-q", "-r", temporary, "pagesplice"], {
          cwd: staging,
          encoding: "utf8",
        });
  if (packed.status !== 0)
    throw new Error(
      `Could not package the skill (zip required on POSIX build hosts): ${packed.stderr}`,
    );
  await rename(temporary, archive);
  await writeFile(
    `${archive}.sha256`,
    `${createHash("sha256")
      .update(await readFile(archive))
      .digest("hex")}  ${path.basename(archive)}\n`,
  );
  console.log(
    JSON.stringify({ skill: archive, checksum: `${archive}.sha256` }, null, 2),
  );
} finally {
  await rm(staging, { recursive: true, force: true });
}
