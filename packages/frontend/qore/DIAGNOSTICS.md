# Qore 运行时与编译期诊断码手册 (DIAGNOSTICS)

> 本文件列出 `@xmcore/qore`、`@xmcore/qore-signals`、`@xmcore/qore-vite` 及 Rust 校验器真实抛出的结构化诊断码与修复指引，供开发者与 AI Coding Agent 自动定位修复。

---

## 1. 编译期 / 静态诊断码 (`@xmcore/qore-vite` & `qore-compiler`)

### `[QORE_FOR_INDEX_CALL]`
- **触发原因**：在 `<For each={...} keyed={false}>` 的渲染回调 `(item, index) => ...` 中错误调用了 `index()`。
- **原理说明**：`keyed={false}` 模式下，`item` 是响应式访问器 `() => T`（需要 `item()` 读取），而 `index` 是纯数字 `number`。调用 `index()` 会导致运行时 `TypeError`。
- **修复方式**：将 `index()` 改为 `index`。

### `[QORE_COMPILER]`
- **触发原因**：JSX 表达式片段无法被 TS AST 解析器正常解析（通常是语法错误或非标准 JSX 表达式）。
- **修复方式**：检查报错文件对应行号的 JSX 花括号表达式语法是否完整。

### `QORE_PROPS_DESTRUCTURE`（Rust 静态校验器）
- **触发原因**：在组件函数体顶层解构 `props`（例如 `const { title } = props`）。
- **修复方式**：删除解构，直接通过 `props.title` 访问属性以保持响应式。

### `QORE_EFFECT_IN_REF`（Rust 静态校验器）
- **触发原因**：在 `ref={(el) => createEffect(...)}` 回调内直接创建副作用。
- **修复方式**：将 `createEffect` 移至组件顶层，或通过 `createSignal` 保存 DOM 引用后在两段式 `createEffect` 中使用。

---

## 2. 运行时诊断码 (`@xmcore/qore-signals`)

### `[REACTIVE_WRITE_IN_OWNED_SCOPE]`
- **触发原因**：在组件渲染函数体、`createMemo` 计算函数等受控作用域（Owned Scope）顶层直接写入 `Signal` 或 `Store`，极易引发级联重算死循环。
- **环境行为**：Node / Vitest 测试环境严格抛错阻断；浏览器生产环境降级为 `console.warn` 警告以避免整页白屏。
- **修复方式**：将写入逻辑移至事件处理函数、两段式 `createEffect(compute, apply)` 的 `apply` 阶段、`onSettled` 回调中，或在明确需要时传入 `{ ownedWrite: true }`。

### `[QORE_FLUSH_LOOP]`
- **触发原因**：单次 `flush()` 调度循环触发次数超出安全阈值，检测到无限响应式自激刷新（例如 Effect 的 `apply` 阶段无条件写回自身依赖的 Signal）。
- **修复方式**：使用两段式 `createEffect(compute, apply)` 分离读取与写入，或在写入前增加条件判断 / `untrack()` 阻断自激环。
