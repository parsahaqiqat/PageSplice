# Security policy (development)

Do not put API tokens, PDF passwords or document contents in issue reports.
The app and its builds use bundled design assets. The frontend does not load
local environment files or expose user-defined build environment variables.
Run `pnpm check:secrets` from a Git checkout before pushing. The check covers the
Git index and tracked working files, including common credential patterns and
private configuration filenames. GitHub Actions runs it before packaging.

The app uses local immutable source snapshots, source fingerprint verification,
strict output extensions, symlink-output rejection and no-clobber saves by default.
Tauri exposes typed PDF commands and native dialogs; there is no shell or generic
filesystem plugin permission and no remote content in the application webview.

Untrusted PDF parsing currently happens on a dedicated thread, not inside a
process sandbox. A native parser bug may crash the application. Keep PDFium
updated and validate untrusted corpora before production. A public vulnerability
reporting address and response process must be established before public release.

## Optional AI chat

Ask PDF is an explicit network feature. No document is uploaded when a PDF opens,
when the sidebar opens, or when a key is saved. Load models sends credentials only;
Send shares a freshly composed PDF snapshot and up to twelve recent conversation
messages with the selected provider. The snapshot includes current edits and is
created in native memory without a temporary decrypted file. Extraction permissions,
source fingerprints, 100-page and 12 MiB limits are checked before upload.

OpenAI Responses, Anthropic Messages, Gemini GenerateContent, and OpenAI-compatible
Chat Completions use explicitly configured base URLs, with redirects disabled.
Remote URLs require HTTPS; plain HTTP is permitted only for loopback local servers.
URLs cannot include credentials, queries, or fragments. Credentials are scoped by
provider and a SHA-256 hash of the full normalized URL (including its path), so a
changed endpoint never inherits the official provider's key. Nonsecret base URLs
are atomically persisted in the native app config; keys stay in the credential vault. Keys are sensitive HTTP headers, never URL query
parameters. Provider errors are mapped to local messages without forwarding raw
bodies. Requests have timeouts, bounded streams, a three-request concurrency limit,
and cancellation on Stop, document switch, sidebar close, or key change. The server
may continue processing after a local cancellation.

Remembered credentials are stored with macOS Keychain, Windows Credential Manager,
or the Linux Secret Service. There is no plaintext fallback. Session-only keys live
in zeroizing native buffers; entry fields are cleared after submission. Saving a
session key works without an available vault and leaves any old saved key intact.
Remove key clears the current session and attempts to delete the saved entry,
reporting a locked/unavailable vault. Keys are never returned by status/model/chat
commands or written to localStorage. Only provider/model preferences and nonsecret base URLs are persisted.
Chat text is held in memory per document and released on document close. TLS and
credential-store initialization are lazy so local PDF use does not require them.

OpenAI requests set `store: false`; this does not override provider retention or
billing policies. No remote Files API objects are created. PDF content is treated
as untrusted reference material. Models receive four bounded read-only PDF tools: metadata, page text, phrase
search, and page images. They operate exclusively on the frozen snapshot from the
current Send. The model cannot choose paths, document IDs, or URLs, open other
files, edit documents, run code, or access keys. Up to four tool calls per round,
twelve per answer, five API rounds, and 180 seconds total are allowed. Both raw
snapshot creation and reading are denied to generic webview PDF requests. Answer Markdown rejects raw HTML, remote images, and external navigation.
Page references are model-generated and should be checked against the document.

Protocol tests use loopback mock servers and dummy tokens. Real API calls and
cross-platform credential vault behavior require provider/user acceptance testing.
