import { readFile } from "node:fs/promises";

const tag = process.argv[2];
if (!tag?.startsWith("v"))
  throw new Error("Release tags must use the vMAJOR.MINOR.PATCH form");

const packageConfig = JSON.parse(await readFile("package.json", "utf8"));
const tauriConfig = JSON.parse(
  await readFile("apps/desktop/src-tauri/tauri.conf.json", "utf8"),
);
const cargoConfig = await readFile("Cargo.toml", "utf8");
const cargoVersion = cargoConfig.match(/^version\s*=\s*"([^"]+)"/m)?.[1];
const expected = `v${packageConfig.version}`;

if (
  tag !== expected ||
  tauriConfig.version !== packageConfig.version ||
  cargoVersion !== packageConfig.version
)
  throw new Error(
    `Tag, package, Tauri, and Cargo versions must match: tag=${tag}, package=${packageConfig.version}, Tauri=${tauriConfig.version}, Cargo=${cargoVersion}`,
  );

console.log(`Validated release version ${packageConfig.version} (${tag}).`);
