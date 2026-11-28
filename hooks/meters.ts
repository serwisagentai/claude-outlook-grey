// Czyste funkcje liczników: bez $ i bez stanu, żeby dało się je testować.

export const WARN_AT = 60 // od tylu % kolor ostrzegawczy
export const ALERT_AT = 85 // od tylu % kolor alarmowy i jednorazowe powiadomienie

/** Prognoza dopiero po tej części okna – wcześniej wynik jest losowy. */
export const FORECAST_MIN_ELAPSED = 0.15

export const LIMIT_SPAN_MS: Record<string, number> = { five_hour: 5 * 3_600_000, seven_day: 7 * 24 * 3_600_000 }
export const LIMIT_NAMES: Record<string, string> = { five_hour: '5 h', seven_day: '7 dni', spend_limit: 'budżet' }
export const SHORT_NAMES: Record<string, string> = { five_hour: '5h', seven_day: '7d', spend_limit: 'budżet' }

/** Procent jako liczba całkowita 0–100 (albo więcej, gdy limit przekroczony). */
export const pct = (p: number) => Math.max(0, Math.round(p))

/** Pasek postępu z `width` segmentów, np. ▰▰▰▱▱ dla 60%. */
export const bar = (p: number, width = 5) => {
  const filled = Math.min(width, Math.max(0, Math.round((pct(p) / 100) * width)))
  return '▰'.repeat(filled) + '▱'.repeat(width - filled)
}

export type Level = 'ok' | 'warn' | 'alert'
export const level = (p: number): Level => (pct(p) >= ALERT_AT ? 'alert' : pct(p) >= WARN_AT ? 'warn' : 'ok')

/** Milisekundy do resetu; null, gdy brak daty albo reset już minął. */
export const msLeft = (iso: string | null, now: number) => {
  if (iso === null) return null
  const ms = Date.parse(iso) - now
  return Number.isFinite(ms) && ms > 0 ? ms : null
}

/** Czy okno limitu już się zresetowało, a odczyt jest sprzed resetu. */
export const isReset = (iso: string | null, now: number) => {
  if (iso === null) return false
  const t = Date.parse(iso)
  return Number.isFinite(t) && t <= now
}

/** Procent, który warto pokazać teraz: po resecie 0, zanim przyjdzie nowy odczyt. */
export const shownPercent = (l: { percentUsed: number; resetsAt: string | null }, now: number) =>
  isReset(l.resetsAt, now) ? 0 : pct(l.percentUsed)

/**
 * Prognoza zużycia na koniec okna przy obecnym tempie, albo null,
 * gdy minęło za mało czasu, żeby tempo coś znaczyło.
 */
export const forecast = (kind: string, percentUsed: number, left: number | null) => {
  const total = LIMIT_SPAN_MS[kind]
  if (total === undefined || left === null) return null
  const elapsed = total - left
  if (elapsed < total * FORECAST_MIN_ELAPSED) return null
  return pct((percentUsed / elapsed) * total)
}

/** Krótki czas: „2h 05min”, „3d 4h”, „12min”. */
export const short = (ms: number) => {
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h > 0 ? `${h}h ${String(m).padStart(2, '0')}min` : `${m}min`
}

/** Dłuższy czas: „2 h 5 min”, „3 d 4 h”, „12 min”. */
export const span = (ms: number) => {
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  return h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : h > 0 ? `${h} h ${m} min` : `${m} min`
}

/** Tokeny skrótem: 950, 12k, 1.2M. */
export const k = (n: number) =>
  n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n)

/**
 * Które alarmy pokazać teraz i jaka lista zapamiętanych po tym zostaje.
 * Klucz kontekstu znika, gdy kontekst spadnie poniżej WARN_AT (np. po kompresji);
 * klucz limitu zawiera datę resetu, więc nowe okno ostrzega od nowa.
 */
export const alerts = (
  m: { ctxPercent: number | null; limits: { kind: string; percentUsed: number; resetsAt: string | null }[] },
  warned: readonly string[],
  now: number,
) => {
  const due: { key: string; what: string; percent: number }[] = []
  const keep = new Set(warned)

  if (m.ctxPercent !== null) {
    if (pct(m.ctxPercent) < WARN_AT) keep.delete('ctx')
    else if (pct(m.ctxPercent) >= ALERT_AT && !keep.has('ctx')) due.push({ key: 'ctx', what: 'Kontekst', percent: pct(m.ctxPercent) })
  }
  for (const l of m.limits) {
    const p = shownPercent(l, now)
    const key = `${l.kind}@${l.resetsAt ?? ''}`
    if (p >= ALERT_AT && !keep.has(key)) due.push({ key, what: `Limit ${LIMIT_NAMES[l.kind] ?? l.kind}`, percent: p })
  }
  // Zapominamy klucze limitów, których okno już minęło.
  const live = new Set(['ctx', ...m.limits.map(l => `${l.kind}@${l.resetsAt ?? ''}`)])
  for (const key of keep) if (!live.has(key)) keep.delete(key)

  for (const d of due) keep.add(d.key)
  return { due, warned: [...keep] }
}
