/**
 * Serve api/engine.ts locally, with no Vercel account and no deployment.
 *
 * The handler is a web-standard `(Request) => Response`, so hosting it needs
 * only a small adapter: Vite compiles the TypeScript on demand via
 * `ssrLoadModule`, and `node:http` carries the bytes. That means the Python
 * agent can be developed against the real engine — the same file Vercel runs,
 * not a stub — before the branch is ever pushed.
 *
 *     npm run engine:dev          # http://localhost:3000/api/engine
 *     PORT=3010 npm run engine:dev
 *
 * Development only. It binds to loopback and has no auth; the deployed engine
 * is the one in vercel.json.
 */

import { createServer as createHttpServer } from 'node:http'
import { createServer as createViteServer } from 'vite'

const PORT = Number(process.env.PORT ?? 3000)
const HOST = '127.0.0.1' // loopback only: these requests carry body measurements
const ROUTE = '/api/engine'

const vite = await createViteServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

/** Node's IncomingMessage -> a web Request the handler understands. */
async function toWebRequest(req) {
  const url = new URL(req.url, `http://${HOST}:${PORT}`)
  const headers = new Headers()
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') headers.set(key, value)
    else if (Array.isArray(value)) for (const v of value) headers.append(key, v)
  }

  let body
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    body = Buffer.concat(chunks)
  }

  return new Request(url, { method: req.method, headers, body })
}

const server = createHttpServer(async (req, res) => {
  const path = new URL(req.url, `http://${HOST}:${PORT}`).pathname
  if (path !== ROUTE) {
    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: 'not found', hint: `the engine is at ${ROUTE}` }))
    return
  }

  try {
    // Loaded per request so an edit to the engine takes effect without a restart.
    const { default: handler } = await vite.ssrLoadModule('/api/engine.ts')
    const response = await handler(await toWebRequest(req))

    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
    console.log(`${req.method} ${path} -> ${response.status}`)
  } catch (error) {
    // A compile error in the engine must surface as a readable 500, not a hang.
    vite.ssrFixStacktrace?.(error)
    console.error(error)
    res.writeHead(500, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: 'engine threw', message: String(error?.message ?? error) }))
  }
})

server.listen(PORT, HOST, () => {
  console.log(`engine on http://${HOST}:${PORT}${ROUTE}`)
  console.log(`set ENGINE_BASE_URL=http://${HOST}:${PORT} in .env`)
})
