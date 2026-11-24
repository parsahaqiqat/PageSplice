# Test fixtures

`A.pdf`, `B.pdf` and the bundled getting-started PDF are generated deterministically
by `node scripts/generate-fixtures.mjs`. They contain original PageSplice test text,
vector rectangles, built-in Helvetica and mixed Letter/A4 geometry.

`protected.pdf` is an encrypted copy of A, generated with pypdf's RC4-128 test
encryption and the public test password **test-password**. It exists only to test
password handling, not as an encryption recommendation.

`scanned.pdf` is a blank one-page PDF generated with pypdf. It simulates a PDF with
no embedded text; a real scanned-image/layout corpus is still required before
claiming OCR or conversion fidelity.

All content is synthetic and redistributable with the project source license.

`protected-aes.pdf` uses AES-256 (security handler R6), user `test-password`, owner
`test-owner`, and permits extraction/assembly. `restricted.pdf` uses RC4-128 with
the same test credentials and permits accessibility extraction, but **not**
general copy or assembly. These pin permission-bit handling rather than relying
on the binding's R2–R4-only high-level permission helpers.
