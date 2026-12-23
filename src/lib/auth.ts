// Şifre sıfırlama linkinden gelindi mi? supabase-js adresteki hash’i temizlemeden önce, modül yüklenirken okunur.
const hash = typeof window === 'undefined' ? '' : window.location.hash.replace(/^#/, '')
const params = new URLSearchParams(hash)

export const openedFromRecovery = params.get('type') === 'recovery' && params.has('access_token')
export const recoveryLinkFailed = params.has('error_code') || params.has('error')

/** Giriş hatasını gerçek sebebiyle yazar; bağlantı sorunu "şifre hatalı" diye görünmesin. */
export function authErrorText(error: { code?: string; status?: number; message: string }): string {
  if (error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message)) return 'E-posta veya şifre hatalı.'
  if (error.code === 'email_not_confirmed' || /not confirmed/i.test(error.message)) return 'E-posta adresin henüz onaylanmadı. Gelen kutunu kontrol et.'
  if (error.status === 429 || /rate limit/i.test(error.message)) return 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.'
  if (error.code === 'same_password') return 'Yeni şifre eskisiyle aynı olamaz.'
  if (error.code === 'weak_password') return 'Bu şifre çok zayıf. Daha uzun bir şifre seç.'
  if (!error.status || error.status >= 500 || /fetch|network|load failed/i.test(error.message)) return 'Sunucuya ulaşılamadı. Şifrenle ilgili değil; bağlantını kontrol edip tekrar dene.'
  return `İşlem tamamlanamadı (${error.code ?? error.status}).`
}
