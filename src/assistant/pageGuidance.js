import websiteKnowledge from './knowledge.js'

const guidanceByPath = {
  '/': {
    sections: ['The welcome section introduces SEE4ME and has a Start Guided Experience button that speaks a site introduction without starting the microphone.', 'The product hero links to the dashboard and About page. Below it are three design principles, a three-tool preview, and a notice about prototype limitations.'],
    controls: [
      ['START GUIDED EXPERIENCE', 'opens the voice guide and speaks an introduction to the site; the microphone remains off.'],
      ['Explore SEE4ME', 'opens the public dashboard.'],
      ['Get to know us', 'opens About SEE4ME.'],
      ['All features', 'opens the full feature list.'],
      ['AI Vision Assistant, Text Reader, and Voice Assistant cards', 'open the corresponding tool pages.'],
      ['What to expect', 'opens Help and Support for current capabilities and limitations.'],
    ],
    permissions: ['No browser permission is needed to explore this page.'],
    safety: ['SEE4ME is a prototype; the page does not provide image understanding or safety-critical guidance.'],
  },
  '/about': {
    sections: ['The product overview explains SEE4ME’s purpose and prototype status.', 'Three principle cards describe design, user control, and honest capability labels.'],
    controls: [['Explore the features', 'opens the feature list.']],
    permissions: ['No browser permission is needed.'],
    safety: ['The tools are not a substitute for mobility aids or professional assistance.'],
  },
  '/features': {
    sections: ['Five feature cards introduce the available assistive-tool pages.'],
    controls: [
      ['AI Vision Assistant', 'opens the image preview page; AI image analysis is not connected.'],
      ['Text Reader', 'opens the local plain-text reader.'],
      ['Voice Assistant', 'opens the conversational assistant page.'],
      ['Navigation Assistance', 'opens location and map handoff tools.'],
      ['Emergency SOS', 'opens a non-sending demonstration and requires an additional confirmation from the assistant.'],
    ],
    permissions: ['Camera, microphone, and location permissions are requested only after choosing the related control on its page.'],
    safety: ['Feature cards do not imply that unavailable AI, OCR, routing, account, or emergency integrations are active.'],
  },
  '/login': {
    sections: ['A preview notice explains that authentication is not connected.', 'The form contains email and password fields, followed by a non-submitting sign-in button and account links.'],
    controls: [
      ['Email address', 'enter an email for form-preview validation.'],
      ['Password', 'is shown for layout preview only.'],
      ['Sign in', 'does not contact an account service or submit credentials.'],
      ['Forgot password?', 'opens password recovery.'],
      ['Create an account', 'opens registration.'],
    ],
    permissions: ['No browser permission is needed.'],
    safety: ['Do not enter a real password; authentication is not connected.'],
  },
  '/register': {
    sections: ['A preview notice explains that account creation is unavailable.', 'The form contains name, email, and password fields, followed by a preview-only submit button.'],
    controls: [
      ['Your name', 'is an unsaved preview field.'],
      ['Email address', 'is an unsaved preview field.'],
      ['Password', 'is an unsaved preview field.'],
      ['Create account', 'does not create or save an account.'],
      ['Back to sign in', 'returns to the sign-in preview.'],
    ],
    permissions: ['No browser permission is needed.'],
    safety: ['Do not enter real credentials or sensitive personal information.'],
  },
  '/forgot-password': {
    sections: ['A preview notice explains that account recovery is unavailable.', 'The form contains an email field and a preview-only submit button.'],
    controls: [
      ['Email address', 'is used only to preview form validation.'],
      ['Send reset instructions', 'does not send email or change a password.'],
      ['Back to sign in', 'returns to the sign-in preview.'],
    ],
    permissions: ['No browser permission is needed.'],
    safety: ['No recovery email is sent and no account service is connected.'],
  },
  '/dashboard': {
    sections: ['A preview notice explains that the dashboard is public and not personalized.', 'Five assistive-tool cards are followed by Help and Support and account-preview links.'],
    controls: [
      ['AI Vision Assistant', 'opens image upload and camera preview; image analysis is unavailable.'],
      ['Text Reader', 'opens the local plain-text reading tool.'],
      ['Voice Assistant', 'opens the page-aware conversational assistant.'],
      ['Navigation Assistance', 'opens location and Google Maps handoff controls.'],
      ['Emergency SOS', 'opens the confirmation-based, non-sending demo.'],
      ['Visit help and support', 'opens accessibility and capability guidance.'],
      ['Profile preview, Accessibility settings, and Admin access status', 'open the respective preview pages.'],
    ],
    permissions: ['The dashboard itself needs no permission. Tool pages request camera, microphone, or location access only after you choose the relevant control.'],
    safety: ['This is a public preview, not a personal or authenticated dashboard.'],
  },
  '/vision': {
    sections: ['A capability notice explains that no image-understanding service is configured.', 'The image workspace contains upload and camera controls beside a local preview area. Voice commands such as “Take a picture” can request camera access and capture a preview.'],
    controls: [
      ['Upload an image', 'selects an image up to 10 MB for a browser-only preview.'],
      ['Use camera', 'requests camera permission after activation; voice commands “open camera”, “take a picture”, “capture photo”, and “retake photo” operate the camera preview.'],
    ],
    permissions: ['Camera permission is requested only after you activate Use camera. Uploading an image requires no camera permission.'],
    safety: ['No AI description, OCR, or obstacle detection is available. SEE4ME cannot identify the contents of a photo. The image remains in the browser and must not be used to assess safety.'],
  },
  '/reader': {
    sections: ['The reader workspace contains a plain-text upload control, an editable text area, and speech/copy controls.'],
    controls: [
      ['Upload text file', 'loads supported plain-text files up to 2 MB locally.'],
      ['Text to read', 'accepts text typed or pasted into the page.'],
      ['Start speaking', 'reads the text using browser speech synthesis.'],
      ['Pause and Resume', 'pause or continue current speech.'],
      ['Repeat text', 'starts the text again from the beginning.'],
      ['Stop', 'cancels speech.'],
      ['Copy text', 'copies the text to the clipboard when browser permission allows it.'],
    ],
    permissions: ['Clipboard access may depend on browser security settings. Speech uses the browser and operating-system voice.'],
    safety: ['Only plain text is supported. PDF and image OCR are not configured.'],
  },
  '/voice': {
    sections: ['The overview explains the website-aware voice and typed assistant.', 'The assistant panel has a voice-first mode, a keyboard fallback, conversation history, optional speech output, and navigation confirmation.'],
    controls: [
      ['Start a voice conversation', 'opens voice mode but does not start the microphone.'],
      ['Start Listening', 'starts a standalone listening turn; the guided experience asks once for consent, then listens automatically after each command and spoken reply.'],
      ['Stop Listening', 'finishes the current recognition turn and submits final recognized words once.'],
      ['Cancel Listening', 'discards the current recognition turn without sending it.'],
      ['Use keyboard instead', 'reveals the text question form.'],
      ['Speak answers aloud', 'opts in to spoken assistant replies.'],
      ['Repeat Response, Pause, Resume, and Stop Speaking', 'control browser speech for the last assistant reply.'],
    ],
    permissions: ['Microphone access is requested only after the guided consent or Start Listening. Speech output uses the browser voice.'],
    safety: ['Common website commands use local intent handling. Broader AI-generated conversation requires server-side OPENAI_API_KEY; it is not available without that configuration.'],
  },
  '/navigation': {
    sections: ['A safety notice explains the limits of this page.', 'The location card and destination form provide separate actions. You may ask by voice for directions and name a destination; SEE4ME prepares a Google Maps link.'],
    controls: [
      ['Get my location', 'asks the browser for coordinates after activation.'],
      ['Destination', 'accepts a place or address; a voice-provided destination also fills this field.'],
      ['Open in Maps', 'opens the entered destination in Google Maps.'],
    ],
    permissions: ['Location permission is requested only after you choose Get my location or ask the Guide to find your current location.'],
    safety: ['SEE4ME does not provide turn-by-turn directions, detect hazards, or guarantee a safe route. Follow your usual mobility practices.'],
  },
  '/sos': {
    sections: ['A prominent demo-only warning appears above the trusted-contact form.', 'The page has a phone field, a review button, and a second confirmation with Continue demo only and Cancel.'],
    controls: [
      ['Trusted contact phone number', 'is held only in temporary page memory.'],
      ['Review demo alert', 'shows a second confirmation; it does not send anything.'],
      ['Continue demo only', 'ends the demonstration and confirms that no alert was sent.'],
      ['Cancel', 'closes the confirmation without continuing.'],
    ],
    permissions: ['No browser permission is requested.'],
    safety: ['No SMS, email, phone call, or emergency-service request is sent. For urgent help, contact local emergency services or a trusted person directly.'],
  },
  '/profile': {
    sections: ['A preview notice explains that profile changes are not saved.', 'The form contains name and email fields and a Save changes button.'],
    controls: [
      ['Name and Email', 'are editable preview fields only.'],
      ['Save changes', 'does not save or send profile information.'],
    ],
    permissions: ['No browser permission is needed.'],
    safety: ['Do not enter sensitive personal information; there is no account or profile-storage service.'],
  },
  '/settings': {
    sections: ['Speech output settings include a rate slider and a system-voice selector.', 'Keyboard access guidance follows the speech settings.'],
    controls: [
      ['Speech rate', 'adjusts browser speech speed for this session.'],
      ['Speech voice', 'selects an available browser voice; the system default is used when none is selected.'],
      ['Test speech', 'speaks a short sample after activation.'],
      ['Focus skip link', 'moves keyboard focus to the skip-to-content link.'],
    ],
    permissions: ['No microphone or camera permission is needed for these settings.'],
    safety: ['Settings apply only in this browser session and are not saved to an account.'],
  },
  '/help': {
    sections: ['Keyboard essentials describe Tab, Enter, Space, and the skip link.', 'Other sections explain the Guidance Centre available on every page, spoken output, permissions, and safety.'],
    controls: [['Footer links', 'open Privacy, Terms, or this Help page.']],
    permissions: ['Microphone, camera, and location are requested only when the related feature is activated.'],
    safety: ['The page explains that image analysis, OCR, safe-route guidance, and SOS delivery are not configured.'],
  },
  '/privacy': {
    sections: ['The page explains submitted information, browser permissions, local processing and third parties, and contact/update limits.'],
    controls: [['Footer links', 'open Privacy, Terms, or Help and Support.']],
    permissions: ['Camera, microphone, and location are requested only after activation and remain controlled by browser settings.'],
    safety: ['If AI is configured, submitted questions and page context are sent to the server and configured provider. Avoid sensitive information.'],
  },
  '/terms': {
    sections: ['The page covers demonstration-only status, safety limitations, external services, and service availability.'],
    controls: [['Footer links', 'open Privacy, Terms, or Help and Support.']],
    permissions: ['External browser features ask for permission only when activated.'],
    safety: ['Do not rely on SEE4ME for hazard detection, safe navigation, emergency contact, medical advice, or other critical decisions.'],
  },
  '/admin': {
    sections: ['An availability notice explains that administration is unavailable without secure authentication and role management.'],
    controls: [['Return to dashboard', 'opens the public dashboard.']],
    permissions: ['No administrator permission or login is available.'],
    safety: ['No user records, statistics, or role-management tools are exposed in this demo.'],
  },
}

