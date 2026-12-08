import assert from 'node:assert/strict'
import test from 'node:test'
import { createAssistantReply } from './assistant.js'

test('reports an unconfigured AI provider without making an upstream request', async () => {
  let called = false
  const result = await createAssistantReply({
    question: 'Where can I read a document?',
    env: {},
    fetchImpl: async () => { called = true },
  })

  assert.equal(result.status, 503)
  assert.match(result.body.error, /OPENAI_API_KEY/)
  assert.equal(called, false)
})

test('sends website knowledge, current controls, and conversation history to the server-side model', async () => {
  let request
  const result = await createAssistantReply({
    question: 'Can I read a PDF?',
    history: [
      { role: 'user', content: 'How do I read a document?' },
      { role: 'assistant', content: 'Use Text Reader for plain text files.' },
    ],
    pageContext: {
      path: '/reader',
      controls: ['Option 1, main content, Upload text file, enabled.'],
      focusedControl: 'Upload text file',
    },
    env: { OPENAI_API_KEY: 'test-secret', OPENAI_MODEL: 'test-model' },
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) }
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify({ response: 'Text Reader supports plain text; PDF OCR is not configured.', intent: 'answer', route: null }) } }],
        }),
      }
    },
  })

  assert.equal(result.status, 200)
  assert.equal(result.body.intent, 'answer')
  assert.equal(request.url, 'https://api.openai.com/v1/chat/completions')
  assert.equal(request.options.headers.Authorization, 'Bearer test-secret')
  assert.equal(request.body.model, 'test-model')
  assert.match(request.body.messages[0].content, /website knowledge/i)
  assert.deepEqual(request.body.messages.slice(1, 3).map(({ role }) => role), ['user', 'assistant'])
  assert.match(request.body.messages.at(-1).content, /Upload text file/)
})

test('validates navigation routes and always requires confirmation before the SOS page', async () => {
  const replies = [
    { response: 'Opening SOS.', intent: 'navigate', route: '/sos', requiresConfirmation: false },
    { response: 'Opening an unknown path.', intent: 'navigate', route: '/outside', requiresConfirmation: false },
  ]
  const fetchImpl = async () => ({
    ok: true,
    json: async () => ({ choices: [{ message: { content: JSON.stringify(replies.shift()) } }] }),
  })
  const settings = { env: { OPENAI_API_KEY: 'test-secret' }, fetchImpl }

  const sos = await createAssistantReply({ question: 'Take me to emergency assistance', ...settings })
  assert.equal(sos.body.route, '/sos')
  assert.equal(sos.body.requiresConfirmation, true)

  const invalid = await createAssistantReply({ question: 'Open another site', ...settings })
  assert.equal(invalid.body.intent, 'clarify')
  assert.equal(invalid.body.route, null)
})

test('returns explicit errors for oversized input and provider failures', async () => {
  const tooLong = await createAssistantReply({
    question: 'x'.repeat(2001),
    env: { OPENAI_API_KEY: 'test-secret' },
  })
  assert.equal(tooLong.status, 413)

  const providerError = await createAssistantReply({
    question: 'Help',
    env: { OPENAI_API_KEY: 'test-secret' },
    fetchImpl: async () => ({ ok: false, status: 429 }),
  })
  assert.equal(providerError.status, 502)
  assert.match(providerError.body.error, /HTTP 429/)
})

test('rejects malformed or incomplete model output instead of inventing a response', async () => {
  const result = await createAssistantReply({
    question: 'Explain this page',
    env: { OPENAI_API_KEY: 'test-secret' },
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '{"intent":"navigate","route":"/not-a-page"}' } }] }),
    }),
  })

  assert.equal(result.status, 502)
  assert.match(result.body.error, /invalid answer/)
})
