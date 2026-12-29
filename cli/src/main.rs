mod claude;
mod cli;
mod files;
mod fixture;
mod generation;
mod github;
mod process;
mod record;
mod run;
mod sandbox;
mod security;
mod skill;
mod trace;
mod transport;
mod viewer;

use cli::{Action, Reporter};

type Result<T> = std::result::Result<T, &'static str>;

fn execute(args: &[String], report: &Reporter) -> Result<()> {
    if args.first().map(String::as_str) == Some("__probe") && args.len() == 3 {
        sandbox::probe(
            std::path::Path::new(&args[1]),
            args[2].parse().map_err(|_| "Invalid port")?,
        )?;
        println!("isolated");
        return Ok(());
    }
    if args.first().map(String::as_str) == Some("__serve") && args.len() == 2 {
        return viewer::serve(&args[1]);
    }
    let options = cli::parse(args)?;
    let resolve = || skill::Snapshot::resolve(&options.source, options.offline);
    let pin = options.reviewed.as_deref();
    let pair = match options.action {
        Action::Inspect => {
            let approved = security::approve(resolve(), pin, true, report)?;
            if report.json {
                report.emit(
                    serde_json::json!({"event":"inspected","skill":approved.snapshot().metadata}),
                    "",
                )?;
            }
            return Ok(());
        }
        Action::Run(prompt) => run::generate_pair(
            run::authorize(resolve, pin, report)?,
            options.generation,
            options.offline,
            &prompt,
            options.viewer,
            report,
        )?,
        Action::Retry(id) => run::retry(&id, pin, options.offline, options.viewer, report)?,
        Action::Check => {
            return run::check(
                run::authorize(resolve, pin, report)?,
                options.generation,
                options.offline,
                report,
            );
        }
        Action::Help => return report.info(false),
        Action::Version => return report.info(true),
        Action::View(id) => run::Pair::existing(&id)?,
        Action::Verify(id) => return record::verify(&run::Pair::existing(&id)?, report),
        Action::Stop(id) => return viewer::stop(&run::Pair::existing(&id)?, report),
    };
    viewer::finish(&pair, options.viewer, options.open, report)
}

fn main() {
    process::interrupts();
    let args: Vec<_> = std::env::args().skip(1).collect();
    let report = Reporter::new(args.iter().any(|a| a == "--json"));
    // A panic hook runs even for caught scanner failures. Never expose its
    // payload (which can contain input text) on the CLI or JSON stream.
    std::panic::set_hook(Box::new(|_| {}));
    let result = std::panic::catch_unwind(|| execute(&args, &report))
        .unwrap_or(Err("Diffed stopped after an internal error"));
    if let Err(error) = result {
        report.error(error);
        std::process::exit(if error == process::CANCEL { 130 } else { 1 });
    }
}
