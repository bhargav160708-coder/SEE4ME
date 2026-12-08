import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveVoiceConsent, VOICE_COMMANDS_READY, VOICE_COMMAND_GUIDANCE, VOICE_CONSENT_QUESTION } from './voiceGuidance.js'

test('SOS confirmation accepts natural yes and no answers without guessing ambiguous replies', () => {
  for (const answer of ['Yes', 'Yeah, please', 'Sure, start voice commands', 'I want to start voice commands now']) {
    assert.equal(resolveVoiceConsent(answer), 'yes', answer)
  }
  for (const answer of ['No', 'Not now', 'Maybe later']) {
    assert.equal(resolveVoiceConsent(answer), 'no', answer)
  }
  assert.equal(resolveVoiceConsent('I am not sure'), null)
})

test('voice guidance explains all supported command categories without requiring exact phrases', () => {
  for (const phrase of ['Which page?', 'Open Photo', 'Explain this', 'Go back', 'Home', 'Read this', 'Directions', 'retake a picture']) {
    assert.ok(VOICE_COMMAND_GUIDANCE.includes(phrase), phrase)
  }
  assert.match(VOICE_COMMAND_GUIDANCE, /stop listening/i)
  assert.match(VOICE_COMMAND_GUIDANCE, /take or retake a picture/)
  assert.equal(VOICE_CONSENT_QUESTION, 'Would you like to start voice commands? Say yes or no.')
  assert.equal(VOICE_COMMANDS_READY, 'Great! You can ask me to open Photo, read text, give directions, explain a page, go back or return home. What would you like to do?')
})
