<div align="center">

<img src="https://unpkg.com/@xmcore/qore@latest/docs/logo.svg" alt="穹核引擎 Qore" width="96" height="96" />

# 穹核引擎 · @xmcore/qore

**100% 纯自研 AI 原生全端细粒度响应式 UI 引擎 · 零 solid-js 依赖 · 编译期防呆自省**

[![npm version](https://img.shields.io/npm/v/@xmcore/qore?style=flat-square&color=6366f1)](https://www.npmjs.com/package/@xmcore/qore)
[![npm downloads](https://img.shields.io/npm/dm/@xmcore/qore?style=flat-square&color=6366f1)](https://www.npmjs.com/package/@xmcore/qore)
[![license](https://img.shields.io/npm/l/@xmcore/qore?style=flat-square&color=6366f1)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-ready-6366f1?style=flat-square)](https://www.typescriptlang.org/)

[官方网站](https://xmcore.top/xm-qore/) · [在线演练](https://xmcore.top/xm-qore/) · [API 手册](https://xmcore.top/xm-qore/) · [源码仓库](https://github.com/xmcore/xm-qore) · [问题反馈](https://github.com/xmcore/xm-qore/issues)

</div>

---

Qore 剥离了沉重的传统服务端序列化与水合包袱，专为 **Web、桌面端（Tauri / Electron）、Canvas 自绘硬件屏（手表 / 车机仪表）以及跨端小程序** 打造。内核原生内置 AI 编译期防呆检查、因果自省追踪协议与 `KeepAlive` 冻结调度。

---

## 核心特性

- **极简细粒度信号内核**：零虚拟 DOM，直接克隆静态模板并精准更新单个文本/属性节点（`@xmcore/qore-signals` 未压缩构建产物仅 ~5.9 KB gzip、`@xmcore/qore-dom` 仅 ~4.3 KB gzip）。
- **AI-Native 编译期防呆**：`@xmcore/qore-vite` 基于 TypeScript AST 直接编译 JSX（无需 Babel），在编译期拦截高频误写（如 `props` 解构丢失响应、`<For keyed={false}>` 误调 `index()`、`onSettled` 内误调 `onCleanup`）。
- **两段式读写分离副作用**：内置 `createEffect(compute, apply)` 读写分离范式，从根源切断自激死循环与微任务风暴。
- **内核级 `KeepAlive` 冻结调度**：切换多标签或页面时，后台子树 `Owner` 自动进入 `FROZEN` 状态，暂停 Effect 与动画派发，切回瞬间无损恢复。
- **AI 因果自省图协议**：开发/测试态开启 `enableCausalTrace(true)`，实时记录 `Signal ➔ Memo ➔ Effect` 完整因果链 JSON，赋能 AI Agent 自动定位与修复问题。
- **一核多端 Universal 架构**：同一份信号图可同时驱动 DOM 界面与 `@xmcore/qore-canvas` 2D 自绘圆屏/仪表盘。

---

## 快速上手

### 1. 安装

```bash
npm install @xmcore/qore
npm install -D @xmcore/qore-vite vite
```

### 2. 配置 `vite.config.ts`

```ts
import { defineConfig } from 'vite'
import { qorePlugin } from '@xmcore/qore-vite'

export default defineConfig({
  plugins: [qorePlugin()],
})
```

### 3. 编写第一个组件

```tsx
import { createSignal, createMemo, createEffect, For } from '@xmcore/qore'
import { render } from '@xmcore/qore/web'

function Counter() {
  const [count, setCount] = createSignal(1)
  const doubled = createMemo(() => count() * 2)
  const items = createMemo(() => Array.from({ length: count() }, (_, i) => i + 1))

  // 两段式读写分离副作用
  createEffect(
    () => count(),
    (val) => {
      document.title = `Qore 计数: ${val}`
    },
  )

  return (
    <div>
      <button onClick={() => setCount((n) => n + 1)}>
        当前: {count()} · 双倍: {doubled()}
      </button>
      <ul>
        <For each={items()} keyed={false}>
          {(item, index) => <li>#{index}: {item()}</li>}
        </For>
      </ul>
    </div>
  )
}

render(() => <Counter />, document.getElementById('root')!)
```

---

## AI 因果自省示例

```ts
import { createSignal, createMemo, flush } from '@xmcore/qore'
import { enableCausalTrace, getCausalGraph, exportCausalReportJson } from '@xmcore/qore-signals'

enableCausalTrace(true)
const [price, setPrice] = createSignal(10)
const total = createMemo(() => price() * 2)

setPrice(25)
flush()

console.log(getCausalGraph())        // 结构化因果事件列表
console.log(exportCausalReportJson()) // 可直接提供给 AI Agent 的 JSON 报告
```

---

## 官方生态套件矩阵

| 包名 | 职责定位 | 适用场景 |
| :--- | :--- | :--- |
| **`@xmcore/qore`** | 引擎门面主包（聚合信号、DOM 控制流与 `KeepAlive`） | 所有 Qore 应用入口 |
| **`@xmcore/qore-signals`** | 纯响应式信号图、两段式 Effect、安全 Owner 与因果自省 | 零 DOM 状态管理 / Node / 多端核心 |
| **`@xmcore/qore-dom`** | Web / WebView DOM 细粒度渲染器（`render` / `Show` / `For` / `Portal`） | 浏览器与桌面端 WebView |
| **`@xmcore/qore-router`** | 细粒度声明式路由引擎（`Router` / `Route` / `useNavigate`） | 单页与多视图应用 |
| **`@xmcore/qore-core`** | Universal Renderer 通用渲染器抽象内核与 `KeepAlive` | 自定义渲染后端开发 |
| **`@xmcore/qore-canvas`** | Canvas 2D 自绘渲染后端（`createCanvasStage`） | 智能手表圆屏 / 车机仪表盘 |
| **`@xmcore/qore-mini`** | 鸿蒙 ArkUI / 小程序增量指令桥接渲染器 | 跨端小程序与原生宿主 |
| **`@xmcore/qore-vite`** | Vite 插件与细粒度 JSX 编译器（零 Babel） | 构建工具链 |

---

## 许可证

[MIT](./LICENSE) © 星码行空 (xmcore)
