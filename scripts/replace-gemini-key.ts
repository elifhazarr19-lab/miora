/**
 * Gemini anahtarını güvenle değiştirir: npm run key:gemini
 * Yapıştırılan anahtar ekrana yazılmaz. Önce gerçek bir çağrıyla denenir; çalışmazsa .env.local değişmez.
 */
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { IntentFailure } from '../server/errors.ts'
import { DEFAULT_MODEL, createGemini } from '../server/gemini.ts'
import { parseOutput } from '../server/plan.ts'
import { buildInput } from '../server/prompt.ts'

const FILE = '.env.local'
const stop = (text: string): never => {
  console.error(`${text}\n${FILE} değişmedi.`)
  process.exit(1)
}

function readHidden(): Promise<string> {
  const { stdin } = process
  console.log('Yeni anahtarı yapıştır ve Enter\'a bas. Ekranda hiçbir şey görünmeyecek.')
  if (stdin.isTTY) stdin.setRawMode(true)
  stdin.setEncoding('utf8')
  return new Promise((resolve) => {
    let text = ''
    stdin.on('data', (chunk: string) => {
      if (chunk.includes('\u0003')) stop('İptal edildi.')
      text += chunk
      if (/[\r\n]/.test(text)) finish()
    })
    stdin.on('end', finish)
    function finish() {
      if (stdin.isTTY) stdin.setRawMode(false)
      stdin.removeAllListeners()
      stdin.pause()
      // Terminalin yapıştırma işaretleri (ESC[200~) anahtarın parçası değildir.
      resolve(text.split(/[\r\n]/)[0]!.replace(/\u001b\[20[01]~/g, '').trim())
    }
  })
}

const before = readFileSync(FILE, 'utf8')
const env = parseEnv(before)
const key = await readHidden()
if (!/^[\w.-]{30,200}$/.test(key)) stop('Bu bir API anahtarına benzemiyor; eksik veya fazla karakter olabilir.')
if (key === env.GEMINI_API_KEY) stop('Bu, zaten kayıtlı olan anahtar. Yeni oluşturduğunu yapıştır.')

console.log('Yeni anahtar gerçek bir çağrıyla deneniyor…')
try {
  const context = {
    request: { prompt: 'Tokyo saatini göster', selectedId: null, timeZone: 'Europe/Istanbul', previous: null },
    widgets: [], timeZone: 'Europe/Istanbul', now: Date.now(), shortened: new Set<string>(),
  }
  parseOutput(await createGemini(key, env.GEMINI_MODEL || DEFAULT_MODEL)(buildInput(context), new AbortController().signal))
} catch (error) {
  stop(`Yeni anahtar çalışmadı: ${error instanceof IntentFailure ? error.detail : 'beklenmeyen hata'}. Yeni oluşturduysan bir dakika sonra yeniden dene.`)
}

const line = /^GEMINI_API_KEY=.*$/m
const after = line.test(before) ? before.replace(line, () => `GEMINI_API_KEY=${key}`) : `${before.trimEnd()}\nGEMINI_API_KEY=${key}\n`
writeFileSync(`${FILE}.tmp`, after)
renameSync(`${FILE}.tmp`, FILE)
console.log('Yeni anahtar çalıştı ve .env.local dosyasına kaydedildi.')
process.exit(0)
