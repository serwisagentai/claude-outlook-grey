export type Meter = {
  ctxPercent: number | null
  ctxTokens: number | null
  ctxWindow: number
  usd: number | null
  hasUnknownPrice: boolean
  startedAt: number
  limits: { kind: string; percentUsed: number; resetsAt: string | null }[]
}

export type Detail = 'ctx' | 'limits' | 'cost'

declare module 'claude-code' {
  interface PluginState {
    'outlook-grey': { meter: Meter | null; detail: Detail; prompts: number; warned: string[] }
  }
}
