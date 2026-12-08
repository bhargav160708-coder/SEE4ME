export const VOICE_CONSENT_QUESTION = 'Would you like to start voice commands? Say yes or no.'

export const VOICE_COMMANDS_READY = 'Great! You can ask me to open Photo, read text, give directions, explain a page, go back or return home. What would you like to do?'

export const VOICE_COMMAND_GUIDANCE = [
  'Speak naturally: “Which page?”, “Open Photo”, “Explain this”, “Go back”, “Home”, “Read this”, or “Directions”. Ask me to repeat, stop speaking, open camera, take or retake a picture, or stop listening.',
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
