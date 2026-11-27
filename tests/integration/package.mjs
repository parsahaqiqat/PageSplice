import assert from "node:assert/strict";
import {
  access,
  mkdtemp,
  readFile,
  readdir,
  rm,
  mkdir,
  writeFile,
  readlink,
  stat,
  realpath,
} from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import path from "node:path";
import os from "node:os";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
const windows = process.platform === "win32";
const platforms = {
  "darwin-arm64": "macos-arm64",
  "darwin-x64": "macos-x64",
  "linux-x64": "linux-x64",
  "linux-arm64": "linux-arm64",
  "win32-x64": "windows-x64",
  "win32-arm64": "windows-arm64",
};
const platform = platforms[`${process.platform}-${process.arch}`];
if (!platform) throw new Error("Unsupported package test host");
const folder = path.resolve(`artifacts/pagesplice-${version}-${platform}`);
const archive = `${folder}${windows ? ".zip" : ".tar.gz"}`;
const temp = await mkdtemp(path.join(os.tmpdir(), "pagesplice package "));
function run(command, args, cwd, expected = 0, overrides = {}) {
  const env = { ...process.env, ...overrides };
  delete env.PAGESPLICE_PDFIUM_PATH;
  const result = spawnSync(command, args, { cwd, env, encoding: "utf8" });
  assert.equal(
    result.status,
    expected,
    `${command}: ${result.stderr}\n${result.stdout}`,
  );
  return result.stdout;
}
const normalize = (value) =>
  windows ? value.replace(/^\\\\\?\\/, "").toLowerCase() : value;
