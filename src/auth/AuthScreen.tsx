import { useRef, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ClothDrawing, Wordmark } from '../ui/Brand.tsx'
import { authErrorText, validate, type FieldErrors, type Fields, type Mode } from './validate.ts'

export function AuthScreen({ client }: { client: SupabaseClient | null }) {
  const [mode, setMode] = useState<Mode>('login')
  const [fields, setFields] = useState<Fields>({ name: '', email: '', password: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'error' | 'info'; text: string } | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const register = mode === 'register'

  const set = (key: keyof Fields, value: string) => {
    setFields((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const switchMode = (next: Mode) => {
    setMode(next)
    setErrors({})
    setNotice(null)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const found = validate(mode, fields)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      form.current?.querySelector<HTMLInputElement>(`[name=${first}]`)?.focus()
      return
    }
    if (!client) return
    setBusy(true)
    setNotice(null)
    try {
      const email = fields.email.trim()
      const { data, error } = register
        ? await client.auth.signUp({ email, password: fields.password, options: { data: { name: fields.name.trim() } } })
        : await client.auth.signInWithPassword({ email, password: fields.password })
      if (error) setNotice({ tone: 'error', text: authErrorText(error.code) })
      else if (!data.session) setNotice({ tone: 'info', text: 'Hesabın açıldı. E-postana gelen bağlantıyla doğrulayıp giriş yapabilirsin.' })
    } catch {
      setNotice({ tone: 'error', text: authErrorText(undefined) })
    } finally {
      setBusy(false)
    }
  }

  const field = (key: keyof Fields, label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div className="field">
      <label htmlFor={`auth-${key}`}>{label}</label>
      <div className="field-box">
        <input
          id={`auth-${key}`} name={key} value={fields[key]} onChange={(e) => set(key, e.target.value)}
          aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `auth-${key}-error` : undefined} {...props}
        />
        {key === 'password' && (
          <button type="button" className="text-button" aria-pressed={visible} aria-label={visible ? 'Şifreyi gizle' : 'Şifreyi göster'} onClick={() => setVisible((v) => !v)}>
            {visible ? 'Gizle' : 'Göster'}
          </button>
        )}
      </div>
      {errors[key] && <p id={`auth-${key}-error`} className="field-error">{errors[key]}</p>}
    </div>
  )

  return (
    <main className="auth">
      <section className="auth-story">
        <Wordmark />
        <div>
          <p className="auth-line">Yaz,<br />yerine <em>serilsin.</em></p>
          <p className="auth-sub">Sınavına geri sayım, bugüne bir liste, aklındakine bir not. Ne istediğini söyle; önce gör, beğenirsen tuvalinde kalsın.</p>
        </div>
        <ClothDrawing />
      </section>
      <section className="auth-panel">
        <form ref={form} onSubmit={submit} noValidate>
          <h1>{register ? 'Kendi tuvalini aç' : 'Tuvaline dön'}</h1>
          {!client && (
            <p className="notice notice--error" role="alert">Giriş sistemi henüz bağlanmadı: Supabase ayarları eksik.</p>
          )}
          {register && field('name', 'Adın', { autoComplete: 'given-name', maxLength: 40 })}
          {field('email', 'E-posta', { type: 'email', autoComplete: 'email', inputMode: 'email' })}
          {field('password', 'Şifre', { type: visible ? 'text' : 'password', autoComplete: register ? 'new-password' : 'current-password' })}
          {notice && <p className={`notice notice--${notice.tone}`} role="alert">{notice.text}</p>}
          <button className="button button--primary button--wide" disabled={busy || !client} aria-busy={busy}>
            {busy ? (register ? 'Tuvalin açılıyor…' : 'Giriş yapılıyor…') : register ? 'Hesap aç' : 'Giriş yap'}
          </button>
          <p className="auth-switch">
            {register ? 'Zaten bir tuvalin var mı?' : 'İlk kez mi geldin?'}{' '}
            <button type="button" className="text-button" onClick={() => switchMode(register ? 'login' : 'register')}>
              {register ? 'Giriş yap' : 'Hesap aç'}
            </button>
          </p>
        </form>
      </section>
    </main>
  )
}
