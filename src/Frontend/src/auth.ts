import type { AuthError, Session } from '@supabase/supabase-js'
import type { OnboardingData } from './onboarding'
import { withoutPassword, type Profile } from './store'
import { supabase } from './supabase'

/**
 * Accounts go through Supabase Auth: it checks emails and passwords, sends the
 * confirmation email (if that's turned on in the dashboard) and keeps people
 * logged in. App settings live in the `profiles` table (supabase/profiles.sql),
 * one row per account that only its owner can read or change.
 *
 * Without the Supabase env vars, `authEnabled` is false and the app keeps its
 * old local-only behavior, so `npm run dev` still works with no setup.
 */
export const authEnabled = supabase != null

// ---- Profile <-> profiles row ----------------------------------------------

type ProfileRow = { first_name: string | null; college: string | null; settings: Record<string, unknown> | null }

/** Everything but email, name and college goes in the settings column. Email lives in Supabase Auth. */
function toRow(profile: Profile): ProfileRow {
  const { email: _email, firstName, college, ...settings } = profile
  return { first_name: firstName || null, college: college ?? null, settings }
}

function fromRow(row: ProfileRow): Partial<Profile> {
  return {
    ...(row.settings ?? {}),
    ...(row.first_name ? { firstName: row.first_name } : {}),
    ...(row.college ? { college: row.college as Profile['college'] } : {}),
  }
}

// ---- Errors ----------------------------------------------------------------

/** Supabase's error messages, said the way the app says things. */
export function friendlyError(error: unknown): string {
  const message = (error as AuthError | Error | undefined)?.message ?? ''
  if (/invalid login credentials/i.test(message)) return "That email and password don't match an account."
  if (/email not confirmed/i.test(message)) return 'Confirm your email first: open the link we sent you, then log in.'
  if (/already registered|already been registered/i.test(message)) return 'There’s already an account with that email. Log in instead.'
  if (/rate limit|too many/i.test(message)) return 'Too many tries. Wait a minute and try again.'
  if (/password/i.test(message)) return message
  if (/fetch|network/i.test(message)) return 'Can’t reach the server. Check your connection and try again.'
  return message || 'Something went wrong. Try again.'
}

// ---- Account actions ---------------------------------------------------------

export type SignUpResult =
  | { kind: 'signed-in' }
  /** Email confirmation is on: the account exists, but the user has to open the link we emailed. */
  | { kind: 'confirm-email'; email: string }

/** Create the account at the end of onboarding. The answers ride along and become the profiles row. */
export async function signUp(data: OnboardingData): Promise<SignUpResult> {
  const email = data.email.trim()
  const row = toRow({ ...withoutPassword(data), email })
  const { data: res, error } = await supabase!.auth.signUp({
    email,
    password: data.password,
    options: {
      // Where the confirmation link sends people back to: this site. The URL must be
      // allowed under Supabase -> Authentication -> URL Configuration.
      emailRedirectTo: window.location.origin,
      data: row,
    },
  })
  if (error) throw error
  // With confirmation on, Supabase hides whether an email is taken: it "succeeds" with no identities.
  if (res.user && res.user.identities?.length === 0) throw new Error('User already registered')
  return res.session ? { kind: 'signed-in' } : { kind: 'confirm-email', email }
}

export async function logIn(email: string, password: string): Promise<void> {
  const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw error
}

export async function logOut(): Promise<void> {
  await supabase!.auth.signOut()
}

/** The signed-in user's saved settings, or null if they have no profiles row yet. */
export async function fetchProfile(userId: string): Promise<Partial<Profile> | null> {
  const { data, error } = await supabase!.from('profiles').select('first_name, college, settings').eq('id', userId).maybeSingle()
  if (error) throw error
  return data ? fromRow(data as ProfileRow) : null
}

/** Save settings (after onboarding answers change in the Me tab). Creates the row if it's missing. */
export async function saveProfile(userId: string, profile: Profile): Promise<void> {
  const { error } = await supabase!.from('profiles').upsert({ id: userId, ...toRow(profile) })
  if (error) throw error
}

/** Calls back with the current session on load, and again on every log in and log out. */
export function onSessionChange(callback: (session: Session | null) => void): () => void {
  const { data } = supabase!.auth.onAuthStateChange((_event, session) => {
    // Supabase warns against awaiting its own calls inside this callback, so hand off first.
    setTimeout(() => callback(session), 0)
  })
  return () => data.subscription.unsubscribe()
}
