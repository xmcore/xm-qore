# @xmcore/qore-signals

> **Qore 纯响应式信号图与 Thin Store 内核** —— 零 DOM 依赖、内核级安全 Owner、支持 AI 因果自省追踪。

## 安装

```bash
npm install @xmcore/qore-signals
```

## 核心原语

- `createSignal` / `createMemo` / `createEffect`（两段式读写分离）
- `onSettled`（挂载后置回调，直接 `return () => cleanup()`）
- `createStore` / `reconcile`
- `enableCausalTrace` / `getCausalGraph` / `exportCausalReportJson`

## 示例

```ts
import { createSignal, createMemo, flush } from '@xmcore/qore-signals'

const [count, setCount] = createSignal(2)
const doubled = createMemo(() => count() * 2)

setCount(5)
flush()
console.log(doubled()) // 10
```

## 许可证

[MIT](./LICENSE) © 星码行空 (xmcore)
