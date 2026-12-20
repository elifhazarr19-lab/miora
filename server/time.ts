/** Model yalnızca duvar saati yazar; saat dilimi hesabını kod yapar. */
const parts = (ms: number, timeZone: string) => {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(ms)
  const get = (type: string) => p.find((x) => x.type === type)!.value
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}

export const instantToLocal = (iso: string, timeZone: string) => parts(Date.parse(iso), timeZone)

/** "2027-01-15T09:00" gibi yerel zamanı UTC ana çevirir. Takvimde olmayan günler null döner. */
export function localToInstant(local: string, timeZone: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null
  const wall = Date.parse(`${local}:00Z`)
  if (Number.isNaN(wall) || new Date(wall).toISOString().slice(0, 16) !== local) return null
  let guess = wall
  for (let i = 0; i < 2; i++) guess += wall - Date.parse(`${parts(guess, timeZone)}:00Z`)
  return new Date(guess).toISOString()
}

// \b Türkçe harfleri harf saymaz ("üç" gibi); sınırlar bu yüzden \p{L} ile yazılır.
const DATE_WORDS = /\d|ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık|pazar|salı|çarşamba|perşembe|cuma|bugün|yarın|öbür|akşam|gece|hafta|saat|dakika|bayram|ramazan|noel|yılbaşı|sevgililer|anneler günü|babalar günü|(?<!\p{L})(ay|ayın|aya|ayda|yıl\p{L}*|sene\p{L}*|(bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|yirmi|otuz|kırk|elli|altmış|yetmiş|seksen|doksan|yüz)\s+(gün|ay|yıl)\p{L}*)(?!\p{L})/u
/** Kullanıcı herhangi bir zaman söylemiş mi? Söylemediyse modelin verdiği tarih uydurmadır. */
export const mentionsTime = (text: string) => DATE_WORDS.test(text.toLocaleLowerCase('tr-TR'))