function installAt(script, prefix, cwd, expected = 0) {
  return windows
    ? run(
        "powershell.exe",
        ["-NoProfile", "-File", script, "-Prefix", prefix],
        cwd,
        expected === 0 ? 0 : 1,
      )
    : run("sh", [script, "--prefix", prefix], cwd, expected);
}
async function verify(folder) {
  for (const line of (await readFile(path.join(folder, "SHA256SUMS"), "utf8"))
    .trim()
    .split("\n")) {
    const [hash, filename] = line.split("  ");
    assert.equal(
      createHash("sha256")
        .update(await readFile(path.join(folder, filename)))
        .digest("hex"),
      hash,
      filename,
    );
  }
}
try {
  assert.equal(
    createHash("sha256")
      .update(await readFile(archive))
      .digest("hex"),
    (await readFile(`${archive}.sha256`, "utf8")).split("  ")[0],
  );
  run(windows ? "tar.exe" : "tar", ["-xf", archive, "-C", temp], temp);
  const extracted = path.join(temp, path.basename(folder));
  await verify(extracted);
  for (const filename of [
    "README.md",
    "install.sh",
    "uninstall.sh",
    "install.ps1",
    "uninstall.ps1",
    "mcp.example.json",
    "skills/pagesplice/SKILL.md",
    "docs/cli.md",
    "docs/mcp.md",
    "docs/agents.md",
    "LICENSE-MIT",
    "LICENSE-APACHE",
    "LICENSE-PDFIUM",
    "THIRD_PARTY_NOTICES.md",
    "skills/pagesplice/LICENSE-MIT",
    "skills/pagesplice/LICENSE-APACHE",
    "pagesplice-skill.zip",
    "skills/pagesplice/agents/openai.yaml",
    "skills/pagesplice/references/mcp.md",
  ])
    assert.ok((await stat(path.join(extracted, filename))).isFile());
  const prefix = path.join(temp, "user prefix with spaces");
  const install = path.join(extracted, windows ? "install.ps1" : "install.sh");
  if (!windows) run("sh", [install, "--help"], temp);
  installAt(install, prefix, temp);
  const command = windows
    ? path.join(prefix, `share/pagesplice/${version}/pagesplice.exe`)
    : path.join(prefix, "bin/pagesplice");
  if (windows) {
    const shim = path.join(prefix, "bin/pagesplice.cmd");
    assert.match(await readFile(shim, "utf8"), /PageSplice managed command/);
    const smoke = path.join(temp, "check-command.ps1");
    await writeFile(
      smoke,
      `& '${shim.replaceAll("'", "''")}' doctor --json\nexit $LASTEXITCODE\n`,
    );
    run("powershell.exe", ["-NoProfile", "-File", smoke], temp);
  } else
    assert.ok(
      (await readlink(command)).endsWith(
        `/share/pagesplice/${version}/pagesplice`,
      ),
    );
  const info = JSON.parse(run(command, ["doctor", "--json"], temp));
  assert.ok(
    normalize(info.pdfium_path).startsWith(normalize(await realpath(prefix))),
    "the installed CLI must use its own library",
  );
  const input = path.join(temp, "agent notes.md");
  await writeFile(
    input,
    "# A clear handoff\n\nThis package converts without developer tools.\n",
  );
  assert.match(run(command, ["convert", input], temp), /Saved PDF/);
  assert.match(
    run(
      command,
      [
        "convert",
        path.join(temp, "agent notes.pdf"),
        "-o",
        path.join(temp, "recovered.md"),
      ],
      temp,
    ),
    /Saved Markdown/,
  );
  assert.match(
    await readFile(path.join(temp, "recovered.md"), "utf8"),
    /A clear handoff/,
  );
  const pdf = path.join(temp, "agent notes.pdf");
  const open = JSON.parse(
    run(command, ["open", pdf, "--dry-run", "--json"], temp),
  );
  assert.equal(open.dry_run, true);
  const zip = path.join(extracted, "pagesplice-skill.zip");
  const zipFiles = (
    windows
      ? run("tar.exe", ["-tf", zip], temp)
      : run("unzip", ["-Z", "-1", zip], temp)
  )
    .trim()
    .split(/\r?\n/);
  assert.ok(zipFiles.includes("pagesplice/SKILL.md"));
  assert.ok(zipFiles.includes("pagesplice/LICENSE-MIT"));
  assert.ok(zipFiles.includes("pagesplice/LICENSE-APACHE"));
  assert.ok(zipFiles.includes("pagesplice/references/cli.md"));
  assert.ok(
    zipFiles.every(
      (file) => file.startsWith("pagesplice/") && !file.includes(".."),
    ),
  );
  const project = path.join(temp, "agent project");
  await mkdir(project);
  for (const client of ["chatgpt", "codex", "claude-code"]) {
    const args = ["agent", "install", client, "--project", project, "--json"];
    const installed = JSON.parse(run(command, args, temp));
    await access(path.join(installed.path, "LICENSE-MIT"));
    await access(path.join(installed.path, "LICENSE-APACHE"));
    assert.equal(
      await readFile(path.join(installed.path, "SKILL.md"), "utf8"),
      await readFile(
        path.join(extracted, "skills/pagesplice/SKILL.md"),
        "utf8",
      ),
    );
    assert.equal(JSON.parse(run(command, args, temp)).already_installed, true);
  }
  const config = JSON.parse(
    run(
      command,
      ["agent", "config", "codex", "--allow-root", project, "--json"],
      temp,
    ),
  );
  const tomlLines = config.config.trim().split("\n");
  const configuredBinary = JSON.parse(tomlLines[1].slice("command = ".length));
  const configuredArgs = JSON.parse(tomlLines[2].slice("args = ".length));
  assert.equal(normalize(configuredBinary), normalize(await realpath(command)));
  assert.deepEqual(configuredArgs.map(normalize), [
    "mcp",
    "serve",
    "--allow-root",
    normalize(await realpath(project)),
  ]);
  for (const client of ["claude", "claude-code"]) {
    const settings = JSON.parse(
      run(command, ["agent", "config", client, "--allow-root", project], temp),
    );
    assert.equal(
      normalize(settings.mcpServers.pagesplice.command),
      normalize(await realpath(command)),
    );
    assert.deepEqual(settings.mcpServers.pagesplice.args, configuredArgs);
  }
  // Exercise every MCP tool through the installed command, outside the repository.
  run(process.execPath, [path.resolve("tests/integration/mcp.mjs")], temp, 0, {
    PAGESPLICE_BINARY: command,
    PAGESPLICE_FIXTURES: path.resolve("tests/fixtures"),
  });
  for (const client of ["codex", "claude-code"])
    run(command, ["agent", "remove", client, "--project", project], temp);
  installAt(install, prefix, temp); // Upgrading/reinstalling a managed command is safe.
  await verify(path.join(prefix, `share/pagesplice/${version}`));
  const conflict = path.join(temp, "unrelated command");
  await mkdir(path.join(conflict, "bin"), { recursive: true });
  const unrelated = path.join(
    conflict,
    windows ? "bin/pagesplice.exe" : "bin/pagesplice",
  );
  await writeFile(unrelated, "unrelated user command");
  installAt(install, conflict, temp, 2);
  assert.equal(await readFile(unrelated, "utf8"), "unrelated user command");
  // Modified package contents are rejected before installation.
  await writeFile(path.join(extracted, "mcp.example.json"), "corrupt");
  const rejected = spawnSync(
    windows ? "powershell.exe" : "sh",
    windows
      ? [
          "-NoProfile",
          "-File",
          install,
          "-Prefix",
          path.join(temp, "corrupt install"),
        ]
      : [install, path.join(temp, "corrupt install")],
    { cwd: temp, encoding: "utf8" },
  );
  assert.notEqual(rejected.status, 0);
  const uninstall = path.join(
    prefix,
    `share/pagesplice/${version}/${windows ? "uninstall.ps1" : "uninstall.sh"}`,
  );
  if (windows) installAt(uninstall, prefix, temp);
  else run("sh", [uninstall, prefix], temp);
  assert.deepEqual(await readdir(path.join(prefix, "bin")), []);
  assert.match(await readFile(input, "utf8"), /A clear handoff/);
  console.log(
    "Package verified: archive/skill ZIP, checksums, install/reinstall, native engine, conversions, open preview, agent install/remove/config, all MCP tools, conflicts, corruption rejection and uninstall.",
  );
} finally {
  await rm(temp, { recursive: true, force: true });
}
