import { useEffect, useState } from 'react'
import { initialData, TRACKABLES, type Hall, type Meal, type OnboardingData, type TrackableId } from './onboarding'

/** Nutrient amounts for one serving or one day. Missing means the menu didn't list it. */
export type Nutrients = Partial<Record<TrackableId, number>>

export interface LogEntry {
  id: string
  /** Local calendar day, YYYY-MM-DD. */
  date: string
  meal: Meal
  name: string
  /** Dining hall for menu items; undefined for food typed in by hand. */
  hall?: Hall
  /** Free-text "where from" for food typed in by hand. */
  where?: string
  serving?: string
  nutrients: Nutrients
  loggedAt: number
}

/** A food typed in by hand and saved so it can be logged again in one tap. */
export interface MyFood {
  id: string
  name: string
  where?: string
  serving?: string
  nutrients: Nutrients
}

/** The user's settings. The password never leaves the sign-up form. */
export type Profile = Omit<OnboardingData, 'password'>

export interface AppState {
  profile: Profile
  /** True once onboarding is finished or the user logged in. */
  signedIn: boolean
  /** The Supabase account this data belongs to; undefined before login, or when running without Supabase. */
  userId?: string
  logs: LogEntry[]
  myFoods: MyFood[]
}

// Each account's logs and settings are saved under their own key, so two people
// sharing a phone never see each other's meals. The plain key holds the signed-out
// state (and everything from before accounts were real).
const KEY = '5cfit:v1'
const keyFor = (userId?: string) => (userId ? `${KEY}:${userId}` : KEY)

export const emptyState: AppState = {
  profile: withoutPassword(initialData),
  signedIn: false,
  logs: [],
  myFoods: [],
}

export function withoutPassword(data: OnboardingData): Profile {
  const { password: _password, ...profile } = data
  return profile
}

/** The current state: the last account that was logged in here, else the signed-out state. */
function load(): AppState {
  const current = read(KEY_CURRENT_USER)
  return (current && loadFor(current)) || loadFor(undefined) || emptyState
}

const KEY_CURRENT_USER = `${KEY}:current-user`
const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Saved state for one account (or the signed-out state), or null if there's none on this device. */
export function loadFor(userId: string | undefined): AppState | null {
  try {
    const raw = read(keyFor(userId))
    if (!raw) return null
    const saved = JSON.parse(raw) as Partial<AppState>
    // Merge over defaults so settings added later get a value for older saves.
    return {
      ...emptyState,
      ...saved,
      profile: {
        ...emptyState.profile,
        ...saved.profile,
        goals: { ...emptyState.profile.goals, ...saved.profile?.goals },
      },
    }
  } catch {
    return null
  }
}

/** Clear the signed-out state, once its meals have moved into an account. */
export function forgetSignedOut() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // nothing saved, nothing to clear
  }
}

/** App state, saved to localStorage on every change so logs survive a refresh. */
export function useAppState() {
  const [state, setState] = useState<AppState>(load)
  useEffect(() => {
    try {
      localStorage.setItem(keyFor(state.userId), JSON.stringify(state))
      if (state.userId) localStorage.setItem(KEY_CURRENT_USER, state.userId)
      else localStorage.removeItem(KEY_CURRENT_USER)
    } catch {
      // Private mode or storage full: keep working in memory.
    }
  }, [state])
  return [state, setState] as const
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function dayKey(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function addDays(d: Date, n: number): Date {
  const out = new Date(d)
  out.setDate(out.getDate() + n)
  return out
}

export function sumNutrients(entries: { nutrients: Nutrients }[]): Record<TrackableId, number> {
  const total = Object.fromEntries(TRACKABLES.map((t) => [t.id, 0])) as Record<TrackableId, number>
  for (const e of entries) for (const t of TRACKABLES) total[t.id] += e.nutrients[t.id] ?? 0
  return total
}

/** Days in a row with at least one meal logged, counting back from today (or yesterday if today is still empty). */
export function streak(logs: LogEntry[], today = new Date()): number {
  const days = new Set(logs.map((l) => l.date))
  let d = days.has(dayKey(today)) ? today : addDays(today, -1)
  let n = 0
  while (days.has(dayKey(d))) {
    n++
    d = addDays(d, -1)
  }
  return n
}

/** The meal you're most likely logging right now. */
export function mealForNow(now = new Date()): Meal {
  const h = now.getHours()
  const weekend = now.getDay() === 0 || now.getDay() === 6
  if (h < 10) return weekend ? 'Brunch' : 'Breakfast'
  if (h < 15) return weekend ? 'Brunch' : 'Lunch'
  return 'Dinner'
}
