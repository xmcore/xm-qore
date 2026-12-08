/**
 * Qore AI 因果自省图协议（Causal Introspection Graph）：
 * - 开发/测试态开启后，实时记录 Signal 写入 ➔ Memo 重算 ➔ Effect 触发的完整因果链
 * - 供 AI Coding Agent / MCP 工具直接读取结构化 JSON 进行自动 Debug 归因
 */

export interface CausalEvent {
  seq: number
  kind: 'signal:write' | 'memo:eval' | 'effect:run'
  name: string
  detail?: string
}

let traceEnabled = false
let seqCounter = 1
const events: CausalEvent[] = []

export function enableCausalTrace(enabled = true): void {
  traceEnabled = enabled
}

export function isCausalTraceEnabled(): boolean {
  return traceEnabled
}

export function recordCausalEvent(
  kind: CausalEvent['kind'],
  name: string,
  detail?: string,
): void {
  if (!traceEnabled) return
  events.push({ seq: seqCounter++, kind, name, detail })
}

export function getCausalGraph(): CausalEvent[] {
  return events.slice()
}

export function clearCausalTrace(): void {
  events.length = 0
  seqCounter = 1
}

export function exportCausalReportJson(): string {
  return JSON.stringify(
    {
      framework: 'qore',
      totalEvents: events.length,
      events,
    },
    null,
    2,
  )
}
