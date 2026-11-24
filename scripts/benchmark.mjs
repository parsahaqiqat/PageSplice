import { mkdir, writeFile, mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { pdf } from "./pdf-fixture.mjs";
const temporary = await mkdtemp(path.join(tmpdir(), "pagesplice-benchmark-"));
try {
  const input = path.join(temporary, "1000-pages.pdf");
  await writeFile(
    input,
    pdf(
      Array.from({ length: 1000 }, (_, i) => ({
        title: `Document page ${i + 1}`,
        subtitle: "Synthetic English text and vector graphics",
        width: i % 7 === 0 ? 595 : 612,
        height: i % 7 === 0 ? 842 : 792,
      })),
    ),
  );
  const binary = path.resolve(
    `target/release/examples/benchmark${process.platform === "win32" ? ".exe" : ""}`,
  );
  const run = spawnSync(binary, [input, temporary], {
    encoding: "utf8",
    timeout: 120000,
    env: {
      ...process.env,
      PAGESPLICE_PDFIUM_PATH: path.resolve(
        "apps/desktop/src-tauri/resources/pdfium",
      ),
    },
  });
  if (run.status !== 0)
    throw new Error(run.stderr || "Native benchmark failed");
  const result = JSON.parse(run.stdout);
  const cli = path.resolve(
    `target/release/pagesplice${process.platform === "win32" ? ".exe" : ""}`,
  );
  const started = performance.now();
  const convert = spawnSync(
    cli,
    ["to-md", input, "-o", path.join(temporary, "cli.md"), "--json"],
    {
      encoding: "utf8",
      timeout: 120000,
      env: {
        ...process.env,
        PAGESPLICE_PDFIUM_PATH: path.resolve(
          "apps/desktop/src-tauri/resources/pdfium",
        ),
      },
    },
  );
  if (convert.status !== 0) throw new Error(convert.stderr || convert.stdout);
  result.cli_markdown_wall_ms = performance.now() - started;
  result.cli_markdown_engine_ms = JSON.parse(convert.stdout).duration_ms;
  const markdownInput = path.join(temporary, "print.md");
  await writeFile(
    markdownInput,
    "# Print benchmark\n\n" +
      Array.from(
        { length: 1000 },
        (_, i) =>
          `## Section ${i + 1}\n\nReadable English paragraphs with **clear emphasis**, stable spacing and local PDF generation. No external assets or browser runtime.\n\n`,
      ).join(""),
  );
  const printStarted = performance.now();
  const printed = spawnSync(
    cli,
    [
      "from-md",
      markdownInput,
      "-o",
      path.join(temporary, "print.pdf"),
      "--json",
    ],
    {
      encoding: "utf8",
      timeout: 120000,
      env: {
        ...process.env,
        PAGESPLICE_PDFIUM_PATH: path.resolve(
          "apps/desktop/src-tauri/resources/pdfium",
        ),
      },
    },
  );
  if (printed.status !== 0) throw new Error(printed.stderr || printed.stdout);
  const printReport = JSON.parse(printed.stdout);
  result.markdown_to_pdf = {
    input_sections: 1000,
    input_bytes: Buffer.byteLength(await readFile(markdownInput)),
    page_count: printReport.page_count,
    output_bytes: printReport.output_bytes,
    engine_ms: printReport.duration_ms,
    cli_wall_ms: performance.now() - printStarted,
    theme: printReport.theme,
  };
  await mkdir("artifacts", { recursive: true });
  await writeFile(
    "artifacts/performance.json",
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(JSON.stringify(result, null, 2));
} finally {
  await rm(temporary, { recursive: true, force: true });
}
