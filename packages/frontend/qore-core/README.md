# @xmcore/qore-core

> **Qore Universal Renderer 通用渲染器抽象内核** —— 解耦信号图与渲染后端，内置内核级 `KeepAlive` 冻结调度。

## 安装

```bash
npm install @xmcore/qore-core
```

## 核心导出

- `createRenderer(adapter)`：构建自定义多端渲染器（DOM / Canvas / 小程序 / 原生视图）
- `KeepAlive`：视图保活组件，后台子树自动标为 `FROZEN` 暂停副作用派发

## 许可证

[MIT](./LICENSE) © 星码行空 (xmcore)
