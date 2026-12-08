/**
 * Qore 混合 Push-Pull 微任务调度器：
 * - 状态写入暂存（staged）并在微任务或显式 flush() 时原子提交
 * - 确保菱形依赖下游只求值一次（Glitch-Free）
 */

export interface EffectTask {
  disposed: boolean
  run: () => void
}

export interface StagedCommit {
  commit: () => void
}

const pendingCommits = new Set<StagedCommit>()
const pendingEffects = new Set<EffectTask>()
let scheduled = false
let flushing = false

function scheduleMicrotask(): void {
  if (scheduled || flushing) return
  scheduled = true
  queueMicrotask(() => {
    scheduled = false
    flush()
  })
}

export function enqueueCommit(item: StagedCommit): void {
  pendingCommits.add(item)
  scheduleMicrotask()
}

export function enqueueEffect(task: EffectTask): void {
  if (task.disposed) return
  pendingEffects.add(task)
  scheduleMicrotask()
}

export function flush(): void {
  if (flushing) return
  flushing = true
  try {
    let guard = 0
    while (pendingCommits.size > 0 || pendingEffects.size > 0) {
      if (++guard > 1000) {
        pendingCommits.clear()
        pendingEffects.clear()
        throw new Error('[QORE_FLUSH_LOOP] 检测到无限响应式循环刷新，已熔断保护')
      }
      if (pendingCommits.size > 0) {
        const commits = Array.from(pendingCommits)
        pendingCommits.clear()
        for (const item of commits) item.commit()
      }
      if (pendingEffects.size > 0) {
        const tasks = Array.from(pendingEffects)
        pendingEffects.clear()
        for (const task of tasks) {
          if (!task.disposed) task.run()
        }
      }
    }
  } finally {
    flushing = false
  }
}
