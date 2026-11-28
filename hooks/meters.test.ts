import { expect, test } from 'claude-code/testing'

import { alerts, bar, forecast, pct, shownPercent } from './meters.js'

const H = 3_600_000
const NOW = Date.parse('2026-11-28T12:00:00Z')
const at = (ms: number) => new Date(NOW + ms).toISOString()

test('procenty są zaokrąglane', () => {
  expect(pct(37.48)).toBe(37)
  expect(pct(-2)).toBe(0)
})

test('pasek postępu', () => {
  expect(bar(0)).toBe('▱▱▱▱▱')
  expect(bar(62)).toBe('▰▰▰▱▱')
  expect(bar(100)).toBe('▰▰▰▰▰')
  expect(bar(140)).toBe('▰▰▰▰▰')
})

test('brak prognozy tuż po resecie okna', () => {
  // 10 minut po resecie limitu 5h, 3% zużyte: dawniej wychodziło 90%.
  expect(forecast('five_hour', 3, 5 * H - 10 * 60_000)).toBeNull()
})

test('prognoza po upływie części okna', () => {
  // Połowa okna 5h, 30% zużyte → 60% na koniec.
  expect(forecast('five_hour', 30, 2.5 * H)).toBe(60)
  expect(forecast('spend_limit', 30, 2.5 * H)).toBeNull()
})

test('po resecie licznik pokazuje 0%', () => {
  expect(shownPercent({ percentUsed: 92, resetsAt: at(-60_000) }, NOW)).toBe(0)
  expect(shownPercent({ percentUsed: 92.4, resetsAt: at(H) }, NOW)).toBe(92)
})

test('ostrzeżenie przy 85% pojawia się raz', () => {
  const m = { ctxPercent: 88, limits: [{ kind: 'five_hour', percentUsed: 90, resetsAt: at(H) }] }
  const first = alerts(m, [], NOW)
  expect(first.due.map(d => d.what)).toEqual(['Kontekst', 'Limit 5 h'])

  const second = alerts(m, first.warned, NOW)
  expect(second.due).toEqual([])
})

test('po kompresji kontekstu i w nowym oknie limitu ostrzega od nowa', () => {
  const warned = alerts({ ctxPercent: 90, limits: [{ kind: 'five_hour', percentUsed: 90, resetsAt: at(H) }] }, [], NOW).warned
  const compacted = alerts({ ctxPercent: 20, limits: [{ kind: 'five_hour', percentUsed: 10, resetsAt: at(6 * H) }] }, warned, NOW)
  expect(compacted.warned).toEqual([])

  const again = alerts({ ctxPercent: 86, limits: [{ kind: 'five_hour', percentUsed: 87, resetsAt: at(6 * H) }] }, compacted.warned, NOW)
  expect(again.due.length).toBe(2)
})
