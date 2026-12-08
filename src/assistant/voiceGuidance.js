export const VOICE_CONSENT_QUESTION = 'May I start voice commands now?'

export const VOICE_COMMAND_GUIDANCE = [
  'These are examples, not exact commands. Speak naturally. Page awareness: “Where am I?” Navigation: “Open Photo” or “Take me to directions.” Go back: “Take me back.” Home: “Go to home.” Page help: “Explain this page.” Repeat: “Say that again.” Stop speaking: “Please stop.” Photography: “Open camera” or “Take a picture.” Directions: “Help me find my destination.”',
  'I ask for camera or location permission only when needed. Photos are not analysed. Directions open a Google Maps handoff, not turn-by-turn guidance.',
].join(' ')

export function resolveVoiceConsent(value) {
  const text = String(value || '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (/^(yes|yeah|yep|sure|okay|ok)\b/.test(text) && !/\b(no|not|later)\b/.test(text)) return 'yes'
  if (/^(i want to start|start voice commands|lets start|let us start)\b/.test(text)) return 'yes'
  if (/^(no|nope|not now|not yet|maybe later|no thanks|no thank you)\b/.test(text)) return 'no'
  return null
}
