mod agent;
mod desktop;
mod output;
use clap::{Args, Parser, Subcommand};
use pagesplice_core::{Error, Result, VERSION};
use pagesplice_pdf::{EditKind, FileEdit, Request, Service, load_pdfium, validate_output};
use serde_json::{Value, json};
use std::{fs, path::PathBuf, process::ExitCode};

#[derive(Parser)]
#[command(name="pagesplice", version=VERSION,
    about="Read, arrange and convert local PDF and Markdown files",
    long_about="PageSplice is a local PDF reader, page organizer and document converter.\nConvert PDF text to agent-readable Markdown, or typeset Markdown as a clean PDF\nwith Chartaab design tokens and Alexandria. No account, uploads or models.\n\nThe desktop app also has thumbnails, cross-file page copy/paste, drag reordering,\nundo, search and four reading layouts. Appearance is controlled in Settings.",
    arg_required_else_help=true,
    after_help="QUICK CONVERSION\n  pagesplice convert notes.md                Write notes.pdf\n  pagesplice convert report.pdf              Write report.md\n  pagesplice convert notes.md -o clean.pdf    Choose an output\n\nORGANIZE PAGES\n  pagesplice info report.pdf\n  pagesplice pages extract report.pdf --pages 1,3-5 -o selected.pdf\n  pagesplice pages move report.pdf --pages 7-9 --before 1 -o reordered.pdf\n  pagesplice pages insert report.pdf --from appendix.pdf --pages 1-2 --after 3 -o combined.pdf\n\nAGENT SETUP\n  pagesplice agent install codex              Install the Codex skill\n  pagesplice agent install chatgpt            Install for local ChatGPT Work\n  pagesplice agent install claude-code        Install the Claude Code skill\n  pagesplice agent config claude --allow-root /path   Print local MCP configuration\n\nMORE\n  pagesplice open report.pdf                 Open the desktop app\n  pagesplice doctor --json                   Check local engines\n  pagesplice mcp serve --allow-root /path     Agent tools over stdio\n\nOutputs are new files by default. Use --dry-run to preview or --overwrite to replace.\nUse --json for machine-readable results. Run <command> --help for all options.\nPDF text recovery is heuristic; OCR and images are not included.")]
struct Cli {
    /// Print one structured JSON result.
    #[arg(long, global = true)]
    json: bool,
    /// Validate and preview without creating an output.
    #[arg(long, global = true)]
    dry_run: bool,
    /// Explicitly allow replacing an output file.
    #[arg(long, global = true)]
    overwrite: bool,
    /// Acknowledge that rewriting signed PDFs invalidates their signatures.
    #[arg(long, global = true)]
    acknowledge_signatures: bool,
    /// Read a PDF password from a private UTF-8 file; never pass passwords as arguments.
    #[arg(long, global = true)]
    password_file: Option<PathBuf>,
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    /// Convert a .pdf to .md, or .md/.markdown to PDF. Output defaults beside input.
    #[command(
        after_help = "EXAMPLES\n  pagesplice convert notes.md\n  pagesplice convert report.pdf -o notes.md\n  pagesplice convert notes.md --dry-run --json\n\nFor PDF engine options use to-md; for explicit Markdown typesetting use from-md."
    )]
    Convert {
        /// Local PDF or UTF-8 Markdown file.
        input: PathBuf,
        /// Output filename; defaults to input with the new extension.
        #[arg(short = 'o', long = "out")]
        output: Option<PathBuf>,
    },
    /// Start the root-scoped local MCP tools over stdio.
    Mcp {
        #[command(subcommand)]
        command: McpCommand,
    },
    /// Install the agent skill or print MCP setup for ChatGPT, Codex and Claude.
    Agent {
        #[command(subcommand)]
        command: agent::AgentCommand,
    },
    /// Inspect native library discovery and conversion engine availability.
    Doctor,
    /// Inspect a PDF without changing it.
    Info { input: PathBuf },
    /// Launch the installed desktop application.
    Open {
        input: PathBuf,
        /// A specific desktop executable or macOS .app bundle.
        #[arg(long)]
        app: Option<PathBuf>,
    },
    /// Organize pages; all public page numbers are one-based.
    Pages {
        #[command(subcommand)]
        command: PageCommand,
    },
    /// Export structured UTF-8 Markdown with source/page references (no OCR).
    ToMd {
        input: PathBuf,
        #[arg(short = 'o', long = "out")]
        output: PathBuf,
        #[arg(long,default_value="fast",value_parser=["fast","text","accurate"])]
        engine: String,
        #[arg(long,default_value="never",value_parser=["never","auto","always"])]
        ocr: String,
        #[arg(long, default_value_t = true, num_args = 0..=1, default_missing_value = "true")]
        page_markers: bool,
    },
    /// Typeset Markdown as a clean PDF using Chartaab tokens and Alexandria.
    FromMd {
        input: PathBuf,
        #[arg(short = 'o', long = "out")]
        output: PathBuf,
    },
}

