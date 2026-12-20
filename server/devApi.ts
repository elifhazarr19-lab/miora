/** Vite geliştirme sunucusu /api klasörünü çalıştırmaz; bu eklenti canlıdaki işlevin aynısını yerelde açar. */
import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import type { IncomingMessage } from 'node:http'
import type { Plugin } from 'vite'

const LIMIT = 100_000

async function readBody(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size <= LIMIT) chunks.push(chunk)
  }
  return size > LIMIT ? null : Buffer.concat(chunks).toString('utf8')
}

export function devApi(): Plugin {
  return {
    name: 'miora-dev-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/intent', (req, res) => {
        void (async () => {
          // Dosya her istekte okunur: anahtar eklenince sunucuyu yeniden başlatmak gerekmez.
          if (existsSync('.env.local')) Object.assign(process.env, parseEnv(readFileSync('.env.local', 'utf8')))
          const aborted = new AbortController()
          res.on('close', () => { if (!res.writableEnded) aborted.abort() })
          let response: Response
          try {
            const body = await readBody(req)
            const handlers = await server.ssrLoadModule('/api/intent.ts') as Record<string, (r: Request) => Promise<Response>>
            const handler = handlers[req.method ?? '']
            response = !handler ? new Response(null, { status: 405, headers: { allow: 'POST' } })
              : body === null ? Response.json({ error: 'bad_request' }, { status: 413 })
              : await handler(new Request('http://localhost/api/intent', {
                  method: req.method, body, signal: aborted.signal,
                  headers: { 'content-type': req.headers['content-type'] ?? '', authorization: req.headers.authorization ?? '' },
                }))
          } catch (error) {
            server.config.logger.error(`[api] ${error instanceof Error ? error.message : 'bilinmeyen hata'}`)
            response = Response.json({ error: 'unavailable' }, { status: 500 })
          }
          res.statusCode = response.status
          response.headers.forEach((value, name) => res.setHeader(name, value))
          res.end(Buffer.from(await response.arrayBuffer()))
        })()
      })
    },
  }
}
