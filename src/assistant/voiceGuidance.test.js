import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveVoiceConsent, VOICE_COMMAND_GUIDANCE, VOICE_CONSENT_QUESTION } from './voiceGuidance.js'

test('guided consent accepts natural yes and no answers without guessing ambiguous replies', () => {
  for (const answer of ['Yes', 'Yeah, please', 'Sure, start voice commands', 'I want to start voice commands now']) {
    assert.equal(resolveVoiceConsent(answer), 'yes', answer)
  }
  for (const answer of ['No', 'Not now', 'Maybe later']) {
    assert.equal(resolveVoiceConsent(answer), 'no', answer)
  }
  assert.equal(resolveVoiceConsent('I am not sure'), null)
})

test('voice guidance explains all supported command categories without requiring exact phrases', () => {
  for (const category of ['Page awareness', 'Navigation', 'Go back', 'Home', 'Page help', 'Repeat', 'Stop speaking', 'Photography', 'Directions']) {
    assert.ok(VOICE_COMMAND_GUIDANCE.includes(category), category)
  }
  assert.match(VOICE_COMMAND_GUIDANCE, /not exact commands/)
  assert.match(VOICE_CONSENT_QUESTION, /start voice commands now/)
})
