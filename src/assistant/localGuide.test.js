import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveLocalGuideIntent } from './localGuide.js'

const pageContext = { path: '/dashboard', controls: [] }

test('natural page-location questions resolve to the current page locally', () => {
  for (const question of [
    'Where am I?',
    'Which page did I open?',
    'Can you tell me where I have reached?',
    'Which section is this?',
    'Which section have I opened?',
    'Where have I reached?',
  ]) {
    const result = resolveLocalGuideIntent(question, pageContext)
    assert.equal(result.type, 'answer', question)
    assert.match(result.response, /Dashboard/, question)
  }
})

test('different back and home phrasings resolve without an AI request', () => {
  for (const question of ['I do not want to stay here', 'I came here by mistake', 'Can we return?', 'How can I return?']) {
    assert.equal(resolveLocalGuideIntent(question, pageContext).type, 'back', question)
  }
  for (const question of ['Take me to the beginning', 'Go to the home page', 'I want to return home', 'I want to start again', 'Let’s start again']) {
    const result = resolveLocalGuideIntent(question, pageContext)
    assert.equal(result.type, 'navigate', question)
    assert.equal(result.route, '/', question)
  }
})

test('page explanations and available controls use local page and live-control context', () => {
  const unsure = resolveLocalGuideIntent('I do not know what to do here.', { path: '/reader' })
  assert.match(unsure.response, /You are on Text Reader/)
  assert.match(unsure.response, /Type or paste text/)

  const pageHelp = resolveLocalGuideIntent('Explain this page.', { path: '/vision' })
  assert.match(pageHelp.response, /You are on Photo/)
  assert.match(pageHelp.response, /capture a camera image/)

  const options = resolveLocalGuideIntent('What are these options?', {
    path: '/reader',
    controls: [
      { position: '1 of 2', role: 'button', label: 'Upload text file', group: 'main content', state: ['enabled'] },
      { position: '2 of 2', role: 'button', label: 'Stop', group: 'main content', state: ['disabled'] },
    ],
  })
  assert.match(options.response, /Upload text file/)
  assert.match(options.response, /disabled/)

  const explanation = resolveLocalGuideIntent('I do not understand this. How does it work?', { path: '/reader' })
  assert.match(explanation.response, /Text Reader/)
  assert.match(explanation.response, /plain text/)
})

test('a friendly greeting and speech controls work without a configured provider', () => {
  assert.match(resolveLocalGuideIntent('Hello', pageContext).response, /local guide/i)
  assert.equal(resolveLocalGuideIntent('That is enough', pageContext).type, 'stop')
  assert.equal(resolveLocalGuideIntent('Please stop', pageContext).type, 'stop')
  assert.equal(resolveLocalGuideIntent('Stop listening', pageContext).type, 'pause-listening')
  assert.equal(resolveLocalGuideIntent('Pause voice commands', pageContext).type, 'pause-listening')
  assert.equal(resolveLocalGuideIntent('Start listening', pageContext).type, 'start-listening')
  assert.equal(resolveLocalGuideIntent('Resume voice commands', pageContext).type, 'start-listening')

  const repeated = resolveLocalGuideIntent('Can you say that again?', {
    ...pageContext,
    lastResponse: 'You are on the Dashboard.',
  })
  assert.equal(repeated.type, 'repeat')
  assert.equal(repeated.response, 'You are on the Dashboard.')
})

test('natural requests to capture a photo are treated as camera actions', () => {
  for (const phrase of ['I want to capture a picture', 'Could you take a photo', 'Retake the image']) {
    const result = resolveLocalGuideIntent(phrase, { path: '/vision' })
    assert.equal(result.type, 'camera-action', phrase)
    assert.equal(result.action, 'capture', phrase)
  }
})

test('Text Reader voice commands read or repeat available text locally', () => {
  for (const phrase of ['Start reading', 'Read my text aloud', 'Help me read this text']) {
    const result = resolveLocalGuideIntent(phrase, { path: '/reader' })
    assert.equal(result.type, 'reader-action', phrase)
    assert.equal(result.action, 'read', phrase)
  }
  const repeat = resolveLocalGuideIntent('Repeat the text', { path: '/reader' })
  assert.equal(repeat.type, 'reader-action')
  assert.equal(repeat.action, 'repeat')
  assert.equal(resolveLocalGuideIntent('Start reading', pageContext), null)
  for (const phrase of ['I want to read something', 'Help me read this text']) {
    const openReader = resolveLocalGuideIntent(phrase, pageContext)
    assert.equal(openReader.type, 'navigate')
    assert.equal(openReader.route, '/reader')
  }
})

