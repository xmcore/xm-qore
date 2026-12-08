use std::env;
use std::fs;
use std::process;

use qore_compiler::{analyze_source, compile_to_lvgl_c, diagnostics_to_json, QoreUiNode};

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() >= 3 && args[1] == "--check" {
        let path = &args[2];
        match fs::read_to_string(path) {
            Ok(content) => {
                let diags = analyze_source(&content);
                println!("{}", diagnostics_to_json(&diags));
                if diags.iter().any(|d| d.severity == "error") {
                    process::exit(1);
                }
            }
            Err(err) => {
                eprintln!("Failed to read {path}: {err}");
                process::exit(2);
            }
        }
        return;
    }

    if args.len() >= 2 && args[1] == "--demo-lvgl" {
        let demo = QoreUiNode::Panel {
            id: "root_panel".to_string(),
            width: 454,
            height: 454,
            children: vec![QoreUiNode::Label {
                id: "status_lbl".to_string(),
                signal_name: "status".to_string(),
                initial_text: "Qore Ready".to_string(),
            }],
        };
        println!("{}", compile_to_lvgl_c(&demo, "demo"));
        return;
    }

    println!("qore-compiler 0.1.0 — usage: qore-compiler --check <file> | --demo-lvgl");
}
