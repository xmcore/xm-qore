# @xmcore/qore-canvas

> **Qore Canvas 2D 自绘渲染后端** —— 基于 `@xmcore/qore-core` Universal Renderer，面向智能手表圆屏、车机仪表盘等无 DOM 自绘终端。

## 安装

```bash
npm install @xmcore/qore-canvas
```

## 示例

```ts
import { createCanvasStage } from '@xmcore/qore-canvas'

const ctx = canvas.getContext('2d')
const stage = createCanvasStage(ctx, 240, 240)
```

## 许可证

[MIT](./LICENSE) © 星码行空 (xmcore)
