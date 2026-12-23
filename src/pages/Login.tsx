import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { authErrorText, recoveryLinkFailed } from '../lib/auth'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState(recoveryLinkFailed ? 'Sıfırlama bağlantısı geçersiz ya da süresi dolmuş. Yeni bir tane iste.' : '')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr(''); setInfo('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setErr(authErrorText(error))
    setBusy(false)
  }

  const forgot = async () => {
    setErr(''); setInfo('')
    if (!email.trim()) return setErr('Önce e-posta adresini yaz, sonra tekrar bas.')
    setBusy(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin })
    if (error) setErr(authErrorText(error))
    else setInfo('Bu adresle bir hesap varsa sıfırlama bağlantısı gönderildi. Spam klasörüne de bak.')
    setBusy(false)
  }

  return (
    <div className="login">
      <form className="box" onSubmit={submit}>
        <span className="ws-icon" style={{ width: 36, height: 36, fontSize: 18, borderRadius: 8 }}>P</span>
        <h1>Parobita</h1>
        <p className="muted" style={{ marginTop: 0, marginBottom: 20 }}>Hesabınla giriş yap.</p>
        <div className="field"><label>E-posta</label>
          <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="field"><label>Şifre</label>
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        {err && <div className="err">{err}</div>}
        {info && <p className="muted" role="status" style={{ fontSize: 13, margin: '8px 0' }}>{info}</p>}
        <button className="btn primary big" style={{ width: '100%' }} disabled={busy}>Giriş yap</button>
        <button type="button" className="btn ghost" style={{ width: '100%', marginTop: 8 }} disabled={busy} onClick={forgot}>Şifremi unuttum</button>
      </form>
    </div>
  )
}