test('clear destinations navigate locally while information questions do not', () => {
  const navigation = resolveLocalGuideIntent('Take me to the reading option', pageContext)
  assert.equal(navigation.type, 'navigate')
  assert.equal(navigation.route, '/reader')

  const information = resolveLocalGuideIntent('Where do I read a PDF?', pageContext)
  assert.equal(information.type, 'answer')
  assert.match(information.response, /PDF and image OCR are not configured/)
  const uploadQuestion = resolveLocalGuideIntent('Where do I upload my PDF?', pageContext)
  assert.equal(uploadQuestion.type, 'answer')
  assert.match(uploadQuestion.response, /PDF and image OCR are not configured/)
  assert.equal(resolveLocalGuideIntent('What is Text Reader?', pageContext).type, 'answer')
})

test('ambiguous and unsupported questions do not trigger speculative navigation', () => {
  const ambiguous = resolveLocalGuideIntent('Should I open settings or help?', pageContext)
  assert.equal(ambiguous.type, 'clarify')
  assert.equal(ambiguous.route, undefined)
  assert.equal(resolveLocalGuideIntent('Tell me the weather.', pageContext), null)
})

test('SOS navigation is marked for explicit confirmation', () => {
  const result = resolveLocalGuideIntent('Take me to emergency assistance', pageContext)
  assert.equal(result.type, 'navigate')
  assert.equal(result.route, '/sos')
  assert.equal(result.requiresConfirmation, true)
  assert.match(result.response, /will not send an alert/)
})

test('follow-up navigation uses the most recent assistant route context', () => {
  const result = resolveLocalGuideIntent('Take me there.', {
    ...pageContext,
    history: [
      { role: 'assistant', content: 'Text Reader speaks plain-text files.' },
    ],
  })
  assert.equal(result.type, 'navigate')
  assert.equal(result.route, '/reader')
})

test('follow-up navigation resolves the destination offered at the end of a multi-route reply', () => {
  const result = resolveLocalGuideIntent('Yes, take me there.', {
    ...pageContext,
    history: [
      { role: 'assistant', content: 'You can find Text Reader from the Dashboard. Would you like me to open Text Reader now?' },
    ],
  })
  assert.equal(result.type, 'navigate')
  assert.equal(result.route, '/reader')
})

test('photo commands open the camera page or request the camera action in place', () => {
  const navigation = resolveLocalGuideIntent('Take me to the photo section', pageContext)
  assert.equal(navigation.type, 'navigate')
  assert.equal(navigation.route, '/vision')

  const openPhoto = resolveLocalGuideIntent('Open Photo', pageContext)
  assert.equal(openPhoto.type, 'navigate')
  assert.equal(openPhoto.route, '/vision')
  assert.match(openPhoto.response, /Opening Photo/)
  assert.equal(resolveLocalGuideIntent('Go to photo', pageContext).route, '/vision')
  assert.equal(resolveLocalGuideIntent('I want to see a photo', pageContext).route, '/vision')

  for (const phrase of ['Open the camera', 'Capture an image', 'Take another picture', 'Retake the photo']) {
    const camera = resolveLocalGuideIntent(phrase, { path: '/vision' })
    assert.equal(camera.type, 'camera-action', phrase)
    assert.equal(camera.action, phrase === 'Open the camera' ? 'open' : 'capture', phrase)
  }

  const imageGuidance = resolveLocalGuideIntent('Describe this photo', { path: '/vision' })
  assert.equal(imageGuidance.type, 'answer')
  assert.match(imageGuidance.response, /local model|common objects/i)
  assert.match(imageGuidance.response, /cannot assess hazards or safety/i)
})

test('photo upload and removal use the existing preview controls, and Navigation has a natural alias', () => {
  const navigation = resolveLocalGuideIntent('Go to Navigation', pageContext)
  assert.equal(navigation.type, 'navigate')
  assert.equal(navigation.route, '/navigation')

  const upload = resolveLocalGuideIntent('Upload an image', { path: '/vision' })
  assert.equal(upload.type, 'photo-image-action')
  assert.equal(upload.action, 'upload')

  const remove = resolveLocalGuideIntent('Remove the photo', { path: '/vision' })
  assert.equal(remove.type, 'photo-image-action')
  assert.equal(remove.action, 'remove')
})

test('direction requests ask for a destination or prepare an honest map handoff', () => {
  const openMaps = resolveLocalGuideIntent('Open Google Maps', { path: '/navigation' })
  assert.equal(openMaps.type, 'open-maps')

  const ask = resolveLocalGuideIntent('Where should I go?', pageContext)
  assert.equal(ask.type, 'navigate')
  assert.equal(ask.route, '/navigation')
  assert.equal(ask.askDestination, true)

  const prepare = resolveLocalGuideIntent('Open directions to Central Library', pageContext)
  assert.equal(prepare.type, 'prepare-directions')
  assert.equal(prepare.route, '/navigation')
  assert.equal(prepare.destination, 'Central Library')
  assert.match(prepare.response, /cannot provide turn-by-turn directions/)
})

test('location requests use the real browser location only on Navigation Assistance', () => {
  const request = resolveLocalGuideIntent('Find my current location', { path: '/navigation' })
  assert.equal(request.type, 'location-action')
  assert.match(request.response, /browser/)
  assert.equal(resolveLocalGuideIntent('Find my current location', pageContext), null)
})
