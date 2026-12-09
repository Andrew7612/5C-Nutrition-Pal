import { useEffect, useState } from 'react'
import { BackTitle, Page, Segmented, SectionLabel } from '../components/app'
import { PrimaryButton } from '../components/ui'
import { allergensIn, allergensUnknown, byStation, fitsDiet, getClosedHalls, getMenu, hasNutrition, isFeatured, rowName, rowNutrients, rowStation, useMenu, usingSampleMenus, type MenuRow } from '../menu'
import { HALL_COLORS, HALLS, homeHall, MEALS, type Hall, type Meal } from '../onboarding'
import { dayKey, newId, type LogEntry, type Profile } from '../store'

export function HallMenu({ profile, meal: startMeal, onBack, onSave }: { profile: Profile; meal: Meal; onBack: () => void; onSave: (e: LogEntry[]) => void }) {
  const [meal, setMeal] = useState<Meal>(startMeal)
  const [hall, setHall] = useState<Hall>(homeHall(profile.college))
  // Set once the user taps a hall, so a late "closed today" answer doesn't move them.
  const [hallTapped, setHallTapped] = useState(false)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Map<string, { hall: Hall; row: MenuRow }>>(new Map())
  // Stations whose "more items" are open, keyed by hall|meal|station.
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  const closedState = useMenu(() => getClosedHalls(), [])
  const closed = closedState.status === 'ready' ? closedState.rows : []
  const hallClosed = closed.includes(hall)
  // If the home hall is closed today, start on the first open one instead.
  useEffect(() => {
    if (hallTapped || !closed.includes(hall)) return
    const open = HALLS.find((h) => !closed.includes(h))
    if (open) setHall(open)
  }, [closed, hall, hallTapped])

  const menu = useMenu(() => getMenu(hall, meal), [hall, meal])
  const rows = menu.status === 'ready' ? menu.rows : []
  const q = query.trim().toLowerCase()
  const shown = rows
    .filter((r) => !q || rowName(r).toLowerCase().includes(q) || rowStation(r).toLowerCase().includes(q))
    // Dishes that fit the user's diet come first within each station.
    .sort((a, b) => Number(fitsDiet(b, profile.dietary)) - Number(fitsDiet(a, profile.dietary)))
  const groups = byStation(shown)

  const toggle = (row: MenuRow) =>
    setPicked((m) => {
      const next = new Map(m)
      if (next.has(row.key)) next.delete(row.key)
      else next.set(row.key, { hall, row })
      return next
    })

  const save = () =>
    onSave(
      [...picked.values()].map(({ hall, row }) => ({
        id: newId(),
        date: dayKey(),
        meal,
        name: rowName(row),
        hall,
        serving: row.serving ?? undefined,
        nutrients: rowNutrients(row),
        loggedAt: Date.now(),
      })),
    )

  const item = (row: MenuRow) => {
    const on = picked.has(row.key)
    const n = rowNutrients(row)
    const warn = allergensIn(row, profile.allergens)
    const unknown = allergensUnknown(row, profile.allergens)
    // No nutrition listed: grayed out and can't be added, since there'd be nothing to count.
    const known = hasNutrition(row)
    return (
      <li key={row.key} className="flex items-center gap-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className={`text-[15px] font-medium ${known ? '' : 'text-ink/40'}`}>{rowName(row)}</p>
          {known ? (
            <p className="mt-0.5 text-[12px] text-muted tabular-nums">
              {n.calories} kcal · P {n.protein ?? '?'}g · C {n.carbs ?? '?'}g · F {n.fat ?? '?'}g
              {n.cholesterol != null && ` · Chol ${n.cholesterol}mg`}
            </p>
          ) : (
            <p className="mt-0.5 text-[12px] text-ink/45 italic">No nutrition info currently available</p>
          )}
          {warn.length > 0 && <p className="mt-0.5 text-[12px] font-semibold text-c-red">Contains {warn.join(', ').toLowerCase()}</p>}
          {unknown.length > 0 && <p className="mt-0.5 text-[12px] font-semibold text-c-orange">{hall} doesn't list {unknown.join(', ').toLowerCase()} for this dish</p>}
        </div>
        <button
          type="button"
          onClick={() => toggle(row)}
          disabled={!known}
          aria-pressed={on}
          aria-label={!known ? `${rowName(row)}: no nutrition info, can't be added` : on ? `Remove ${rowName(row)}` : `Add ${rowName(row)}`}
          className={`grid size-10 shrink-0 place-items-center rounded-full border-2 transition ${
            !known ? 'border-ink/15 text-ink/20' : `active:scale-90 ${on ? 'border-c-green bg-c-green text-white' : 'border-ink text-ink'}`
          }`}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {on ? <path d="M20 6 9 17l-5-5" /> : <path d="M12 5v14M5 12h14" />}
          </svg>
        </button>
      </li>
    )
  }

  const n = picked.size
  return (
    <Page
      background={profile.background}
      footer={
        n > 0 && (
          <PrimaryButton onClick={save}>
            Add {n} item{n === 1 ? '' : 's'} to {meal}
          </PrimaryButton>
        )
      }
    >
      <BackTitle onBack={onBack}>Add to {meal}</BackTitle>

      <SectionLabel>Meal</SectionLabel>
      <Segmented label="Meal" options={MEALS} value={meal} onChange={setMeal} />

      <SectionLabel>Dining hall</SectionLabel>
      <div className="flex flex-wrap gap-2">
        {HALLS.map((h) => (
          <HallButton
            key={h}
            hall={h}
            selected={h === hall}
            closed={closed.includes(h)}
            onClick={() => {
              setHall(h)
              setHallTapped(true)
            }}
          />
        ))}
      </div>
      {closed.length > 0 && (
        <p className="mt-2 text-[13px] text-ink/60">
          {listNames(closed)} {closed.length === 1 ? 'is' : 'are'} closed for the day.
        </p>
      )}

      <label className="mt-4 flex h-12 items-center gap-2.5 rounded-2xl bg-white px-4">
        <svg className="shrink-0 text-muted" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[#9a9a9a]"
          placeholder={`Search ${hall} ${meal.toLowerCase()} menu`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          type="search"
        />
      </label>
      <p className="mt-2 text-[13px] text-ink/70">
        Showing today's {meal.toLowerCase()} at {hall}.{usingSampleMenus && ' Sample menu: Supabase isn\'t connected.'}
      </p>

      <div className="mt-3 space-y-3">
        {menu.status === 'loading' && (
          <p className="rounded-3xl bg-white/70 p-5 text-center text-[14px] text-muted" role="status">
            Loading {hall}'s menu…
          </p>
        )}
        {menu.status === 'error' && (
          <div className="rounded-3xl bg-white/70 p-5 text-center text-[14px] text-muted" role="alert">
            <p>Couldn't load {hall}'s menu. Check your connection.</p>
            <button type="button" onClick={menu.retry} className="mt-2 font-semibold text-c-blue">
              Try again
            </button>
          </div>
        )}
        {menu.status === 'ready' && groups.length === 0 && (
          <p className="rounded-3xl bg-white/70 p-5 text-center text-[14px] text-muted">
            {q
              ? `Nothing matches "${query.trim()}".`
              : hallClosed
                ? `${hall} is closed for the day.`
                : `No ${meal.toLowerCase()} menu for ${hall} today. It may not be posted yet, or ${hall} isn't serving ${meal.toLowerCase()}.`}
          </p>
        )}
        {groups.map(([station, items]) => {
          // While searching, show every match. Otherwise main dishes show and the rest fold under "more".
          const main = q ? items : items.filter(isFeatured)
          const extra = q ? [] : items.filter((r) => !isFeatured(r))
          const openKey = `${hall}|${meal}|${station}`
          const open = expanded.has(openKey)
          return (
            <div key={station} className="rounded-3xl bg-white px-4 pt-3 pb-1">
              <p className="text-[12px] font-semibold tracking-[0.08em] text-muted uppercase">{station}</p>
              <ul className="divide-y divide-line">{(open ? [...main, ...extra] : main).map(item)}</ul>
              {extra.length > 0 && (
                <button
                  type="button"
                  onClick={() => setExpanded((s) => toggleIn(s, openKey))}
                  aria-expanded={open}
                  className={`w-full py-3 text-left text-[14px] font-semibold text-c-blue ${main.length || open ? 'border-t border-line' : ''}`}
                >
                  {open ? 'Show less' : main.length ? `${extra.length} more item${extra.length === 1 ? '' : 's'}` : `Show ${extra.length} item${extra.length === 1 ? '' : 's'}`}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </Page>
  )
}

function toggleIn(set: Set<string>, key: string): Set<string> {
  const next = new Set(set)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  return next
}

/** "Frank", "Frank and Hoch", "Frank, Hoch and Collins". */
function listNames(names: string[]): string {
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** A dining hall button in the hall's own color. Closed halls are grayed out whatever their color. */
function HallButton({ hall, selected, closed, onClick }: { hall: Hall; selected: boolean; closed: boolean; onClick: () => void }) {
  const color = HALL_COLORS[hall]
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={closed}
      onClick={onClick}
      className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border-2 px-3.5 text-[14px] font-semibold transition ${
        closed ? 'border-line bg-white/50 font-medium text-ink/35' : `active:scale-[0.97] ${selected ? `${color.on} shadow-sm` : color.off}`
      }`}
    >
      {hall}
      {closed && <span className="text-[12px] font-normal">· Closed</span>}
    </button>
  )
}
