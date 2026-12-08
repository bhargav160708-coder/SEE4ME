import assert from 'node:assert/strict'
import test from 'node:test'
import { createVoiceRecognitionController } from './voiceRecognition.js'

const recognitions = []

class FakeRecognition {
  constructor() {
    this.results = []
    recognitions.push(this)
  }

  start() {
    this.onstart?.()
  }

  stop() {
    this.stopped = true
  }

  abort() {
    this.aborted = true
    this.onend?.()
  }

  emit(results, resultIndex = 0) {
    this.results = results
    this.onresult?.({ results, resultIndex })
  }

  end() {
    this.onend?.()
  }
}

function speechResult(transcript, isFinal) {
  return { 0: { transcript }, isFinal }
}

function createTestController(overrides = {}) {
  recognitions.length = 0
  const submitted = []
  const previews = []
  const errors = []
  const timers = new Map()
  let nextTimerId = 0
  const controller = createVoiceRecognitionController({
    Recognition: FakeRecognition,
    onSubmit: (text, sessionId) => submitted.push({ text, sessionId }),
    onTranscript: (transcript) => previews.push(transcript),
    onError: (message) => errors.push(message),
    schedule: (callback) => {
      const id = ++nextTimerId
      timers.set(id, callback)
      return id
    },
    cancelScheduled: (id) => timers.delete(id),
    ...overrides,
  })
  return {
    controller,
    errors,
    previews,
    submitted,
    runTimers() {
      const callbacks = [...timers.values()]
      timers.clear()
      callbacks.forEach((callback) => callback())
    },
  }
}

test('interim and repeated final events preview without duplicate submissions', () => {
  const { controller, previews, submitted, runTimers } = createTestController()

  assert.equal(controller.start(), true)
  assert.equal(controller.start(), false)
  assert.equal(recognitions.length, 1)

  const recognition = recognitions[0]
  recognition.emit([speechResult('Can you', false)])
  assert.equal(submitted.length, 0)
  assert.equal(previews.at(-1).interimText, 'Can you')

  const finalResults = [speechResult('Can you help me?', true)]
  recognition.emit(finalResults)
  recognition.emit(finalResults)
  assert.equal(submitted.length, 0)
  runTimers()
  recognition.emit(finalResults)
  recognition.end()

  assert.equal(submitted.length, 1)
  assert.equal(submitted[0].text, 'Can you help me?')
  assert.equal(recognition.stopped, true)
})

test('a short pause followed by more speech remains one conversational turn', () => {
  const { controller, submitted, runTimers } = createTestController()
  controller.start()
  const recognition = recognitions[0]

  recognition.emit([speechResult('I need', true)])
  recognition.emit([speechResult('I need', true), speechResult('to read', false)], 1)
  runTimers()
  assert.equal(submitted.length, 0)

  recognition.emit([speechResult('I need', true), speechResult('a document', true)], 1)
  runTimers()
  recognition.end()

  assert.equal(submitted.length, 1)
  assert.equal(submitted[0].text, 'I need a document')
})

test('stopping finishes one turn and cancellation discards it, including stale session events', () => {
  const { controller, errors, submitted } = createTestController()
  controller.start()
  const cancelledRecognition = recognitions[0]
  cancelledRecognition.emit([speechResult('Do not send this', true)])
  assert.equal(controller.cancel(), true)
  assert.equal(cancelledRecognition.aborted, true)

  assert.equal(controller.start(), true)
  const stoppedRecognition = recognitions[1]
  cancelledRecognition.emit([speechResult('Do not send this twice', true)])
  stoppedRecognition.emit([speechResult('Please open Text Reader', true)])
  assert.equal(controller.stop(), true)
  stoppedRecognition.end()
  stoppedRecognition.emit([speechResult('Please open Text Reader', true)])

  assert.deepEqual(submitted.map(({ text }) => text), ['Please open Text Reader'])
  assert.equal(errors.length, 0)
  assert.equal(controller.isActive(), false)
})

test('ending without a final result does not submit interim speech', () => {
  const { controller, errors, submitted } = createTestController()
  controller.start()
  const recognition = recognitions[0]
  recognition.emit([speechResult('unfinished words', false)])
  recognition.end()

  assert.equal(submitted.length, 0)
  assert.match(errors[0], /No completed speech/)
})

test('unsupported speech recognition is reported without starting a session', () => {
  const errors = []
  const controller = createVoiceRecognitionController({
    Recognition: undefined,
    onError: (message) => errors.push(message),
  })

  assert.equal(controller.start(), false)
  assert.equal(controller.isActive(), false)
  assert.match(errors[0], /not available in this browser/)
})
