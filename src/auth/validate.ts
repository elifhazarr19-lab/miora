export type Mode = 'login' | 'register'
export interface Fields { name: string; email: string; password: string }
export type FieldErrors = Partial<Record<keyof Fields, string>>

export function validate(mode: Mode, f: Fields): FieldErrors {
  const errors: FieldErrors = {}
  if (mode === 'register' && !f.name.trim()) errors.name = 'Sana nasıl sesleneyim?'
  if (!f.email.trim()) errors.email = 'E-posta adresini yaz.'
  else if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) errors.email = 'Adres eksik görünüyor. Örnek: ad@site.com'
  if (!f.password) errors.password = 'Şifreni yaz.'
  else if (mode === 'register' && f.password.length < 8) errors.password = `En az 8 karakter gerekli, ${8 - f.password.length} karakter daha ekle.`
  return errors
}

export function authErrorText(code: string | undefined): string {
  switch (code) {
    case 'invalid_credentials': return 'E-posta veya şifre eşleşmedi. Yeniden dener misin?'
    case 'user_already_exists':
    case 'email_exists': return 'Bu adresle bir hesap zaten var. Giriş yapmayı dene.'
    case 'weak_password': return 'Bu şifre kolay tahmin edilir. Daha uzun ya da farklı bir şifre seç.'
    case 'email_address_invalid': return 'Bu e-posta adresi kabul edilmedi. Başka bir adres dene.'
    case 'email_not_confirmed': return 'Önce e-posta adresini doğrulaman gerekiyor.'
    case 'signup_disabled': return 'Yeni kayıtlar şu an kapalı.'
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit': return 'Çok fazla deneme yapıldı. Birkaç dakika bekleyip yeniden dene.'
    case 'validation_failed': return 'Bilgiler kabul edilmedi. E-posta adresini kontrol edip yeniden dene.'
    case undefined: return 'Sunucuya ulaşamadım. Bağlantını kontrol edip yeniden dene.'
    // Sunucu yanıt verdi ama beklenmeyen bir nedenle reddetti: bağlantıyı suçlama, kodu göster.
    default: return `Sunucu isteği tamamlayamadı. Biraz sonra yeniden dene. (Kod: ${code})`
  }
}
