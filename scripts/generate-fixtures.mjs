import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { pdf } from "./pdf-fixture.mjs";

const root = path.resolve(import.meta.dirname, "..");
await mkdir(path.join(root, "tests/fixtures"), { recursive: true });
await mkdir(path.join(root, "apps/desktop/src-tauri/resources/examples"), {
  recursive: true,
});
const sample = pdf([
  {
    title: "Good things. In good order.",
    subtitle: "Welcome to your PageSplice workspace.",
  },
  {
    title: "A fresh arrangement.",
    subtitle: "Copy, move and combine your pages.",
  },
  {
    title: "Room for a new idea.",
    subtitle: "Export your embedded text as Markdown.",
  },
  {
    title: "Every page has a place.",
    subtitle: "Try moving this page to the beginning.",
    width: 595,
    height: 842,
  },
  {
    title: "Make it yours.",
    subtitle: "Save a new PDF and keep your original.",
  },
]);
await writeFile(
  path.join(
    root,
    "apps/desktop/src-tauri/resources/examples/Getting started.pdf",
  ),
  sample,
);
await writeFile(
  path.join(root, "tests/fixtures/A.pdf"),
  pdf([
    { title: "A1", subtitle: "First source page" },
    { title: "A2", subtitle: "Second source page", width: 595, height: 842 },
    { title: "A3", subtitle: "Third source page" },
  ]),
);
await writeFile(
  path.join(root, "tests/fixtures/B.pdf"),
  pdf([
    { title: "B1", subtitle: "Destination one" },
    { title: "B2", subtitle: "Destination two" },
  ]),
);
console.log("Generated deterministic sample and mixed-size native fixtures.");
