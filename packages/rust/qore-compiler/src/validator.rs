/// AI-First 静态诊断条目（支持结构化 JSON 输出供 Agent 自动修复）
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Diagnostic {
    pub code: &'static str,
    pub severity: &'static str,
    pub message: String,
    pub repair_hint: &'static str,
    pub line: usize,
}

impl Diagnostic {
    pub fn to_json(&self) -> String {
        format!(
            "{{\"code\":\"{}\",\"severity\":\"{}\",\"line\":{},\"message\":\"{}\",\"repairHint\":\"{}\"}}",
            escape_json(self.code),
            escape_json(self.severity),
            self.line,
            escape_json(&self.message),
            escape_json(self.repair_hint),
        )
    }
}

pub fn escape_json(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c => out.push(c),
        }
    }
    out
}

/// 静态扫描 TSX/Qore 源码中的高频 AI 反模式
pub fn analyze_source(source: &str) -> Vec<Diagnostic> {
    let mut diags = Vec::new();
    let lines: Vec<&str> = source.lines().collect();

    for (idx, line) in lines.iter().enumerate() {
        let line_no = idx + 1;
        let trimmed = line.trim();

        // 1. 检测 props 解构失活
        if (trimmed.starts_with("const {") || trimmed.starts_with("let {"))
            && trimmed.contains("} = props")
        {
            diags.push(Diagnostic {
                code: "QORE_PROPS_DESTRUCTURE",
                severity: "error",
                message: "禁止在组件体解构 props，会导致响应式追踪丢失".to_string(),
                repair_hint: "改为通过 props.xxx 直接读取属性",
                line: line_no,
            });
        }

        // 2. 检测 keyed={false} 列表回调中误调 i()
        if trimmed.contains("keyed={false}") {
            let window_end = (idx + 6).min(lines.len());
            for (offset, sub) in lines[idx..window_end].iter().enumerate() {
                if let Some(index_name) = extract_second_param(sub) {
                    let call_pat = format!("{index_name}()");
                    for (inner_off, check_line) in lines[idx..window_end].iter().enumerate() {
                        if check_line.contains(&call_pat) {
                            diags.push(Diagnostic {
                                code: "QORE_FOR_INDEX_CALL",
                                severity: "error",
                                message: format!(
                                    "keyed=false 列表的索引参数 \"{index_name}\" 是纯数字，禁止调用 {call_pat}"
                                ),
                                repair_hint: "直接使用纯数字 index，不要加括号调用",
                                line: idx + inner_off + 1,
                            });
                            break;
                        }
                    }
                    let _ = offset;
                    break;
                }
            }
        }

        // 3. 检测 ref 回调内裸写 createEffect
        if trimmed.contains("ref={") && trimmed.contains("createEffect(") {
            diags.push(Diagnostic {
                code: "QORE_EFFECT_IN_REF",
                severity: "error",
                message: "禁止在 ref 回调内直接调用 createEffect，会导致无 Owner 泄漏".to_string(),
                repair_hint: "将 createEffect 移至组件顶层并通过 signal 保存 DOM 引用",
                line: line_no,
            });
        }
    }

    diags
}

fn extract_second_param(line: &str) -> Option<&str> {
    let open = line.find('(')?;
    let close = line[open..].find(')')? + open;
    let params = &line[open + 1..close];
    let mut parts = params.split(',');
    let _first = parts.next()?;
    let second = parts.next()?.trim();
    if second.is_empty() || !second.chars().all(|c| c.is_alphanumeric() || c == '_') {
        return None;
    }
    Some(second)
}
