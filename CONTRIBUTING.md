# Contributing

Read the specification, `docs/IMPLEMENTATION_PLAN.md` and `docs/architecture.md`.
Keep document semantics in Rust and use the shared service from all interfaces.
Follow the [source setup guide](docs/getting-started.md), then run the
[repository checks](README.md#verify).
Do not claim platform support based only on compilation. Record native validation
evidence in `docs/VALIDATION.md`.

Never add credentials, private PDFs, unknown native binaries or optional ML models
to source control. Add redistributable deterministic fixtures with real provenance.
Document behavior changes, conversion limits and fidelity tradeoffs.
