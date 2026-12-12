# Dependency audit — 21 November 2026

## Release check — 12 December 2026

The fresh CI audit identified RUSTSEC-2026-0649, RUSTSEC-2026-0650, and
RUSTSEC-2026-0659 in serde_json 1.0.154. Updated to patched serde_json 1.0.157.
Also replaced yanked serde/serde_core/serde_derive 1.0.229 with 1.0.230 and
pin-project-lite 0.2.17 with 0.2.19. The local follow-up reports zero
vulnerability-class entries. A dedicated release validation job runs the current
RustSec and JavaScript audits before starting any installer builds. The upstream
maintenance and Linux GLib warnings below remain disclosed in release notes.

## Follow-up — 2 December 2026

The updated RustSec audit found two vulnerability-class entries in the previous
lockfile: cookie 0.18.2 (RUSTSEC-2026-0594, private-cookie nonce reuse after fork)
and url 2.5.8 (RUSTSEC-2026-0592, nested blob URL origin stack overflow). Updated
to cookie 0.18.3 and url 2.5.9, including form_urlencoded 1.2.3. The follow-up
audit reports zero vulnerability-class entries against 1,594 advisories. The
maintenance and GLib soundness warnings below remain; none were suppressed.
Registry yanked-version queries timed out, so the follow-up used
`cargo audit --no-fetch --no-yanked` after refreshing the advisory database.
`pnpm audit --audit-level=moderate` also reports no known vulnerabilities.

CI now audits the Rust lockfile on pushes and pull requests. This does not replace
the Linux release gate or the platform and native-parser checks described below.

## Previous audit

`pnpm audit` initially found four PostCSS build-time advisories. Root PostCSS and
all transitive consumers are now pinned/overridden to **8.5.33**. The audit then
reported zero known advisories, including development dependencies. Token exports
also reject `sourceMappingURL` directives and remote URL/import declarations.

`cargo-audit 0.23.0` checked Cargo.lock against RustSec database commit
`f291af9b1cc0d21dfcea1709d6b037963cef262b` (1,555 advisories). It returned zero
vulnerability-class entries, but these **informational findings remain**:

| Dependency | Finding | Scope / next action |
|---|---|---|
| chrono 0.4.45 | RUSTSEC-2026-0543, unmaintained | Transitive through PDFium bindings, PDF Oxide, rmcp/schemars. Track upstream migration; replacing an unrelated direct dependency will not remove it. |
| ttf-parser 0.25.1 | RUSTSEC-2026-0192, unmaintained | Transitive PDF Oxide font parser; track upstream replacement and font corpus checks. |
| proc-macro-error 1.0.4 | RUSTSEC-2024-0370, unmaintained | Transitive platform/build dependency; review during native platform hardening. |
| zbus_names 3.0.0 / zvariant 4.2.0 / zvariant_derive 4.2.0 | RUSTSEC-2026-0371 / 0370 / 0372, unmaintained | Linux Secret Service dependencies introduced with optional AI key storage. Track the credential-store backend migration before a Linux release. |
| glib 0.18.5 | RUSTSEC-2024-0429, VariantStrIter unsoundness | Linux-only Tauri/GTK/WebKit dependency. **Linux release gate** until a compatible fix/backport and native regression test are verified. |

The GLib tree was confirmed with
`cargo tree --workspace -i glib --target x86_64-unknown-linux-gnu`.
The upstream patched GLib line is >=0.20; blindly overriding a 0.18 dependency
with 0.20 would cross API versions throughout GTK/WebKit. No untested vendor fork,
blanket advisory suppression, or false all-platform security claim was introduced.

The raw JSON report is generated at `artifacts/cargo-audit.json`. Re-run audits
before release; they are time-sensitive and do not audit the separately staged
PDFium C++ binary, prove absence of vulnerabilities, or replace native untrusted-PDF
and clean-install testing.
