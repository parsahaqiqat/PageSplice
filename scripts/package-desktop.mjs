import {
  mkdir,
  mkdtemp,
  cp,
  symlink,
  readFile,
  writeFile,
  rm,
} from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";

if (process.platform !== "darwin")
  throw new Error("Desktop DMG packaging currently requires macOS");
const { version } = JSON.parse(await readFile("package.json", "utf8"));
const app = path.resolve("target/release/bundle/macos/PageSplice.app");
function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.status !== 0)
    throw new Error(`${command}: ${result.stderr || result.stdout}`);
  return result.stdout;
}
const identifier = run("/usr/libexec/PlistBuddy", [
  "-c",
  "Print :CFBundleIdentifier",
  path.join(app, "Contents/Info.plist"),
]).trim();
if (identifier !== "local.pagesplice.development")
  throw new Error(
    "Use the publisher's signing/notarization workflow for a release identifier",
  );
// Tauri's local bundle needs its outer resource seal refreshed after packaging.
run("codesign", ["--force", "--deep", "--sign", "-", app]);
run("codesign", ["--verify", "--deep", "--strict", app]);
await mkdir("artifacts", { recursive: true });
const staging = await mkdtemp(path.resolve("artifacts/.desktop-package-"));
const dmg = path.resolve(
  `artifacts/PageSplice-${version}-macos-${process.arch}.dmg`,
);
try {
  await cp(app, path.join(staging, "PageSplice.app"), {
    recursive: true,
    verbatimSymlinks: true,
  });
  await symlink("/Applications", path.join(staging, "Applications"));
  await writeFile(
    path.join(staging, "Start here.txt"),
    `PageSplice ${version}\n\nINSTALL\nDrag PageSplice.app to Applications, then open it from there.\nSave open changes and quit an older version before replacing it.\n\nREAD AND EDIT\nOpen PDF files. Drag thumbnails to reorder; copy and paste pages between tabs.\nPinch two fingers to zoom. Search marks matches on the PDF.\nChoose Highlight, pick a colour, then select text. Save as creates a new PDF.\nSettings (Command+,) controls appearance and the default PDF reader.\nPages only hides the workspace; move the pointer to the top for controls. Esc returns.\nSettings > Default PDF view chooses which view opens with a PDF.\n\nCONVERT\nChoose PDF to Markdown or Markdown to PDF. Files stay on your device.\n\nASK PDF\nOpen a PDF, then choose Ask PDF. Add your provider key in Settings > AI providers.\nLoad models, choose a PDF/vision model, and send a question.\nEach Send shares the PDF with your chosen provider. Selected pages limits sharing.\nOpenAI, Anthropic, and Google Gemini are supported. Provider charges may apply.\n\nCLI AND AGENTS\nThe separate pagesplice-${version}-macos-${process.arch}.tar.gz package includes\nthe CLI, native engine, user-local installer, agent skill, MCP template and guide.\n\nThis is a local development build, not a notarized public release.\n`,
  );
  run("hdiutil", [
    "create",
    "-volname",
    "PageSplice",
    "-srcfolder",
    staging,
    "-ov",
    "-format",
    "UDZO",
    dmg,
  ]);
  run("hdiutil", ["verify", dmg]);
  const digest = createHash("sha256")
    .update(await readFile(dmg))
    .digest("hex");
  await writeFile(`${dmg}.sha256`, `${digest}  ${path.basename(dmg)}\n`);
  console.log(
    JSON.stringify(
      { app, dmg, checksum: `${dmg}.sha256`, signing: "local-ad-hoc" },
      null,
      2,
    ),
  );
} finally {
  await rm(staging, { recursive: true, force: true });
}
