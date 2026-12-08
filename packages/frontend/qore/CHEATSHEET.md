# Qore (`@xmcore/qore`) AI-Native 速查表 (CHEATSHEET)

> 100% 纯自研 AI 原生全端细粒度响应式 UI 引擎 · 零 `solid-js` 依赖 · 唯一正交写法。

---

## 1. 信号与派生状态 (`@xmcore/qore` / `@xmcore/qore-signals`)

```ts
import { createSignal, createMemo, createEffect, onSettled, flush } from '@xmcore/qore'

// 1) 细粒度信号：读必须调用 accessor()
const [count, setCount] = createSignal(0)
setCount(1)
setCount((prev) => prev + 1)

// 2) 惰性派生计算
const doubled = createMemo(() => count() * 2)

// 3) 两段式读写分离副作用（推荐唯一写法）
createEffect(
  () => count(), // compute: 仅追踪读取，禁止写入
  (val) => {
    // apply: 仅执行 DOM/外部副作用，禁止无保护循环写回
    document.title = `Count: ${val}`
  },
)

// 4) 挂载后置生命周期：直接在回调末尾 return 清理函数，禁止内部再调 onCleanup
onSettled(() => {
  const timer = setInterval(() => console.log(count()), 1000)
  return () => clearInterval(timer)
})
```

---

## 2. 轻量 Store (`createStore` / `reconcile`)

```ts
import { createStore, reconcile } from '@xmcore/qore'

const [state, setState] = createStore({
  user: { name: 'Alice', role: 'admin' },
  items: [{ id: 1, title: 'Task A' }],
})

setState('user', 'name', 'Bob')
setState('items', reconcile([{ id: 1, title: 'Task A+' }, { id: 2, title: 'Task B' }]))
```

---

## 3. 控制流与生命周期组件 (`@xmcore/qore`)

```tsx
import { Show, For, Switch, Match, Portal, Loading, Errored, KeepAlive } from '@xmcore/qore'

// 条件渲染
<Show when={user()} fallback={<span>未登录</span>}>
  {(u) => <span>{u().name}</span>}
</Show>

// 列表渲染：统一推荐 keyed={false}
// ⚠️ 注意：回调第二个参数 index 是纯数字，严禁写成 index()！
<For each={items()} keyed={false}>
  {(item, index) => (
    <li>
      #{index}: {item().title}
    </li>
  )}
</For>

// 多分支
<Switch fallback={<span>默认</span>}>
  <Match when={tab() === 'a'}><span>A</span></Match>
  <Match when={tab() === 'b'}><span>B</span></Match>
</Switch>

// 保活视图：后台子树进入 FROZEN 状态，暂停 Effect 与动画派发
<KeepAlive active={tab() === 'home'} name="home">
  <HomeView />
</KeepAlive>

// 异步与错误边界
<Errored fallback={(err, reset) => <button onClick={reset}>{String(err)}</button>}>
  <Loading fallback={<span>加载中...</span>}>
    <AsyncPanel />
  </Loading>
</Errored>
```

---

## 4. Props 与样式铁律

- **禁止解构 `props`**：永远使用 `props.title`、`props.onClick`，否则响应式追踪丢失。
- **样式类名**：使用原生 `class={['base', { active: isActive() }]}`。

---

## 5. AI 因果自省图协议 (`@xmcore/qore-signals`)

```ts
import { enableCausalTrace, getCausalGraph, exportCausalReportJson, clearCausalTrace } from '@xmcore/qore-signals'

enableCausalTrace(true)
// ... 执行信号写入与 flush() ...
const events = getCausalGraph()
const reportJson = exportCausalReportJson()
clearCausalTrace()
```
