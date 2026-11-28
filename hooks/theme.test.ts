import { expect, test } from 'claude-code/testing'

import { CHAT_BG, LEVEL_COLOR, problems, theme } from './register.js'

const lum = (hex: string) => {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
}
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x! + 0.05) / (y! + 0.05)
}

test('Desktop maluje motyw', () => {
  expect(problems.filter(l => l.startsWith("Desktop won't paint"))).toEqual([])
})

test('przyciski: niebieski Outlooka z białym napisem', () => {
  const dark = theme.inputs.dark!
  expect(dark['role-accent-fill']).toBe('#0f6cbd')
  // Jasny napis (dawniej czarny) z kontrastem co najmniej 4,5:1.
  expect(lum(dark['role-accent-on']!)).toBeGreaterThan(0.5)
  expect(contrast(dark['role-accent-on']!, dark['role-accent-fill']!)).toBeGreaterThan(4.5)
})

test('kolory liczników pochodzą z motywu i są czytelne na tle czatu', () => {
  const dark = theme.inputs.dark!
  expect(LEVEL_COLOR.ok).toBe(dark['role-accent-300'])
  expect(LEVEL_COLOR.warn).toBe(dark['role-warning-300'])
  expect(LEVEL_COLOR.alert).toBe(dark['role-danger-300'])
  for (const c of Object.values(LEVEL_COLOR)) expect(contrast(c, CHAT_BG)).toBeGreaterThan(4.5)
})
