import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { authErrorText } from '../lib/auth'

/** Sıfırlama linkiyle gelen kullanıcı CRM'e girmeden önce yeni şifresini belirler. */
export default function NewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr('')
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setErr(authErrorText(error))
    else onDone()
  }

  return (
    <div className="login">
      <form className="box" onSubmit={submit}>
        <h1>Yeni şifre</h1>
        <div className="field"><label htmlFor="new-pw">Yeni şifren (en az 8 karakter)</label>
          <input id="new-pw" className="input" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        {err && <div className="err">{err}</div>}
        <button className="btn primary big" style={{ width: '100%' }} disabled={busy}>Kaydet ve gir</button>
      </form>
    </div>
  )
}
