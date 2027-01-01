import { useState, type FormEvent } from 'react'
import { credentialClient } from '../lib/cloud'
import { Field } from '../app/ui'

type Mode = 'summary' | 'password' | 'code' | 'updated-by-code'

export function AccountSecurity({ email }: { email?: string }) {
  const [mode, setMode] = useState<Mode>('summary')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const client = credentialClient
  if (!client || !email) return null

  function open(next: Mode) {
    setMode(next)
    setError('')
    setStatus('')
  }

  async function sendCode() {
    if (!client || !email || busy) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const { error: problem } = await client.emailOtp.requestPasswordReset({ email })
      if (problem) throw problem
      open('code')
      setStatus('Confira o código de recuperação no seu e-mail.')
    } catch {
      setError('Não foi possível enviar o código agora. Tente novamente em instantes.')
    } finally {
      setBusy(false)
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client || !email || busy) return
    const fields = new FormData(event.currentTarget)
    const newPassword = String(fields.get('password') ?? '')
    if (newPassword !== fields.get('confirm')) {
      setError('As senhas não coincidem.')
      return
    }

    setStatus('')
    setError('')
    setBusy(true)
    try {
      if (mode === 'password') {
        const { error: problem } = await client.changePassword({
          currentPassword: String(fields.get('current') ?? ''),
          newPassword,
          revokeOtherSessions: true,
        })
        if (problem) throw problem
        open('summary')
        setStatus('Senha atualizada. As outras sessões foram encerradas.')
      } else {
        const { error: problem } = await client.emailOtp.resetPassword({
          email,
          password: newPassword,
          otp: String(fields.get('code') ?? ''),
        })
        if (problem) throw problem
        open('updated-by-code')
      }
    } catch {
      setError(
        mode === 'password'
          ? 'Não foi possível trocar a senha. Confira a senha atual ou use o código por e-mail.'
          : 'Não foi possível confirmar o código. Confira o valor e o prazo de validade.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel stack" aria-labelledby="account-security-title">
      <div className="stack family-tight">
        <h3 id="account-security-title">Conta e segurança</h3>
        <p className="account-email">
          <small>E-mail da conta</small>
          <br />
          {email}
        </p>
      </div>
      {mode === 'updated-by-code' ? (
        <>
          <p role="status">Senha atualizada. Entre novamente para continuar.</p>
          <div>
            <button type="button" className="btn" onClick={() => location.reload()}>
              Entrar novamente
            </button>
          </div>
        </>
      ) : (
        <>
          {mode !== 'summary' && (
            <form key={mode} className="stack" onSubmit={savePassword}>
              {mode === 'password' ? (
                <Field
                  label="Senha atual"
                  type="password"
                  name="current"
                  autoComplete="current-password"
                  required
                  maxLength={128}
                />
              ) : (
                <>
                  <Field
                    label="Código recebido por e-mail"
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                  />
                  <small>Ao definir a senha por código, você precisará entrar novamente.</small>
                </>
              )}
              <Field
                label="Nova senha"
                type="password"
                name="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
              />
              <Field
                label="Confirmar nova senha"
                type="password"
                name="confirm"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
              />
              <div className="row">
                <button className="btn" disabled={busy}>
                  {busy ? 'Aguarde…' : 'Salvar nova senha'}
                </button>
                <button
                  type="button"
                  className="btn outline"
                  disabled={busy}
                  onClick={() => open('summary')}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
          <div className="row">
            {mode === 'summary' && (
              <button
                type="button"
                className="btn outline"
                disabled={busy}
                onClick={() => open('password')}
              >
                Trocar senha
              </button>
            )}
            <button type="button" className="more" disabled={busy} onClick={() => void sendCode()}>
              {mode === 'code' ? 'Reenviar código' : 'Definir senha por e-mail'}
            </button>
          </div>
          {status && <p role="status">{status}</p>}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </section>
  )
}
