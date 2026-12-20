import { authErrorText } from '../src/auth/validate.ts'

describe('giriş hataları', () => {
  it('yanıt gelmediyse bağlantıyı, beklenmeyen bir ret geldiyse sunucuyu söyler', () => {
    expect(authErrorText(undefined)).toContain('Sunucuya ulaşamadım')
    expect(authErrorText('unexpected_failure')).toContain('unexpected_failure')
    expect(authErrorText('unexpected_failure')).not.toContain('Bağlantı')
  })
  it('bilinen kodlarda ne yapılacağını söyler', () => {
    expect(authErrorText('invalid_credentials')).toContain('eşleşmedi')
    expect(authErrorText('validation_failed')).toContain('E-posta')
  })
})
