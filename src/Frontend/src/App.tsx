import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { authEnabled, fetchProfile, logOut, onSessionChange, saveProfile } from './auth'
import type { Tab } from './components/app'
import { initialData, type Meal, type OnboardingData } from './onboarding'
import { Background } from './screens/Background'
import { CreateAccount } from './screens/CreateAccount'
import { DietAllergens } from './screens/DietAllergens'
import { HallMenu } from './screens/HallMenu'
import { LogIn } from './screens/LogIn'
import { LogStart } from './screens/LogStart'
import { Me } from './screens/Me'
import { NameCollege } from './screens/NameCollege'
import { OwnFood } from './screens/OwnFood'
import { SignUp } from './screens/SignUp'
import { Stats } from './screens/Stats'
import { Today } from './screens/Today'
import { Tracking } from './screens/Tracking'
import { seedDemo } from './demo'
import { emptyState, forgetSignedOut, loadFor, mealForNow, useAppState, withoutPassword, type AppState, type LogEntry, type MyFood, type Profile } from './store'

// Steps after sign-up, in order; the progress bar counts these.
const STEPS = [NameCollege, Background, Tracking, DietAllergens]

type Route =
  | { name: 'signup' }
  | { name: 'login' }
  | { name: 'onboarding'; step: number }
  /** After onboarding: creating the Supabase account (or waiting for its email confirmation). */
  | { name: 'create' }
  | { name: Tab }
  | { name: 'log'; meal: Meal }
  | { name: 'hall'; meal: Meal }
  | { name: 'own'; meal: Meal }

// Screens for people who aren't logged in. Everything else needs an account.
const SIGNED_OUT_ROUTES: Route['name'][] = ['signup', 'login', 'onboarding', 'create']

