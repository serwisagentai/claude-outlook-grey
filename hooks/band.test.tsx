import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'outlook-grey',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

test('liczniki widać także, gdy mod załadował się w trakcie sesji', async ($, on) => {
  // Bez session.start: dane liczników pobiera sam wiersz.
  on('clock.now', () => ({ value: 1_000 }))
  on('session.usage', () => ({
    value: {
      context: { percent: 40, tokens: 80_000, window: 200_000 },
      rateLimits: [{ kind: 'five_hour', percentUsed: 30 }],
      startedAt: 0,
      cost: { usd: 1.2 },
    },
  }))

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface } as never)
    expect((await ui.find({ type: 'Text' }))?.text).toBe('▰▰▱▱▱')
    await ui.unmount()
  }
})
