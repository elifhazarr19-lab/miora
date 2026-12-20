/**
 * Kullanıcı başına istek sınırı. Sayaç bellektedir: sunucu örneği yenilenirse sıfırlanır ve
 * aynı anda çalışan örnekler birbirini görmez. Kesin sınır değil, kotayı koruyan ilk frendir.
 */
export interface Limiter { take(userId: string, now: number): boolean }

export function createLimiter(perMinute = 10, perDay = 100): Limiter {
  const seen = new Map<string, number[]>()
  return {
    take(userId, now) {
      const recent = (seen.get(userId) ?? []).filter((t) => now - t < 86_400_000)
      if (recent.length >= perDay || recent.filter((t) => now - t < 60_000).length >= perMinute) return false
      seen.set(userId, [...recent, now])
      if (seen.size > 5_000) for (const [id, times] of seen) if (now - times.at(-1)! > 86_400_000) seen.delete(id)
      return true
    },
  }
}