export default function App() {
  const [state, setState] = useAppState()
  const stateRef = useRef(state)
  stateRef.current = state
  // With real accounts, "signed in" also needs a Supabase user; the session listener below confirms it on load.
  const [route, setRoute] = useState<Route>(() => (state.signedIn && (!authEnabled || state.userId) ? { name: 'today' } : { name: 'signup' }))
  // Onboarding answers live here until the last step, so the password never reaches storage.
  const [draft, setDraft] = useState<OnboardingData>(() => ({ ...initialData, ...state.profile, password: '' }))

  // Follow the Supabase login: on load, after log in or sign up (including the email confirmation link), and on log out.
  const applySession = useCallback(
    async (session: Session | null) => {
      const current = stateRef.current
      if (!session) {
        // Logged out (or the login expired): show the signed-out state, never the last person's meals.
        if (current.userId) setState(loadFor(undefined) ?? emptyState)
        else if (current.signedIn) setState({ ...current, signedIn: false })
        setRoute((r) => (SIGNED_OUT_ROUTES.includes(r.name) ? r : { name: 'signup' }))
        return
      }

      const userId = session.user.id
      let remote: Partial<Profile> | null = null
      try {
        remote = await fetchProfile(userId)
      } catch {
        // Offline: keep going with what's saved on this device.
      }
      const latest = stateRef.current
      let base: AppState
      if (latest.userId === userId) base = latest
      else {
        const saved = loadFor(userId)
        // First login on this device: keep the meals logged before accounts were real, then
        // clear them from the signed-out state so the next person to sign up doesn't get them too.
        base = saved ?? (latest.userId ? emptyState : latest)
        if (!saved && !latest.userId) forgetSignedOut()
      }
      setState({
        ...base,
        userId,
        signedIn: true,
        profile: { ...base.profile, ...remote, email: session.user.email ?? base.profile.email },
      })
      setRoute((r) => (SIGNED_OUT_ROUTES.includes(r.name) ? { name: 'today' } : r))
    },
    [setState],
  )

  useEffect(() => (authEnabled ? onSessionChange(applySession) : undefined), [applySession])

  // Save settings to the account whenever they change (onboarding answers, the Me tab), a moment after the last edit.
  useEffect(() => {
    if (!authEnabled || !state.userId) return
    const userId = state.userId
    const t = setTimeout(() => saveProfile(userId, state.profile).catch(() => {}), 800)
    return () => clearTimeout(t)
  }, [state.userId, state.profile])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route])

  // Visit /?demo to fill two weeks of sample meals, handy for previewing Today and Stats.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (!params.has('demo')) return
    setState((s) => seedDemo(s))
    setRoute({ name: 'today' })
    window.history.replaceState(null, '', window.location.pathname)
  }, [setState])

  const go = (r: Route) => setRoute(r)
  const updateProfile = (patch: Partial<Profile>) => setState((s) => ({ ...s, profile: { ...s.profile, ...patch } }))
  const addLogs = (entries: LogEntry[]) => setState((s) => ({ ...s, logs: [...s.logs, ...entries] }))
  const saveFood = (food: MyFood) => setState((s) => ({ ...s, myFoods: [food, ...s.myFoods.filter((f) => f.name.toLowerCase() !== food.name.toLowerCase())] }))
  const removeLog = (id: string) => setState((s) => ({ ...s, logs: s.logs.filter((l) => l.id !== id) }))
  const onTab = (t: Tab) => go({ name: t })

  switch (route.name) {
    case 'signup':
      return (
        <SignUp
          data={draft}
          update={(p) => setDraft((d) => ({ ...d, ...p }))}
          onNext={() => go({ name: 'onboarding', step: 1 })}
          onLogIn={authEnabled ? () => go({ name: 'login' }) : undefined}
        />
      )
    case 'login':
      return <LogIn email={draft.email} onSignUp={() => go({ name: 'signup' })} />
    case 'create':
      // Email and password problems are fixed on the sign-up screen; the other answers are kept.
      return <CreateAccount data={draft} onBack={() => go({ name: 'signup' })} onLogIn={() => go({ name: 'login' })} />
    case 'onboarding': {
      const Step = STEPS[route.step - 1]
      return (
        <Step
          data={draft}
          update={(p) => setDraft((d) => ({ ...d, ...p }))}
          onBack={() => go(route.step === 1 ? { name: 'signup' } : { name: 'onboarding', step: route.step - 1 })}
          onNext={() => {
            if (route.step < STEPS.length) return go({ name: 'onboarding', step: route.step + 1 })
            if (authEnabled) {
              // Keep the answers on the device too, in case the account's profile can't be read right away.
              setState((s) => ({ ...s, profile: withoutPassword(draft) }))
              return go({ name: 'create' })
            }
            setState((s) => ({ ...s, profile: withoutPassword(draft), signedIn: true }))
            go({ name: 'today' })
          }}
          step={route.step}
          total={STEPS.length}
        />
      )
    }
    case 'today':
      return <Today state={state} onTab={onTab} onLog={(meal) => go({ name: 'log', meal: meal ?? mealForNow() })} addLogs={addLogs} removeLog={removeLog} />
    case 'stats':
      return <Stats state={state} onTab={onTab} />
    case 'me':
      return (
        <Me
          state={state}
          onTab={onTab}
          update={updateProfile}
          onLogOut={() => {
            if (authEnabled) {
              setDraft({ ...initialData, email: state.profile.email, password: '' })
              logOut() // the session listener shows the signed-out state
              return
            }
            setState((s) => ({ ...s, signedIn: false }))
            setDraft({ ...initialData, ...state.profile, password: '' })
            go({ name: 'signup' })
          }}
        />
      )
    case 'log':
      return (
        <LogStart
          background={state.profile.background}
          meal={route.meal}
          onMeal={(meal) => go({ name: 'log', meal })}
          onHall={() => go({ name: 'hall', meal: route.meal })}
          onOther={() => go({ name: 'own', meal: route.meal })}
          onCancel={() => go({ name: 'today' })}
        />
      )
    case 'hall':
      return (
        <HallMenu
          profile={state.profile}
          meal={route.meal}
          onBack={() => go({ name: 'log', meal: route.meal })}
          onSave={(entries) => {
            addLogs(entries)
            go({ name: 'today' })
          }}
        />
      )
    case 'own':
      return (
        <OwnFood
          background={state.profile.background}
          meal={route.meal}
          myFoods={state.myFoods}
          onBack={() => go({ name: 'log', meal: route.meal })}
          onSave={(entry, food) => {
            addLogs([entry])
            if (food) saveFood(food)
            go({ name: 'today' })
          }}
        />
      )
  }
}
