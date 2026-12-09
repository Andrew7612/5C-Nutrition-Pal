import { useState } from 'react'
import { friendlyError, logIn } from '../auth'
import { Logo } from '../components/Logo'
import { PrimaryButton, Screen } from '../components/ui'
import { isValidEmail } from '../onboarding'
import { inputClass } from './SignUp'

/** Log in to an existing account. On success the session listener in App takes over and opens Today. */
export function LogIn({ email: startEmail, onSignUp }: { email: string; onSignUp: () => void }) {
  const [email, setEmail] = useState(startEmail)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const valid = isValidEmail(email) && password.length > 0

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (!valid || busy) return
        setBusy(true)
        setError('')
        try {
          await logIn(email, password)
        } catch (err) {
          setError(friendlyError(err))
          setBusy(false)
        }
      }}
    >
      <Screen
        footer={
          <>
            <PrimaryButton type="submit" disabled={!valid || busy}>
              {busy ? 'Logging in…' : 'Log in'}
            </PrimaryButton>
            <button type="button" onClick={onSignUp} className="mt-3 block w-full text-center text-[15px] font-medium text-c-blue">
              New here? Create an account
            </button>
          </>
        }
      >
        <div className="flex flex-col items-center pt-12 text-center">
          <Logo />
          <h1 className="mt-4 font-display text-[40px] font-extrabold tracking-tight">Welcome back</h1>
          <p className="mt-2 max-w-64 text-[16px] text-muted">Log in to pick up where you left off.</p>
        </div>

        <label className="mt-10 block">
          <span className="mb-2 block text-[14px] font-semibold">Email</span>
          <input
            className={inputClass}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="mt-4 block">
          <span className="mb-2 block text-[14px] font-semibold">Password</span>
          <input
            className={inputClass}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="mt-3 text-[13px] text-c-red">
            {error}
          </p>
        )}
      </Screen>
    </form>
  )
}
