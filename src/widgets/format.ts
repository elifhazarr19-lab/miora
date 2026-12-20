const DAY = 86_400_000
export const pad = (n: number) => String(n).padStart(2, '0')

export function remaining(target: string, now: number) {
  const ms = Math.max(0, Date.parse(target) - now)
  return {
    done: ms === 0,
    days: Math.floor(ms / DAY),
    hours: Math.floor(ms / 3_600_000) % 24,
    minutes: Math.floor(ms / 60_000) % 60,
    seconds: Math.floor(ms / 1000) % 60,
  }
}

export function elapsedRatio(from: string, to: string, now: number) {
  const start = Date.parse(from)
  return Math.min(1, Math.max(0, (now - start) / (Date.parse(to) - start)))
}

export const formatTarget = (iso: string) =>
  new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

export const formatNumber = (n: number) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(n)

const CITIES: Record<string, string> = { Istanbul: 'İstanbul', London: 'Londra', Moscow: 'Moskova', Athens: 'Atina', Rome: 'Roma', Vienna: 'Viyana', Cairo: 'Kahire', Seoul: 'Seul', Singapore: 'Singapur', Brussels: 'Brüksel', Baku: 'Bakü' }
export function zoneCity(zone: string) {
  const city = (zone.split('/').pop() ?? zone).replaceAll('_', ' ')
  return CITIES[city] ?? city
}

export function zonedTime(now: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('tr-TR', { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  return { hour: get('hour'), minute: get('minute'), second: get('second') }
}
