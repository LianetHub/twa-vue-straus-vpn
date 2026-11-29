import { createServer } from 'node:http'
import profile from '../api/user/profile.js'
import tariffs from '../api/tariffs.js'
import auth from '../api/telegram/auth.js'
import commerce from '../api/commerce.js'
import type { NodeRequest, NodeResponse } from '../api/_lib/telegram-auth.js'

/** Local adapter for the same handlers used by Vercel. No mock auth bypass. */
export function createLocalApi() {
  const handlers: Record<string, (req: NodeRequest, res: NodeResponse) => Promise<void>> = {
    '/api/user/profile': profile,
    '/api/tariffs': tariffs,
    '/api/telegram/auth': auth,
    '/api/commerce': commerce,
  }
  return createServer(async (req, response) => {
    const res = response as NodeResponse
    res.status = (code) => { res.statusCode = code; return res }
    res.json = (body) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify(body))
      return res
    }
    res.setHeader('Cache-Control', 'private, no-store')
    try {
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 16_384) { res.status(413).json({ error: 'size' }); return }
        chunks.push(Buffer.from(chunk))
      }
      if (size) {
        try { (req as NodeRequest).body = JSON.parse(Buffer.concat(chunks).toString('utf8')) }
        catch { res.status(400).json({ error: 'invalid' }); return }
      }
      const path = new URL(req.url ?? '/', 'http://localhost').pathname
      const handler = Object.hasOwn(handlers, path) ? handlers[path] : undefined
      if (!handler) { res.status(404).json({ error: 'not_found' }); return }
      await handler(req as NodeRequest, res)
    } catch {
      if (!res.headersSent) res.status(500).json({ error: 'server' })
      else res.end()
    }
  })
}
