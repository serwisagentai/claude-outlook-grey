import { atom, read, update } from 'claude-code'
import type { Hook, Register, SessionContextUsage, SessionCost, SessionRateLimit, ThemeSetArgs } from 'claude-code'

import type { Detail, Meter } from '../types'
import { makeColors } from './make-colors.js'
import {
  alerts,
  bar,
  forecast,
  isReset,
  k,
  level,
  LIMIT_NAMES,
  msLeft,
  pct,
  SHORT_NAMES,
  short,
  shownPercent,
  span,
} from './meters.js'
import type { Level } from './meters.js'

// --- Kolory ---------------------------------------------------------------
export const CHAT_BG = '#333333' // obszar czatu (o odcień ciemniej niż #3a3a3a)
const CARD_BG = '#383838' // blok odpowiedzi – lekko odcięty od tła
const CARD_BORDER = '#4a4a4a' // kreska oddzielająca sekcje
const HEADING = '#6cb4f5' // nagłówki – jasny niebieski Outlooka, czytelny na szarym

export const { theme, problems } = makeColors({
  label: 'Outlook grey',
  only: 'dark',
  roles: {
    // Przyciski wypełnione dokładnie niebieskim Outlooka – na nim biały napis ma kontrast 5,4:1.
    // Tekst w kolorze akcentu generator i tak rozjaśnia (stop 300), więc jest czytelny na szarym.
    accent: { seed: '#0f6cbd', stops: { 450: '#0f6cbd' }, fillShade: 450 },
    danger: '#d13438', success: '#4caf50', warning: '#d89b28', pro: '#8e6fd0' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#262626', // panel boczny
        'surface-1': '#2e2e2e', // pola wpisywania, bloki kodu
        'surface-2': CHAT_BG, // panele
        'surface-3': '#383838', // menu
        'text-primary': '#e6e6e6',
        'text-secondary': '#d0d0d0',
        'text-muted': '#b4b4b4',
      },
    },
  },
})

// Kolory liczników biorę z gotowego motywu, żeby ostrzeżenia wyglądały wszędzie tak samo.
// W trybie ciemnym tekst akcentu, ostrzeżeń i błędów to stop 300 każdej roli.
const DARK = theme.inputs.dark ?? {}
export const LEVEL_COLOR: Record<Level, string> = {
  ok: DARK['role-accent-300'] ?? HEADING,
  warn: DARK['role-warning-300'] ?? '#f0b43c',
  alert: DARK['role-danger-300'] ?? '#ff6b6b',
}
const levelColor = (p: number) => LEVEL_COLOR[level(p)]

export const LOOK: ThemeSetArgs = {
  colors: theme,
  backdrop: { color: CHAT_BG },
  style: {
    Text: { color: '#e6e6e6' },
    Heading: { color: HEADING, fontWeight: 'bold' },
    AssistantMessage: {
      backgroundColor: CARD_BG,
      borderColor: CARD_BORDER,
      borderWidth: 1,
      radius: 6,
      paddingX: 14,
      paddingY: 10,
    },
    UserMessage: {
      backgroundColor: '#1f3f5e', // granatowa „bańka” – wiadomość użytkownika
      color: '#f3f3f3',
      borderColor: '#0f6cbd',
      borderWidth: 1,
      radius: 8,
      paddingX: 12,
      paddingY: 8,
    },
    ToolUse: { color: '#d0d0d0', backgroundColor: '#2e2e2e', radius: 4, paddingX: 8 },
  },
}

// --- Liczniki nad polem wpisywania + okno szczegółów ------------------------
const PANE = 'outlook-grey-meters'
const meter = atom({ plugin: 'outlook-grey', key: 'meter' } as const, null)
const detail = atom({ plugin: 'outlook-grey', key: 'detail' } as const, 'ctx' as Detail)
const prompts = atom({ plugin: 'outlook-grey', key: 'prompts' } as const, 0)
const warned = atom({ plugin: 'outlook-grey', key: 'warned' } as const, [] as string[])

const toMeter = (context: SessionContextUsage, rateLimits: SessionRateLimit[], startedAt: number, cost?: SessionCost): Meter => ({
  ctxPercent: context.percent ?? null,
  ctxTokens: context.tokens ?? null,
  ctxWindow: context.window,
  usd: cost?.usd ?? null,
  hasUnknownPrice: cost?.hasUnknownPrice === true,
  startedAt,
  limits: rateLimits.map(l => ({ kind: l.kind, percentUsed: l.percentUsed, resetsAt: l.resetsAt ?? null })),
})

// Średni koszt na godzinę liczony z kilku minut sesji jest mylący (np. $12/h po pierwszej wiadomości).
const HOURLY_AFTER_MS = 15 * 60_000

const TITLES: Record<Detail, string> ={ ctx: 'Kontekst', limits: 'Limity planu', cost: 'Koszt sesji' }

