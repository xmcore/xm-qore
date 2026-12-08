/**
 * Qore 契约测试统一运行时入口。
 * Phase 0 默认指向 solid-js@2.0.5 / @solidjs/signals@2.0.5 建立黄金基准；
 * Phase 1-2 将通过 Vite alias 无感切换至 @xmcore/qore-signals / @xmcore/qore。
 */
export {
  createSignal,
  createMemo,
  createEffect,
  createTrackedEffect,
  createRoot,
  getOwner,
  runWithOwner,
  onSettled,
  onCleanup,
  untrack,
  flush,
  mapArray,
  createContext,
  useContext,
  createUniqueId,
  omit,
} from 'solid-js'

export { createStore, reconcile } from '@solidjs/signals'
