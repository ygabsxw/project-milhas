import { useState, type FormEvent } from 'react'
import { credentialClient } from '../lib/cloud'
import { Field } from './ui'

type Step = 'login' | 'signup' | 'verify' | 'forgot' | 'reset'

const submitLabels: Record<Step, string> = {
  login: 'Entrar',
  signup: 'Criar conta',
  verify: 'Confirmar e-mail',
  forgot: 'Enviar código',
  reset: 'Salvar nova senha',
}

export function CredentialLogin({ onLogin }: { onLogin: () => Promise<void> }) {
  const [step, setStep] = useState<Step>('login')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const client = credentialClient
  if (!client) return null

  function navigate(next: Step, feedback = '') {
    setStep(next)
    setError('')
    setMessage(feedback)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client || busy) return
    const form = new FormData(event.currentTarget)
    const address = String(form.get('email') ?? email).trim()
    const password = String(form.get('password') ?? '')
    const otp = String(form.get('otp') ?? '').trim()
    setEmail(address)
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (step === 'login') {
        const { error: problem } = await client.signIn.email({ email: address, password })
        if (problem?.code === 'EMAIL_NOT_VERIFIED') {
          navigate('verify', 'Confirme seu e-mail para entrar. Você pode solicitar um novo código.')
          return
        }
        if (problem) throw problem
        await onLogin()
      } else if (step === 'signup') {
        const { error: problem } = await client.signUp.email({
          email: address,
          password,
          name: String(form.get('name') ?? '').trim(),
        })
        if (problem) throw problem
        navigate('verify', 'Confira o código enviado ao seu e-mail.')
      } else if (step === 'verify') {
        const { error: problem } = await client.emailOtp.verifyEmail({ email: address, otp })
        if (problem) throw problem
        navigate('login', 'E-mail confirmado. Entre com sua senha.')
      } else if (step === 'forgot') {
        const { error: problem } = await client.emailOtp.requestPasswordReset({ email: address })
        if (problem) throw problem
        navigate('reset', 'Se o e-mail estiver cadastrado, você receberá um código.')
      } else {
        const { error: problem } = await client.emailOtp.resetPassword({ email: address, otp, password })
        if (problem) throw problem
        navigate('login', 'Senha atualizada. Entre com a nova senha.')
      }
    } catch {
      setError(
        step === 'login'
          ? 'Não foi possível entrar. Confira o e-mail e a senha.'
          : step === 'verify' || step === 'reset'
            ? 'Não foi possível confirmar o código. Confira se ele está correto e dentro do prazo.'
            : 'Não foi possível concluir agora. Se você já tem conta, tente entrar ou recuperar a senha.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function resend() {
    if (!client || busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { error: problem } = await client.emailOtp.sendVerificationOtp({
        email,
        type: 'email-verification',
      })
      if (problem) throw problem
      setMessage('Se a conta precisar de confirmação, você receberá um novo código.')
    } catch {
      setError('Não foi possível enviar outro código agora. Aguarde e tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  const code = step === 'verify' || step === 'reset'
  return (
    <div className="stack">
      {step !== 'login' && <h2>{submitLabels[step]}</h2>}
      <form key={step} className="stack" onSubmit={submit}>
        {step === 'signup' && (
          <Field label="Nome" name="name" autoComplete="name" maxLength={120} required />
        )}
        {code ? (
          <p>Enviado para {email}.</p>
        ) : (
          <Field
            label="E-mail"
            name="email"
            type="email"
            autoComplete="username"
            defaultValue={email}
            required
          />
        )}
        {code && (
          <Field
            label="Código"
            name="otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
          />
        )}
        {(step === 'login' || step === 'signup' || step === 'reset') && (
          <Field
            label={step === 'reset' ? 'Nova senha' : 'Senha'}
            name="password"
            type="password"
            autoComplete={step === 'login' ? 'current-password' : 'new-password'}
            minLength={step === 'login' ? undefined : 8}
            maxLength={128}
            required
          />
        )}
        <button className="btn" type="submit" disabled={busy}>
          {busy ? 'Aguarde…' : submitLabels[step]}
        </button>
      </form>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="row">
        {step === 'login' ? (
          <>
            <button className="more" type="button" onClick={() => navigate('signup')}>
              Criar conta
            </button>
            <button className="more" type="button" onClick={() => navigate('forgot')}>
              Esqueci a senha
            </button>
          </>
        ) : (
          <button className="more" type="button" disabled={busy} onClick={() => navigate('login')}>
            Voltar para entrar
          </button>
        )}
        {step === 'verify' && (
          <button className="more" type="button" disabled={busy} onClick={() => void resend()}>
            Reenviar código
          </button>
        )}
      </div>
    </div>
  )
}