#[derive(Args)]
struct PageArgs {
    input: PathBuf,
    #[arg(long)]
    pages: String,
    #[arg(short = 'o', long = "out")]
    output: PathBuf,
}

#[derive(Args)]
#[group(required = true, multiple = false)]
struct Destination {
    /// One-based insertion boundary. For move, relative to the sequence AFTER removal.
    #[arg(long)]
    before: Option<usize>,
    /// Boundary after page N; --after 0 means the beginning. Move uses remaining pages.
    #[arg(long)]
    after: Option<usize>,
}

#[derive(Subcommand)]
enum McpCommand {
    Serve {
        /// Explicit permitted directories; repeat to allow multiple roots.
        #[arg(long = "allow-root", required = true)]
        roots: Vec<PathBuf>,
    },
}

#[derive(Subcommand)]
enum PageCommand {
    Delete {
        #[command(flatten)]
        args: PageArgs,
    },
    Extract {
        #[command(flatten)]
        args: PageArgs,
    },
    Move {
        #[command(flatten)]
        args: PageArgs,
        #[command(flatten)]
        destination: Destination,
    },
    Insert {
        #[command(flatten)]
        args: PageArgs,
        #[arg(long = "from")]
        source: PathBuf,
        #[command(flatten)]
        destination: Destination,
    },
}

fn password(cli: &Cli) -> Result<Option<String>> {
    cli.password_file
        .as_ref()
        .map(|path| {
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                if fs::metadata(path)
                    .map_err(|e| Error::new("READ_ERROR", e.to_string(), 3))?
                    .permissions()
                    .mode()
                    & 0o077
                    != 0
                {
                    return Err(Error::argument("Password file must be private (chmod 600)"));
                }
            }
            let text =
                fs::read_to_string(path).map_err(|e| Error::new("READ_ERROR", e.to_string(), 3))?;
            Ok(text.trim_end_matches(['\r', '\n']).to_owned())
        })
        .transpose()
}

