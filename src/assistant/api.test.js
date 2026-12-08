import assert from 'node:assert/strict'
import test from 'node:test'
import { requestAssistant } from './api.js'

function response(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
  }
}

test('returns a valid assistant response and sends the expected request contract', async () => {
  let request
  const result = await requestAssistant(
    { question: 'Where can I read a document?', history: [], pageContext: { path: '/dashboard' } },
    async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) }
      return response(200, JSON.stringify({ response: 'Open Text Reader.', intent: 'answer', route: null }))
    },
  )

  assert.equal(request.url, '/api/chat')
  assert.equal(request.options.method, 'POST')
  assert.equal(request.body.question, 'Where can I read a document?')
  assert.equal(result.intent, 'answer')
})

test('surfaces the server-side missing-key message from JSON', async () => {
  await assert.rejects(
    requestAssistant({}, async () => response(503, JSON.stringify({
      error: 'The intelligent assistant is not connected yet. Configure OPENAI_API_KEY on the server.',
    }))),
    /OPENAI_API_KEY/,
  )
})

test('explains an unavailable API when the development proxy returns non-JSON HTML', async () => {
  await assert.rejects(
    requestAssistant({}, async () => response(502, '<!doctype html><title>Proxy error</title>')),
    /API server is unavailable.*npm run api/,
  )
})

test('reports an unreadable successful response as an API contract error', async () => {
  await assert.rejects(
    requestAssistant({}, async () => response(200, '<html>not JSON</html>')),
    /instead of JSON.*Vite proxy/,
  )
})

test('reports valid JSON with an unexpected top-level shape as an API contract error', async () => {
  await assert.rejects(
    requestAssistant({}, async () => response(200, 'null')),
    /unexpected response/,
  )
})

test('explains a network failure without mislabelling it as an AI response error', async () => {
  await assert.rejects(
    requestAssistant({}, async () => { throw new TypeError('fetch failed') }),
    /Could not connect.*npm run api/,
  )
})
