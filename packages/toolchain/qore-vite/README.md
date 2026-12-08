# @xmcore/qore-vite

> **Qore Vite 插件与细粒度 JSX 编译器** —— 基于 TypeScript AST 直接编译 JSX 为细粒度 DOM 指令，彻底摆脱 Babel 依赖。

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

## 安装

```bash
npm install -D @xmcore/qore-vite vite
```

## 在 Vite 中使用

```ts
import { defineConfig } from 'vite'
import { qorePlugin } from '@xmcore/qore-vite'

export default defineConfig({
  plugins: [qorePlugin()],
})
```

## 独立调用编译器 API

```ts
import { compileQoreJsx } from '@xmcore/qore-vite/compiler'

const result = compileQoreJsx(
  'export function Demo(props) { return <div class="box">{props.text}</div> }',
  { filename: 'Demo.tsx' },
)

console.log(result.transformed) // true
console.log(result.code)
```

## 许可证

[MIT](./LICENSE) © 星码行空 (xmcore)
