import { Buffer } from 'node:buffer'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { createAssistantReply } from './assistant.js'

const port = Number(process.env.PORT) || 3001
const host = process.env.HOST || '0.0.0.0'
const distRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist')
const rateLimits = new Map()
const requestLimit = 20
const rateWindowMs = 60_000
const bodyLimitBytes = 16 * 1024

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

function setSecurityHeaders(response) {
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('X-Frame-Options', 'DENY')
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'")
}

function sendJson(response, status, body, extraHeaders = {}) {
  response.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders,
  })
  response.end(JSON.stringify(body))
}

function rateLimitFor(ip) {
  const now = Date.now()
  const entry = rateLimits.get(ip)
  if (!entry || now - entry.start >= rateWindowMs) {
    rateLimits.set(ip, { start: now, count: 1 })
    if (rateLimits.size > 2000) {
      for (const [key, value] of rateLimits) {
        if (now - value.start >= rateWindowMs) rateLimits.delete(key)
      }
    }
    return null
  }
  entry.count += 1
  return entry.count > requestLimit ? Math.max(1, Math.ceil((rateWindowMs - (now - entry.start)) / 1000)) : null
}

async function readJsonBody(request) {
  const declaredSize = Number(request.headers['content-length'] || 0)
  if (declaredSize > bodyLimitBytes) return { error: 'The request is too large.' }
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > bodyLimitBytes) return { error: 'The request is too large.' }
    chunks.push(chunk)
  }
  try {
    return { value: JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  } catch {
    return { error: 'Send a valid JSON request.' }
  }
}

async function serveFile(response, requestPath) {
  const decodedPath = decodeURIComponent(requestPath)
  const target = path.resolve(distRoot, `.${decodedPath}`)
  if (!target.startsWith(`${distRoot}${path.sep}`) && target !== distRoot) {
    sendJson(response, 403, { error: 'Forbidden.' })
    return
  }
  let filePath = target
  try {
    const data = await readFile(filePath)
    response.writeHead(200, {
      'Cache-Control': filePath.endsWith('.html') ? 'no-cache' : 'public, max-age=31536000, immutable',
      'Content-Type': mimeTypes[path.extname(filePath)] || 'application/octet-stream',
    })
    response.end(data)
  } catch {
    if (path.extname(decodedPath)) {
      sendJson(response, 404, { error: 'Not found.' })
      return
    }
    filePath = path.join(distRoot, 'index.html')
    try {
      const data = await readFile(filePath)
      response.writeHead(200, { 'Cache-Control': 'no-cache', 'Content-Type': mimeTypes['.html'] })
      response.end(data)
    } catch {
      sendJson(response, 503, { error: 'Production files are missing. Run npm run build first.' })
    }
  }
}

async function handleRequest(request, response) {
  setSecurityHeaders(response)
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`)

  if (url.pathname === '/api/health' && request.method === 'GET') {
    sendJson(response, 200, {
      ok: true,
      aiConfigured: Boolean(process.env.OPENAI_API_KEY),
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    })
    return
  }

  if (url.pathname === '/api/chat') {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'Use POST for assistant questions.' }, { Allow: 'POST' })
      return
    }
    const retryAfter = rateLimitFor(request.socket.remoteAddress || 'unknown')
    if (retryAfter) {
      sendJson(response, 429, { error: 'Too many questions in a short time. Please wait a moment and try again.' }, { 'Retry-After': String(retryAfter) })
      return
    }
    if (!request.headers['content-type']?.includes('application/json')) {
      sendJson(response, 415, { error: 'Send assistant questions as JSON.' })
      return
    }
    const parsed = await readJsonBody(request)
    if (parsed.error) {
      sendJson(response, parsed.error === 'The request is too large.' ? 413 : 400, { error: parsed.error })
      return
    }
    if (!parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) {
      sendJson(response, 400, { error: 'The request body must be a JSON object.' })
      return
    }
    const result = await createAssistantReply(parsed.value)
    sendJson(response, result.status, result.body)
    return
  }

  if (url.pathname.startsWith('/api/')) {
    sendJson(response, 404, { error: 'API route not found.' })
    return
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendJson(response, 405, { error: 'Method not allowed.' }, { Allow: 'GET, HEAD' })
    return
  }
  await serveFile(response, url.pathname)
}

const server = createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    console.error('SEE4ME request failed:', error.message)
    if (!response.headersSent) sendJson(response, 500, { error: 'The server could not complete that request.' })
    else response.destroy()
  })
})

server.listen(port, host, () => {
  console.log(`SEE4ME server listening on http://${host}:${port}`)
  console.log(`Conversational AI configured: ${Boolean(process.env.OPENAI_API_KEY)}`)
})
