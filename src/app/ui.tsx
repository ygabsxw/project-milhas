import { useEffect, useRef, type ReactNode, type InputHTMLAttributes } from 'react'
import { ArrowRight, Bookmark, X, Plus, ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useApp } from './store'
import { safeLink } from '../domain/model'
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const { msg } = useApp()
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal">
        <div className="between">
          <h2>{title}</h2>
          <button type="button" className="icon" onClick={close} aria-label="Fechar">
            <X />
          </button>
        </div>
        {children}
        {msg && (
          <p role="status" className="dialog-msg">
            {msg}
          </p>
        )}
      </div>
    </dialog>
  )
}
export function Field({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label>
      {label}
      <input min={props.type === 'number' ? 0 : undefined} {...props} />
    </label>
  )
}
export function Select({
  label,
  options,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; options: Record<string, string> }) {
  return (
    <label>
      {label}
      <select {...props}>
        {Object.entries(options).map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Save({ id }: { id: string }) {
  const { tracking, track, flash } = useApp()
  const saved = !!tracking(id)?.saved
  return (
    <button
      className="icon save"
      aria-label={saved ? 'Remover dos salvos' : 'Salvar oferta'}
      aria-pressed={saved}
      onClick={async () => {
        if (await track(id, { saved: !saved })) flash(saved ? 'Removida dos salvos' : 'Oferta salva')
      }}
    >
      <Bookmark fill={saved ? 'currentColor' : 'none'} />
    </button>
  )
}
export function External({
  url,
  children = 'Abrir fonte',
  primary,
}: {
  url?: string
  children?: ReactNode
  primary?: boolean
}) {
  return safeLink(url) ? (
    <a className={primary ? 'btn' : 'btn outline'} href={safeLink(url)} target="_blank" rel="noreferrer">
      {children}
      <ExternalLink size={16} />
    </a>
  ) : null
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}
export function Section({
  title,
  link,
  text = 'Ver todas',
}: {
  title: string
  link?: string
  text?: string
}) {
  return (
    <div className="between section">
      <h2>{title}</h2>
      {link && (
        <Link className="more" to={link}>
          {text}
          <ArrowRight size={17} />
        </Link>
      )}
    </div>
  )
}
export function Add({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link className="btn" to={to}>
      <Plus size={18} />
      {children}
    </Link>
  )
}
export const entries = (form: HTMLFormElement) => {
  const data = new FormData(form)
  return (key: string) => String(data.get(key) ?? '').trim()
}
export const integer = (s: string) => (/^\d{1,12}$/.test(s) ? Number(s) : undefined)
export const localTime = (iso?: string) =>
  iso
    ? new Date(Date.parse(iso) - new Date(iso).getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    : ''
export const utcTime = (value: string) => (value ? new Date(value).toISOString() : undefined)
