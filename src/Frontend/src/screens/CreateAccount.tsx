import { useEffect, useRef, useState } from 'react'
import { friendlyError, signUp } from '../auth'
import { Logo } from '../components/Logo'
import { PrimaryButton, Screen } from '../components/ui'
import type { OnboardingData } from '../onboarding'

type Status = { kind: 'working' } | { kind: 'confirm-email'; email: string } | { kind: 'error'; message: string; taken: boolean }

/**
 * Shown after the last onboarding step: creates the Supabase account with the onboarding
 * answers. If the account signs in right away, the session listener in App opens Today;
 * if email confirmation is on, this screen asks the user to open the link.
 */
export function CreateAccount({ data, onBack, onLogIn }: { data: OnboardingData; onBack: () => void; onLogIn: () => void }) {
  const [status, setStatus] = useState<Status>({ kind: 'working' })
  const [attempt, setAttempt] = useState(0)
  const started = useRef(-1)

  useEffect(() => {
    if (started.current === attempt) return // React dev mode runs effects twice; sign up only once per attempt
    started.current = attempt
    setStatus({ kind: 'working' })
    signUp(data).then(
      (res) => res.kind === 'confirm-email' && setStatus(res),
      (err) => {
        const message = friendlyError(err)
        setStatus({ kind: 'error', message, taken: /already an account/.test(message) })
      },
    )
  }, [attempt, data])

  if (status.kind === 'working') {
    return (
      <Screen>
        <div className="flex flex-col items-center pt-32 text-center">
          <Logo />
          <p className="mt-6 text-[17px] font-semibold">Creating your account…</p>
        </div>
      </Screen>
    )
  }

  if (status.kind === 'confirm-email') {
    return (
      <Screen footer={<PrimaryButton onClick={onLogIn}>I confirmed it, log me in</PrimaryButton>}>
        <div className="flex flex-col items-center pt-24 text-center">
          <Logo />
          <h1 className="mt-6 font-display text-[32px] leading-tight font-extrabold tracking-tight">Check your email</h1>
          <p className="mt-3 max-w-72 text-[16px] text-muted">
            We sent a link to <span className="font-semibold text-ink">{status.email}</span>. Open it to confirm your account, and you'll land back here logged in.
          </p>
          <p className="mt-4 max-w-72 text-[14px] text-muted">Don't see it? Check your spam folder.</p>
        </div>
      </Screen>
    )
  }

  return (
    <Screen
      footer={
        <>
          {status.taken ? (
            <PrimaryButton onClick={onLogIn}>Log in instead</PrimaryButton>
          ) : (
            <PrimaryButton onClick={() => setAttempt((n) => n + 1)}>Try again</PrimaryButton>
          )}
          <button type="button" onClick={onBack} className="mt-3 block w-full text-center text-[15px] font-medium text-c-blue">
            Go back
          </button>
        </>
      }
    >
      <div className="flex flex-col items-center pt-24 text-center">
        <Logo />
        <h1 className="mt-6 font-display text-[32px] leading-tight font-extrabold tracking-tight">Couldn't create your account</h1>
        <p role="alert" className="mt-3 max-w-72 text-[16px] text-c-red">
          {status.message}
        </p>
      </div>
    </Screen>
  )
}
