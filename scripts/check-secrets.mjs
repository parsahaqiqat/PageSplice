import { spawnSync } from "node:child_process";

const credentialPatterns = [
  "dsp_[A-Za-z0-9]{24,}",
  "sk-(proj-)?[A-Za-z0-9_-]{24,}",
  "(gh[pousr]_[A-Za-z0-9]{24,}|github_pat_[A-Za-z0-9_]{24,})",
  "AIza[A-Za-z0-9_-]{35}",
  "-----BEGIN ([A-Z0-9 ]+ )?PRIVATE KEY-----",
];

function gitFiles(args, allowNoMatches = false) {
  const result = spawnSync("git", args, {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (allowNoMatches && result.status === 1) return [];
  if (result.status !== 0) {
    throw new Error(
      "Credential scan requires a readable Git checkout and index.",
    );
  }
  return result.stdout.split("\0").filter(Boolean);
}

const localFiles = gitFiles(["ls-files", "--cached", "-z"]).filter((file) =>
  /(?:^|\/)\.env(?:\.|$)|\.(?:pem|key|p12|pfx)$/i.test(file),
);
const scanArgs = [
  "--text",
  "--files-with-matches",
  "--null",
  "--extended-regexp",
  ...credentialPatterns.flatMap((pattern) => ["-e", pattern]),
  "--",
];
const results = new Set([
  ...localFiles,
  ...gitFiles(["grep", "--cached", ...scanArgs], true),
  ...gitFiles(["grep", ...scanArgs], true),
]);

if (results.size > 0) {
  const redact = new RegExp(credentialPatterns.join("|"), "g");
  console.error("Potential credentials or private files in Git:");
  for (const file of results) console.error(file.replace(redact, "[redacted]"));
  process.exitCode = 1;
} else {
  console.log(
    "No credential patterns or private config files found in tracked files.",
  );
}
