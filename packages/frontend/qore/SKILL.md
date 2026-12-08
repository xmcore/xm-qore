---
name: qore
description: Official guidelines for writing fine-grained reactive UI with Qore (@xmcore/qore). Enforces orthogonal patterns, two-phase createEffect, keyed={false} For loops, and causal introspection.
---

# Qore (`@xmcore/qore`) AI Coding Skill

When generating or refactoring UI code using `@xmcore/qore`, strictly follow these rules:

1. **Never destructure `props`**:
   - Always access `props.foo` directly inside JSX or reactive scopes.

2. **Two-phase `createEffect(compute, apply)`**:
   - Read reactive signals in `compute`, perform DOM/external side effects in `apply`.
   - Never read and write the same signal inside a single untracked effect loop (`[QORE_FLUSH_LOOP]`).

3. **Lifecycle `onSettled`**:
   - Use `onSettled(() => { ...; return () => cleanup() })`.
   - Never call `onCleanup()` inside `onSettled`; always return the cleanup function directly.

4. **List rendering `<For each={list()} keyed={false}>`**:
   - Callback signature is `(item: () => T, index: number)`.
   - Read item via `item()`, and use `index` directly as a number. Calling `index()` triggers `[QORE_FOR_INDEX_CALL]` at compile time.

5. **KeepAlive & Boundaries**:
   - Wrap tab/page views with `<KeepAlive active={...} name="...">` to freeze background `Owner` trees.
   - Wrap async branches with `<Loading fallback={...}>` and `<Errored fallback={...}>`.

6. **Causal Introspection for Debugging**:
   - Enable `enableCausalTrace(true)` from `@xmcore/qore-signals` during Vitest/dev debugging and inspect `exportCausalReportJson()` to trace `signal:write -> memo:eval -> effect:run`.
