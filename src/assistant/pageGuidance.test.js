import assert from 'node:assert/strict'
import test from 'node:test'
import websiteKnowledge from './knowledge.js'
import { getPageInstructions, getWelcomeInstructions, routesWithAccessibilityCenter } from './pageGuidance.js'

test('complete, page-specific guidance covers every known route', () => {
  const instructions = websiteKnowledge.map((page) => getPageInstructions(page.path))

  assert.equal(instructions.length, 18)
  for (const [index, page] of websiteKnowledge.entries()) {
    assert.match(instructions[index], new RegExp(page.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    assert.match(instructions[index], /Page sections:/)
    assert.match(instructions[index], /Main page controls in logical order:/)
    assert.match(instructions[index], /Permissions:/)
    assert.match(instructions[index], /Important notes:/)
  }
  assert.equal(new Set(instructions).size, websiteKnowledge.length)
})

test('all routes explain the seven Guidance Centre controls in their actual order', () => {
  assert.equal(routesWithAccessibilityCenter.size, 17)
  assert.equal(routesWithAccessibilityCenter.has('/'), false)
  for (const route of routesWithAccessibilityCenter) {
    const instructions = getPageInstructions(route)
    const labels = ['Hear Instructions', 'Talk to Guide', 'Repeat Instructions', 'Available Options', 'Stop Speaking', 'Go Back', 'Go Home']
    const positions = labels.map((label, index) => instructions.indexOf(`Option ${index + 1}, ${label}`))
    assert.ok(positions.every((position) => position >= 0), route)
    assert.deepEqual(positions, [...positions].sort((first, second) => first - second), route)
    assert.match(instructions, /does not ask for microphone access/)
    assert.match(instructions, /voice commands are already on/)
  }
})

test('Home instructions describe only the initial Start Voice Guide control', () => {
  const instructions = getPageInstructions('/')

  assert.match(instructions, /START VOICE GUIDE/)
  assert.match(instructions, /listens for a spoken yes or no/)
  assert.doesNotMatch(instructions, /Guidance Centre|Explore SEE4ME|All features/)
})

test('welcome introduction explains the product and keeps the microphone off until consent', () => {
  const instructions = getWelcomeInstructions()
  assert.equal(instructions, 'Hi! Welcome to SEE4ME. I help you use this website with your voice. You can ask me to open pages, read text and guide you.')
})

test('voice page guidance names the voice-first and speech-output controls', () => {
  const instructions = getPageInstructions('/voice')

  assert.match(instructions, /Start a voice conversation/)
  assert.match(instructions, /Start Listening/)
  assert.match(instructions, /Use keyboard instead/)
  assert.match(instructions, /Speak answers aloud/)
  assert.match(instructions, /Repeat Response, Pause, Resume, and Stop Speaking/)
})

test('Text Reader guidance explains voice actions and keyboard pause controls', () => {
  const instructions = getPageInstructions('/reader')

  assert.match(instructions, /start reading/)
  assert.match(instructions, /repeat the text/)
  assert.match(instructions, /Pause or Stop controls/)
})
