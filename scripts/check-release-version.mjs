import { appendFile, readFile } from "node:fs/promises";

const packageConfig = JSON.parse(await readFile("package.json", "utf8"));
const desktopConfig = JSON.parse(
  await readFile("apps/desktop/package.json", "utf8"),
);
const tauriConfig = JSON.parse(
  await readFile("apps/desktop/src-tauri/tauri.conf.json", "utf8"),
);
const cargoConfig = await readFile("Cargo.toml", "utf8");
const cargoVersion = cargoConfig.match(/^version\s*=\s*"([^"]+)"/m)?.[1];
const expected = `v${packageConfig.version}`;
const tag =
  process.argv[2] ??
  (process.env.GITHUB_REF_TYPE === "tag"
    ? process.env.GITHUB_REF_NAME
    : expected);

if (
  tag !== expected ||
  desktopConfig.version !== packageConfig.version ||
  tauriConfig.version !== packageConfig.version ||
  cargoVersion !== packageConfig.version
)
  throw new Error(
    `Tag, workspace, desktop, Tauri, and Cargo versions must match: tag=${tag}, workspace=${packageConfig.version}, desktop=${desktopConfig.version}, Tauri=${tauriConfig.version}, Cargo=${cargoVersion}`,
  );

console.log(`Validated release version ${packageConfig.version} (${tag}).`);
if (process.env.GITHUB_OUTPUT)
  await appendFile(process.env.GITHUB_OUTPUT, `tag=${tag}\n`);
