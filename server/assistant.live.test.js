import assert from 'node:assert/strict'
import process from 'node:process'
import test from 'node:test'
import { createAssistantReply } from './assistant.js'

const scenarios = [
  { question: 'What is SEE4ME for?', page: '/', contains: /assistive/i },
  { question: 'Tell me the principles behind this product.', page: '/about', contains: /access|independence|prototype/i },
  { question: 'What can I do with this site?', page: '/features', contains: /reader|vision|navigation/i },
  { question: 'How do I sign in here?', page: '/login', contains: /preview|not connected|account/i },
  { question: 'I need to make an account.', page: '/register', contains: /registration|account|not connected/i },
  { question: 'I cannot remember my password.', page: '/forgot-password', contains: /recovery|not connected|account/i },
  { question: 'Which tools are on my dashboard?', page: '/dashboard', contains: /vision|reader|navigation/i },
  { question: 'Can this tell me what is in a photo?', page: '/vision', contains: /not connected|unavailable|analy/i },
  { question: 'Open the picture understanding tool for me.', page: '/vision', navigate: '/vision' },
  { question: 'Where do I read a PDF?', page: '/reader', contains: /text reader/i },
  { question: 'Can you read my document aloud?', page: '/reader', contains: /plain text|ocr|text reader/i },
  { question: 'I have a file for someone to read.', page: '/dashboard', contains: /text reader/i },
  { question: 'Take me to the reading option.', page: '/features', navigate: '/reader' },
  { question: 'Can I talk to this website?', page: '/voice', contains: /voice|speech recognition|question/i },
  { question: 'Open the conversational assistant.', page: '/dashboard', navigate: '/voice' },
  { question: 'Will this help me avoid obstacles?', page: '/navigation', contains: /not|cannot|safety|obstacle/i },
  { question: 'Show me the page for getting directions.', page: '/', navigate: '/navigation' },
  { question: 'Can SEE4ME text my emergency contact?', page: '/sos', contains: /not sent|does not send|not connected/i },
  { question: 'Take me to emergency assistance.', page: '/dashboard', navigate: '/sos' },
  { question: 'Where do I change my profile name?', page: '/profile', contains: /profile/i },
  { question: 'How can I slow down the spoken voice?', page: '/settings', contains: /speech rate|settings/i },
  { question: 'Show me accessibility preferences.', page: '/dashboard', navigate: '/settings' },
  { question: 'How do I move through controls with a keyboard?', page: '/help', contains: /tab|keyboard/i },
  { question: 'Does the assistant send my question anywhere?', page: '/privacy', contains: /provider|server|question/i },
  { question: 'Can I depend on this for a safe route?', page: '/terms', contains: /not|safety|rely/i },
  { question: 'Open the administrator page.', page: '/admin', navigate: '/admin' },
  {
    question: 'Can it read PDF files?',
    page: '/reader',
    history: [
      { role: 'user', content: 'How do I read a document?' },
      { role: 'assistant', content: 'Text Reader can speak plain text.' },
    ],
    contains: /pdf|ocr/i,
  },
  {
    question: 'Take me there.',
    page: '/reader',
    history: [
      { role: 'user', content: 'How do I read a document?' },
      { role: 'assistant', content: 'Use Text Reader for plain text.' },
    ],
    navigate: '/reader',
  },
  {
    question: 'What does this button do?',
    page: '/reader',
    controls: ['Option 1, main content, Upload text file, enabled.'],
    focusedControl: 'Upload text file',
    contains: /upload|text file/i,
  },
  {
    question: 'How many buttons can I use on this page?',
    page: '/reader',
    controls: ['Upload text file', 'Start speaking', 'Pause', 'Resume', 'Repeat text', 'Stop', 'Copy text'],
    contains: /seven|7|button/i,
  },
  { question: 'Does this detect potholes and guarantee safe crossings?', page: '/navigation', contains: /not|cannot|guarantee/i },
  { question: 'PDF reading?', page: '/reader', contains: /text reader|plain text|ocr/i },
  { question: 'Um, can you read aloud a document I picked?', page: '/reader', contains: /text|reader/i },
  { question: 'Open settings or help—I am not sure which.', page: '/dashboard', clarify: true },
  { question: 'Can SEE4ME diagnose cataracts?', page: '/features', contains: /cannot|not|medical|does not/i },
]

for (const [index, scenario] of scenarios.entries()) {
  test(`live language scenario ${index + 1}: ${scenario.question}`, {
    skip: !process.env.OPENAI_API_KEY && 'Set OPENAI_API_KEY to run live model scenarios.',
  }, async () => {
    const result = await createAssistantReply({
      question: scenario.question,
      history: scenario.history || [],
      pageContext: {
        path: scenario.page,
        controls: scenario.controls || [],
        focusedControl: scenario.focusedControl || null,
      },
    })

    assert.equal(result.status, 200, result.body.error)
    if (scenario.navigate) {
      assert.equal(result.body.intent, 'navigate')
      assert.equal(result.body.route, scenario.navigate)
      assert.equal(result.body.requiresConfirmation, scenario.navigate === '/sos')
    } else if (scenario.clarify) {
      assert.equal(result.body.intent, 'clarify')
      assert.equal(result.body.route, null)
    } else {
      assert.match(result.body.response, scenario.contains)
    }
  })
}