const guidanceCentreInstructions = [
  'The Guidance Centre appears below the main navigation on every page.',
  'Option 1, Hear Instructions, speaks the purpose, sections, controls, permissions, and important notes for this page.',
  'Option 2, Talk to Guide, opens the conversational panel. It does not activate the microphone; choose Start Listening when you are ready.',
  'Option 3, Repeat Instructions, repeats the current page guidance.',
  'Option 4, Available Options, reads the current buttons, links, fields, and their enabled or disabled states.',
  'Option 5, Stop Speaking, immediately stops browser speech.',
  'Option 6, Go Back, returns to the previous SEE4ME page, or Home if there is no previous page in this session.',
  'Option 7, Go Home, opens the SEE4ME home page.',
].join(' ')

export const routesWithAccessibilityCenter = new Set(websiteKnowledge.map(({ path }) => path))

export function getPageInstructions(path, includeAccessibilityCenter = routesWithAccessibilityCenter.has(path)) {
  const page = websiteKnowledge.find((entry) => entry.path === path) || websiteKnowledge[0]
  const guidance = guidanceByPath[page.path]
  const sections = guidance.sections.join(' ')
  const controls = guidance.controls
    .map(([label, action], index) => `Page option ${index + 1}, ${label}: ${action}`)
    .join(' ')
  const permissions = `Permissions: ${guidance.permissions.join(' ')}`
  const safety = `Important notes: ${guidance.safety.join(' ')}`
  return [
    `${page.name}. ${page.purpose}`,
    includeAccessibilityCenter ? guidanceCentreInstructions : '',
    `Page sections: ${sections}`,
    controls ? `Main page controls in logical order: ${controls}` : '',
    permissions,
    page.path === '/vision'
      ? 'Voice access: Say “Open camera” to request permission, “capture photo” to capture, or “retake photo” for another preview. Image understanding is unavailable.'
      : page.path === '/navigation'
        ? 'Voice access: Ask “Where should I go?” and then name a destination to prepare a Google Maps handoff. Say “Find my current location” to request browser location; SEE4ME does not provide turn-by-turn guidance.'
        : page.path === '/sos'
          ? 'Voice access: You may ask to open this demonstration, but a separate explicit confirmation is always required. No alert is sent.'
          : page.path === '/reader'
            ? 'Voice access: Say “Open Text Reader” to come here. Use the labeled upload control or keyboard to choose a plain-text file.'
            : `Voice access: Ask “What can I do here?” for current controls, or say “Open ${page.name}” when you want to return to this page.`,
    safety,
  ].filter(Boolean).join(' ')
}

export function getWelcomeInstructions() {
  return [
    'Welcome to SEE4ME. I am your website guide. SEE4ME offers a photo preview, text reader, page-aware voice guide, browser location and Maps handoff, and a non-sending SOS demonstration.',
    'Explore Dashboard, Features, About, AI Vision, Text Reader, Voice Assistant, Navigation Assistance, Help, and Emergency SOS. Accessibility Settings, Privacy, and Terms are also available. Account and Admin pages are previews only.',
    'Speak naturally; the command examples are not exact phrases. The microphone stays off until you consent to voice commands. Keyboard navigation is always available.',
  ].join(' ')
}

export default guidanceByPath
