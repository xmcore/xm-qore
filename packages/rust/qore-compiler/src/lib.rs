pub mod aot_lvgl;
pub mod validator;

pub use aot_lvgl::{compile_to_lvgl_c, QoreUiNode};
pub use validator::{analyze_source, Diagnostic};

pub fn diagnostics_to_json(diags: &[Diagnostic]) -> String {
    let items: Vec<String> = diags.iter().map(Diagnostic::to_json).collect();
    format!("[{}]", items.join(","))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_ai_antipatterns() {
        let src = r#"
function BadComp(props) {
  const { title } = props
  return (
    <List each={items()} keyed={false}>
      {(item, idx) => <span ref={(el) => createEffect(() => el)}>{idx()}</span>}
    </List>
  )
}
"#;
        let diags = analyze_source(src);
        let codes: Vec<&str> = diags.iter().map(|d| d.code).collect();
        assert!(codes.contains(&"QORE_PROPS_DESTRUCTURE"));
        assert!(codes.contains(&"QORE_FOR_INDEX_CALL"));
        assert!(codes.contains(&"QORE_EFFECT_IN_REF"));
    }

    #[test]
    fn compiles_watch_ui_to_lvgl_c() {
        let ui = QoreUiNode::Panel {
            id: "watch_face".to_string(),
            width: 454,
            height: 454,
            children: vec![
                QoreUiNode::Arc {
                    id: "hr_arc".to_string(),
                    signal_name: "heartRate".to_string(),
                    min: 40,
                    max: 200,
                },
                QoreUiNode::Label {
                    id: "hr_text".to_string(),
                    signal_name: "heartRate".to_string(),
                    initial_text: "72 bpm".to_string(),
                },
            ],
        };
        let c_code = compile_to_lvgl_c(&ui, "watch");
        assert!(c_code.contains("lv_obj_set_size(watch_face, 454, 454);"));
        assert!(c_code.contains("lv_arc_set_range(hr_arc, 40, 200);"));
        assert!(c_code.contains("lv_label_set_text(hr_text, \"72 bpm\");"));
    }
}