const clock = (iso: string) => {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`
}

// Odczyt liczników wprost z sesji – także gdy mod załadował się w trakcie sesji
// i nie było jeszcze startu ani pomiaru.
const usageMeter = async ($: Parameters<Hook<'session.start'>>[0]) => {
  try {
    const u = await $.session.usage()
    return toMeter(u.context, u.rateLimits, u.startedAt, u.cost)
  } catch (error) {
    $.ui.log(`outlook-grey: ${String(error)}`)
    return null
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // Pozostałe linie z `problems` to drobne uwagi o kontraście – motyw i tak się maluje,
    // więc nie pokazujemy ich (w aplikacji log trafia do rozmowy). Powiadomienie tylko,
    // gdy Desktop odrzuciłby cały motyw.
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
    if (unpainted !== undefined) $.ui.toast(unpainted)

    try {
      const set = await $.theme.set(LOOK)
      if (!set.isDrawn) $.ui.status(set.reason)
    } catch (error) {
      $.ui.log(String(error))
      await $.theme.set({ colors: theme, backdrop: { color: CHAT_BG } })
    }

    try {
      await $.command.register({ name: 'liczniki', description: 'Okno ze szczegółami kontekstu, limitów i kosztu' })
    } catch (error) {
      $.ui.log(`outlook-grey: ${String(error)}`)
    }
    const m = await usageMeter($)
    if (m !== null) await update($, meter, () => m)
    return next(e)
  })

  on('command.run', { command: 'liczniki' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Liczniki' })
    return { text: 'Otwarto okno liczników.' }
  })

  // Licznik wiadomości nie może zatrzymać wysłania wiadomości, gdy coś pójdzie nie tak.
  on('prompt.submit', async ($, e, next) => {
    try {
      await update($, prompts, n => n + 1)
    } catch (error) {
      $.ui.log(`outlook-grey: ${String(error)}`)
    }
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const u = await $.session.usage()
    const m = toMeter(e.context, e.rateLimits, u.startedAt, u.cost)
    await update($, meter, () => m)

    // Jednorazowe ostrzeżenie, gdy kontekst albo limit przekroczy 85%.
    const now = await $.clock.now()
    const { due, warned: kept } = alerts(m, await read($, warned), now)
    for (const d of due) $.ui.toast(`${d.what}: ${d.percent}% – zbliżasz się do końca.`)
    await update($, warned, () => kept)
    return next(e)
  })

  // Wiersz liczników nad polem wpisywania; każdy licznik to przycisk.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const m = (await read($, meter)) ?? (await usageMeter($))
    if (m === null) return next(e)

    const { Box, Button, Text } = $.ui.resolve(e)
    const now = await $.clock.now()
    const show = (d: Detail) => async () => {
      await update($, detail, () => d)
      await $.ui.open({ id: PANE, title: `Liczniki – ${TITLES[d]}` })
    }

    return (
      <Box flexDirection="row" columnGap="md" flexWrap="wrap">
        {m.ctxPercent !== null && (
          <Box key="ctx" flexDirection="row" columnGap="xs">
            <Text color={levelColor(m.ctxPercent)}>{bar(m.ctxPercent)}</Text>
            <Button
              plain
              label={`kontekst ${pct(m.ctxPercent)}%${m.ctxTokens !== null ? ` · ${k(m.ctxTokens)}/${k(m.ctxWindow)}` : ''}`}
              onPress={show('ctx')}
            />
          </Box>
        )}
        {m.limits.map(l => {
          const p = shownPercent(l, now)
          const ms = msLeft(l.resetsAt, now)
          const tail = isReset(l.resetsAt, now) ? ' · zresetowany' : ms !== null ? ` · reset ${short(ms)}` : ''
          return (
            <Box key={l.kind} flexDirection="row" columnGap="xs">
              <Text color={levelColor(p)}>{bar(p)}</Text>
              <Button plain label={`limit ${SHORT_NAMES[l.kind] ?? l.kind}: ${p}%${tail}`} onPress={show('limits')} />
            </Box>
          )
        })}
        {m.usd !== null && (
          <Box key="cost" flexDirection="row" columnGap="xs">
            <Text dimColor>$</Text>
            <Button plain label={`koszt ≈ $${m.usd.toFixed(2)}`} onPress={show('cost')} />
          </Box>
        )}
      </Box>
    )
  })

  // Okno szczegółów.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const m = (await read($, meter)) ?? (await usageMeter($))
    const d = await read($, detail)
    const now = await $.clock.now()

    const tabs = (
      <Box flexDirection="row" columnGap="md" paddingBottom="md">
        {(['ctx', 'limits', 'cost'] as const).map(t => (
          <Button
            key={t}
            label={TITLES[t]}
            variant={t === d ? 'primary' : 'secondary'}
            onPress={async () => {
              await update($, detail, () => t)
              // Ponowne otwarcie tego samego okna tylko zmienia jego tytuł.
              await $.ui.open({ id: PANE, title: `Liczniki – ${TITLES[t]}` })
            }}
          />
        ))}
      </Box>
    )
    if (m === null) return <Box flexDirection="column">{tabs}<Text dimColor>Brak danych – pojawią się po pierwszej odpowiedzi.</Text></Box>

    const row = (name: string, value: string, color?: string) => (
      <Box key={name} flexDirection="row" columnGap="md">
        <Text dimColor>{name}</Text>
        <Text color={color} weight="semibold">{value}</Text>
      </Box>
    )

    let body
    if (d === 'ctx') {
      const u = await $.session.usage({ breakdown: 'summary' })
      const b = u.context.breakdown
      const cats = (b?.categories ?? []).filter(c => c.tokens > 0).sort((x, y) => y.tokens - x.tokens)
      body = (
        <Box flexDirection="column" rowGap="xs">
          {row('Zajęte', m.ctxPercent !== null ? `${bar(m.ctxPercent, 10)} ${pct(m.ctxPercent)}%` : '—', m.ctxPercent !== null ? levelColor(m.ctxPercent) : undefined)}
          {row('Tokeny', m.ctxTokens !== null ? `${m.ctxTokens.toLocaleString('pl-PL')} z ${m.ctxWindow.toLocaleString('pl-PL')}` : '—')}
          {b?.autoCompactThreshold !== undefined && row('Auto-kompresja przy', `${b.autoCompactThreshold.toLocaleString('pl-PL')} tokenów`)}
          {b !== undefined && row('Auto-kompresja', b.isAutoCompactEnabled ? 'włączona' : 'wyłączona')}
          {cats.length > 0 && <Text weight="semibold">Co zajmuje kontekst (szacunek):</Text>}
          {cats.map(c => row(c.name, `${k(c.tokens)} tokenów`))}
          <Text dimColor>Gdy kontekst się zapełni, starsza część rozmowy zostanie streszczona.</Text>
        </Box>
      )
    } else if (d === 'limits') {
      body = (
        <Box flexDirection="column" rowGap="sm">
          {m.limits.length === 0 && <Text dimColor>Brak odczytu limitów (pojawia się tylko na abonamencie, po pierwszej odpowiedzi).</Text>}
          {m.limits.map(l => {
            const p = shownPercent(l, now)
            const reset = isReset(l.resetsAt, now)
            const ms = msLeft(l.resetsAt, now)
            const pace = reset ? null : forecast(l.kind, l.percentUsed, ms)
            return (
              <Box key={l.kind} flexDirection="column">
                <Text weight="semibold">Limit {LIMIT_NAMES[l.kind] ?? l.kind}</Text>
                {row('Wykorzystane', `${bar(p, 10)} ${p}%`, levelColor(p))}
                {reset && row('Reset', 'okno już się zresetowało – nowy odczyt po następnej odpowiedzi')}
                {!reset && l.resetsAt !== null && row('Reset', `${clock(l.resetsAt)}${ms !== null ? ` (za ${span(ms)})` : ''}`)}
                {pace !== null && row('Prognoza na koniec okna', `${pace}%${pace > 100 ? ' – w tym tempie zabraknie' : ''}`, levelColor(pace))}
              </Box>
            )
          })}
          <Text dimColor>Prognoza zakłada, że tempo pracy się nie zmieni, i pojawia się dopiero po upływie części okna.</Text>
        </Box>
      )
    } else {
      const elapsed = now - m.startedAt
      const n = await read($, prompts)
      body = (
        <Box flexDirection="column" rowGap="xs">
          {row('Koszt sesji', m.usd !== null ? `$${m.usd.toFixed(2)}` : '—')}
          {m.usd !== null &&
            row(
              'Średnio na godzinę',
              elapsed >= HOURLY_AFTER_MS
                ? `$${(m.usd / (elapsed / 3_600_000)).toFixed(2)}`
                : `pojawi się po ${HOURLY_AFTER_MS / 60_000} min sesji`,
            )}
          {m.usd !== null && n > 0 && row('Średnio na wiadomość', `$${(m.usd / n).toFixed(2)} (${n} wiad.)`)}
          {row('Czas sesji', span(now - m.startedAt))}
          {m.hasUnknownPrice && <Text color={LEVEL_COLOR.warn}>Część zapytań wyceniona według innego modelu.</Text>}
          <Text dimColor>To szacunek po cenach katalogowych, nie faktura. Na abonamencie praca w ramach planu nie jest dodatkowo płatna.</Text>
        </Box>
      )
    }

    return (
      <Box flexDirection="column" padding="md">
        {tabs}
        {body}
      </Box>
    )
  })
}