fn run(cli: &Cli) -> Result<Value> {
    if let Command::Agent { command } = &cli.command {
        return agent::run(command, cli.dry_run, cli.overwrite);
    }
    // Normalize the quick command before creating the single native engine owner.
    if let Command::Convert { input, output } = &cli.command {
        let extension = input
            .extension()
            .and_then(|ext| ext.to_str())
            .unwrap_or_default()
            .to_ascii_lowercase();
        let command = match extension.as_str() {
            "pdf" => Command::ToMd {
                input: input.clone(),
                output: output.clone().unwrap_or_else(|| input.with_extension("md")),
                engine: "fast".into(),
                ocr: "never".into(),
                page_markers: true,
            },
            "md" | "markdown" => Command::FromMd {
                input: input.clone(),
                output: output
                    .clone()
                    .unwrap_or_else(|| input.with_extension("pdf")),
            },
            _ => {
                return Err(Error::argument(
                    "Choose a .pdf, .md or .markdown input file",
                ));
            }
        };
        return run(&Cli {
            json: cli.json,
            dry_run: cli.dry_run,
            overwrite: cli.overwrite,
            acknowledge_signatures: cli.acknowledge_signatures,
            password_file: cli.password_file.clone(),
            command,
        });
    }
    if let Command::Open { input, app } = &cli.command {
        return desktop::open(input, app.as_deref(), cli.dry_run);
    }
    let (pdfium, path) = load_pdfium(None)?;
    let mut service = Service::new(&pdfium, path);
    let password = password(cli)?;
    match &cli.command {
        Command::Doctor => {
            let mut result = service.dispatch(Request::Doctor)?;
            result["agent_skill_version"] = json!(VERSION);
            result["agent_clients"] = json!(["chatgpt", "codex", "claude", "claude-code"]);
            Ok(result)
        }
        Command::FromMd { input, output } => {
            service.markdown_to_pdf(input, output, cli.overwrite, cli.dry_run)
        }
        Command::Info { input } => {
            let id = service.open(input, password.as_deref())?;
            let view = service.view(id)?;
            Ok(
                json!({"schema_version":"1","ok":true,"operation":"info","input":input,"page_count":service.workspace(id)?.pages.len(),"encrypted":view["encrypted"],"signed":view["signed"],"can_assemble":view["can_edit"],"can_extract_text":view["can_extract"],"pages":view["pages"]}),
            )
        }
        Command::ToMd {
            input,
            output,
            engine,
            ocr,
            page_markers,
        } => {
            if engine == "accurate" {
                return Err(Error::new(
                    "ENGINE_UNAVAILABLE",
                    "The optional Docling/OCR adapter is not bundled. Use --engine fast for PDF Oxide Markdown or --engine text for plain embedded text. No models have been downloaded.",
                    6,
                ));
            }
            if ocr != "never" {
                return Err(Error::new(
                    "ENGINE_UNAVAILABLE",
                    "Fast mode has no OCR. Use --ocr never; optional OCR is a later milestone.",
                    6,
                ));
            }
            let id = service.open(input, password.as_deref())?;
            if cli.dry_run {
                validate_output(output, cli.overwrite, "md")?;
                return Ok(
                    json!({"schema_version":"1","ok":true,"operation":"to-md","dry_run":true,"input":input,"output":output,"page_count":service.workspace(id)?.pages.len()}),
                );
            }
            let mut result = service.markdown_with_engine(
                &service.workspace(id)?.pages,
                output,
                cli.overwrite,
                *page_markers,
                if engine == "text" {
                    pagesplice_markdown::Engine::Text
                } else {
                    pagesplice_markdown::Engine::Fast
                },
            )?;
            result["input"] = json!(input);
            Ok(result)
        }
        Command::Pages { command } => {
            let (args, operation) = match command {
                PageCommand::Delete { args } => (args, "pages.delete"),
                PageCommand::Extract { args } => (args, "pages.extract"),
                PageCommand::Move { args, .. } => (args, "pages.move"),
                PageCommand::Insert { args, .. } => (args, "pages.insert"),
            };
            let (source, before, after) = match command {
                PageCommand::Insert {
                    source,
                    destination,
                    ..
                } => (Some(source.clone()), destination.before, destination.after),
                PageCommand::Move { destination, .. } => {
                    (None, destination.before, destination.after)
                }
                _ => (None, None, None),
            };
            let kind = match operation {
                "pages.delete" => EditKind::Delete,
                "pages.extract" => EditKind::Extract,
                "pages.move" => EditKind::Move,
                _ => EditKind::Insert,
            };
            service.file_edit(
                FileEdit {
                    kind,
                    input: args.input.clone(),
                    source,
                    pages: args.pages.clone(),
                    before,
                    after,
                    output: args.output.clone(),
                    overwrite: cli.overwrite,
                    dry_run: cli.dry_run,
                    acknowledge_signatures: cli.acknowledge_signatures,
                },
                password.as_deref(),
            )
        }
        Command::Open { .. }
        | Command::Mcp { .. }
        | Command::Convert { .. }
        | Command::Agent { .. } => unreachable!(),
    }
}

fn main() -> ExitCode {
    let cli = match Cli::try_parse() {
        Ok(cli) => cli,
        Err(error) => {
            if error.use_stderr() && std::env::args().any(|a| a == "--json") {
                println!(
                    "{}",
                    json!({"schema_version":"1","ok":false,"error":{"code":"INVALID_ARGUMENT","message":error.to_string(),"exit_code":2}})
                );
                return ExitCode::from(2);
            }
            let _ = error.print();
            return ExitCode::from(if error.use_stderr() { 2 } else { 0 });
        }
    };
    if let Command::Mcp {
        command: McpCommand::Serve { roots },
    } = &cli.command
    {
        let result = tokio::runtime::Runtime::new()
            .map_err(|e| Error::new("MCP_RUNTIME", e.to_string(), 3))
            .and_then(|runtime| runtime.block_on(pagesplice_mcp::serve(roots.clone())));
        return match result {
            Ok(()) => ExitCode::SUCCESS,
            Err(error) => {
                eprintln!("{}: {}", error.code, error.message);
                ExitCode::from(error.exit_code)
            }
        };
    }
    match run(&cli) {
        Ok(result) => {
            if cli.json {
                println!("{result}");
            } else {
                output::human(&result);
            }
            ExitCode::SUCCESS
        }
        Err(error) => {
            if cli.json {
                println!("{}", json!({"schema_version":"1","ok":false,"error":error}));
            } else {
                eprintln!("{}: {}", error.code, error.message);
            }
            ExitCode::from(error.exit_code)
        }
    }
}
