import guidanceByPath, { getPageInstructions } from './pageGuidance.js'
import websiteKnowledge from './knowledge.js'

const routeAliases = [
  ['/forgot-password', ['forgot password', 'password recovery', 'reset password']],
  ['/dashboard', ['dashboard', 'my tools', 'assistive tools']],
  ['/vision', ['ai vision', 'vision assistant', 'image assistant', 'photo section', 'photo page', 'open photo', 'photo', 'camera section', 'open camera', 'picture understanding', 'image understanding', 'describe an image', 'describe a photo']],
  ['/reader', ['text reader', 'reading tool', 'reading option', 'document reader', 'read a document', 'read my document', 'read something', 'read this text', 'help me read this text', 'read text', 'pdf reader', 'read a pdf', 'read pdf', 'where do i read', 'where do i upload my pdf', 'where do i upload my document', 'upload my pdf', 'upload pdf']],
  ['/voice', ['voice assistant', 'conversational assistant', 'talk to guide', 'voice guide']],
  ['/navigation', ['navigation assistance', 'navigation page', 'navigation', 'directions', 'get directions', 'google maps', 'navigation tool']],
  ['/sos', ['emergency sos', 'emergency assistance', 'emergency help', 'sos']],
  ['/settings', ['accessibility settings', 'speech settings', 'settings', 'preferences', 'speech rate']],
  ['/register', ['registration', 'register', 'create an account', 'sign up']],
  ['/login', ['sign in', 'log in', 'login']],
  ['/profile', ['profile']],
  ['/help', ['help and support', 'support page', 'help page', 'help']],
  ['/privacy', ['privacy policy', 'privacy']],
  ['/terms', ['terms and conditions', 'terms of service', 'terms']],
  ['/admin', ['admin dashboard', 'administrator page', 'admin']],
  ['/features', ['features', 'feature list', 'all tools']],
  ['/about', ['about see4me', 'about page']],
  ['/', ['home page', 'homepage', 'home']],
]

const routeByPath = new Map(websiteKnowledge.map((page) => [page.path, page]))

function routeName(path) {
  return path === '/vision' ? 'Photo' : routeByPath.get(path)?.name
}

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function includesAny(text, expressions) {
  return expressions.some((expression) => expression.test(text))
}

function isHomeRequest(text) {
  return /^(home|home page|homepage|start page|starting page|the beginning)$/.test(text)
    || /\b(go|take me|bring me|head|return|back|navigate)\b.*\b(home|beginning|start page|starting page)\b/.test(text)
    || /\b(take me to|go to|return to|back to)\s+(the )?(beginning|start)\b/.test(text)
    || /\b(start again|start over|begin again|restart from the beginning)\b/.test(text)
}

function isBackRequest(text) {
  return /^(back|previous page)$/.test(text)
    || /\b(go|take me|bring me|move me|navigate|return|let us|lets|can we|could we)\b.*\b(back|previous page|return)\b/.test(text)
    || /\bhow (can|do) i\b.*\b(go back|get back|return|previous page)\b/.test(text)
    || /\b(came here by mistake|do not want to stay here|dont want to stay here|do not want to be here|dont want to be here)\b/.test(text)
    || /\b(back to the previous page|return to the previous page)\b/.test(text)
}

function findRouteMention(text) {
  let latestPath = null
  let latestIndex = -1
  for (const [path, aliases] of routeAliases) {
    for (const alias of aliases) {
      const index = text.lastIndexOf(alias)
      if (index > latestIndex) {
        latestPath = path
        latestIndex = index
      }
    }
  }
  return latestPath
}

function findRouteMentions(text) {
  const found = []
  for (const [path, aliases] of routeAliases) {
    if (aliases.some((alias) => text.includes(alias))) found.push(path)
  }
  return [...new Set(found)]
}

function isNavigationRequest(text) {
  return /\b(open|go to|navigate to|take me|bring me|show me|head to|visit|switch to|move me|let us go|lets go|can we go)\b/.test(text)
    || /\b(i want|i need|id like|i would like|looking for)\b.*\b(use|open|visit|go to|read|upload|describe|change|see|view)\b/.test(text)
    || /\b(help me|please)\b.*\bread\b/.test(text)
}

function routeFromRecentAssistant(history = []) {
  const lastAssistant = [...history].reverse().find((message) => message?.role === 'assistant')
  return lastAssistant ? findRouteMention(normalize(lastAssistant.content)) : null
}

function optionSummary(controls = [], countOnly = false) {
  const buttons = controls.filter((control) => control.role === 'button')
  const enabled = buttons.filter((control) => !control.state?.includes('disabled')).length
  if (countOnly) {
    return `There ${buttons.length === 1 ? 'is' : 'are'} ${buttons.length} button${buttons.length === 1 ? '' : 's'} in the Guidance Centre and current page. ${enabled} ${enabled === 1 ? 'is' : 'are'} enabled.`
  }
  if (!controls.length) return 'I cannot find any page controls to list right now. Try Hear Instructions for a description of this page.'
  const choices = controls.map((control) => {
    const state = control.state?.length ? `, ${control.state.join(', ')}` : ''
    return `${control.group}, option ${control.position}, ${control.role}, ${control.label}${state}.`
  })
  return `Here are the available controls in order. ${choices.join(' ')}`
}

function pageOverview(path) {
  const page = routeByPath.get(path) || routeByPath.get('/')
  const actions = page.actions.slice(0, 4).join('; ')
  const limitations = page.limitations?.[0]
  return `You are on ${routeName(page.path)}. ${page.purpose} You can ${actions}.${limitations ? ` Important note: ${limitations}` : ''} Ask me to open a section or explain a specific action.`
}

function pageDetails(path, focusedControl) {
  const guidance = guidanceByPath[path] || guidanceByPath['/']
  if (focusedControl) {
    const normalizedControl = normalize(focusedControl)
    const match = guidance.controls.find(([label]) => {
      const normalizedLabel = normalize(label)
      return normalizedLabel.includes(normalizedControl) || normalizedControl.includes(normalizedLabel)
    })
    if (match) return `You are focused on ${focusedControl}. ${match[1]}`
  }
  return pageOverview(path)
}

function readerAnswer() {
  return 'Text Reader can read supported plain-text files and text you type or paste, using your browser’s speech synthesis. PDF and image OCR are not configured. You can ask me to open Text Reader, or find it from the Dashboard or Features page.'
}

function routeAnswer(path) {
  const page = routeByPath.get(path)
  if (!page) return null
  const limitations = page.limitations?.[0]
  const name = routeName(path)
  return `${name}: ${page.purpose} ${page.actions.slice(0, 3).join('. ')}.${limitations ? ` ${limitations}` : ''} Say “Open ${name}” if you want to go there.`
}

function isPhotoCaptureRequest(text) {
  return !/^(how|what|where|should|do|does|is|tell me|explain)\b/.test(text)
    && (
      /\b(open|start|turn on)\b.*\b(camera|photo mode)\b/.test(text)
      || /\b(retake|take|capture|snap)\b.*\b(?:another |the |a |one more )?(photo|picture|image)\b/.test(text)
    )
}

function isPhotoUploadRequest(text) {
  return !/^(how|what|where|can|could|should|do|does|is|tell me|explain)\b/.test(text)
    && /\b(upload|choose|select|browse|replace)\b.*\b(image|photo|picture)\b/.test(text)
}

function isPhotoRemoveRequest(text) {
  return /\b(remove|delete|clear)\b.*\b(image|photo|picture|preview)\b/.test(text)
}

function requestedDestination(text) {
  const match = text.match(/\b(?:directions?|route)\s+(?:to|for)\s+(.+)$/)
    || text.match(/\b(?:to|towards|toward)\s+(.+)$/)
  const destination = match?.[1]?.trim()
  return destination && !/^(there|here|the directions|home|the home page)$/.test(destination)
    ? destination.replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    : ''
}

function directionRequest(text) {
  return /\b(directions?|route|where should i go|help me find (my )?(destination|way)|navigate me)\b/.test(text)
    || /\b(take me|go|navigate)\s+to\s+[a-z]/.test(text)
}

export function resolveLocalGuideIntent(question, context = {}) {
  const text = normalize(question)
  if (!text) return null

  if (/\b(stop|pause|disable|turn off)\b.*\b(listening|voice commands|voice control)\b/.test(text)) {
    return {
      type: 'pause-listening',
      response: 'Voice commands are paused. Choose Resume voice commands to continue.',
    }
  }

  if (/\b(start|resume|enable|turn on)\b.*\b(listening|voice commands|voice control)\b/.test(text)) {
    return {
      type: 'start-listening',
      response: 'Voice commands are resuming after this reply.',
    }
  }

  if (context.path === '/reader') {
    if (/^(repeat (the )?text|read (the )?text again|read it again)$/.test(text)) {
      return { type: 'reader-action', action: 'repeat', response: 'Repeating the text.' }
    }
    if (/^(start reading|start speaking|(help me |please )?read (the |this |my )?(text|file|content|it)( aloud| out loud)?|read aloud)$/.test(text)) {
      return { type: 'reader-action', action: 'read', response: 'Reading your text now.' }
    }
  }

  if (includesAny(text, [
    /\b(stop speaking|stop talking|be quiet|please stop|stop please|stop it|thats enough|that is enough|quiet now|dont speak|do not speak|stop the speech)\b/,
    /^(stop|quiet|enough|be quiet)$/,
  ])) {
    return { type: 'stop', response: 'Okay, I stopped speaking.' }
  }

  if (includesAny(text, [
    /\b(repeat|say that again|what did you just explain|repeat what you said|go over that again|once more)\b/,
    /^(again|repeat that|say it again)$/,
  ])) {
    const response = context.lastResponse || context.lastInstructions || getPageInstructions(context.path || '/')
    return { type: 'repeat', response }
  }

  if (/^(hello|hi|hey|good morning|good afternoon|good evening)( there)?( see4me)?$/.test(text)) {
    return {
      type: 'answer',
      response: 'Hello! I’m your SEE4ME local guide. I can explain this page, list its options, help you go back or home, and open SEE4ME sections. Broader conversational answers need the optional AI service.',
    }
  }

  if (isHomeRequest(text)) {
    return { type: 'navigate', route: '/', response: 'Taking you to the SEE4ME home page.' }
  }

  if (isBackRequest(text)) {
    return { type: 'back', response: 'Going back to the previous SEE4ME page.' }
  }

  if (includesAny(text, [
    /\bwhere am i\b/,
    /\bwhat page\b.*\b(am i on|did i open|have i reached)\b/,
    /\bwhich page\b.*\b(am i on|did i open|have i reached)\b/,
    /\bwhere\b.*\b(have i reached|i have reached|did i end up|i am|am i|are we)\b/,
    /\bwhich section\b.*\b(am i in|did i open|have i reached|have i opened|did i reach)\b/,
    /\bwhat can i do\b/,
    /\bwhat should i do next\b/,
    /\bi (do not|dont) know what to do here\b/,
  ])) {
    return { type: 'answer', response: pageOverview(context.path || '/') }
  }

  const asksForOptions = includesAny(text, [
    /\bwhat are (these|the|my) options\b/,
    /\bavailable options\b/,
    /\bwhat options\b/,
    /\bwhat are these\b/,
    /\bwhich option should i choose\b/,
    /\blist (the )?(available )?(buttons|controls|options)\b/,
    /\bhow many\b.*\bbuttons\b/,
    /\bcount\b.*\bbuttons\b/,
  ])
  if (asksForOptions) {
    return {
      type: 'answer',
      response: optionSummary(context.controls, /\bhow many\b|\bcount\b/.test(text)),
    }
  }

  if (includesAny(text, [
    /\bexplain (this|the current|this current) page\b/,
    /\bdescribe (this|the current) page\b/,
    /\bwhat is this page for\b/,
    /\bwhat does this (page|section) do\b/,
    /\bhow does this work\b/,
    /\bwhat does this button do\b/,
    /\bwhat does this do\b/,
    /\bwhich button should i press\b/,
    /\bhow (do|can) i use this\b/,
    /\bwhat do i do here\b/,
    /\bdo not understand this\b/,
    /\bdont understand this\b/,
    /\bi did not understand\b/,
    /\bi didnt understand\b/,
    /\bhelp me with this\b/,
    /\bi need help here\b/,
    /\bplease help\b/,
    /\bi need help\b/,
    /^help me$/,
    /^help$/,
  ])) {
    return { type: 'answer', response: pageDetails(context.path || '/', context.focusedControl) }
  }

  if (context.path === '/navigation'
    && /\b(get|find|check|share)\b.*\b(my )?(location|coordinates)\b/.test(text)) {
    return {
      type: 'location-action',
      response: 'I will ask your browser for your current location. Your coordinates may be imprecise and do not provide safe-route guidance.',
    }
  }

  if (context.path === '/navigation' && /\b(open|start|launch|show)\b.*\b(google )?maps\b/.test(text)) {
    return { type: 'open-maps', response: 'I will focus the prepared Google Maps route.' }
  }

  if (isPhotoUploadRequest(text)) {
    if (context.path === '/vision') {
      return {
        type: 'photo-image-action',
        action: 'upload',
        response: 'I focused the Upload an image button. Activate it to open your device’s picker; browsers require a direct action for file access.',
      }
    }
    return {
      type: 'navigate',
      route: '/vision',
      response: 'Opening Photo. You can upload an image or take a photo there.',
    }
  }

  if (context.path === '/vision' && isPhotoRemoveRequest(text)) {
    return {
      type: 'photo-image-action',
      action: 'remove',
      response: 'Removing the image from the preview.',
    }
  }

  if (isPhotoCaptureRequest(text)) {
    if (context.path === '/vision') {
      return {
        type: 'camera-action',
        action: /\b(open|start|turn on)\b.*\b(camera|photo mode)\b/.test(text) ? 'open' : 'capture',
        response: 'I am using the camera control now.',
      }
    }
    return {
      type: 'navigate',
      route: '/vision',
      response: 'Opening Photo. Say “open camera” when you are ready. The browser can recognize some common objects but cannot assess safety.',
    }
  }

  if (/\b(which|what)\s+(page|section)\s+is\s+this\b/.test(text)
    || /\bwhere have i reached\b/.test(text)) {
    return { type: 'answer', response: pageOverview(context.path || '/') }
  }

  if (context.path === '/vision'
    && /\b(describe|analyse|analyze|what is in|what can you see|read the text in)\b.*\b(photo|picture|image)\b/.test(text)) {
    return {
      type: 'answer',
      response: 'A local model checks the image for some common objects. See the result on the Photo page. It may be wrong, cannot read text, and cannot assess hazards or safety.',
    }
  }

  let routes = findRouteMentions(text)
  if (routes.length > 1 && /\bhelp me\b/.test(text)) routes = routes.filter((path) => path !== '/help')
  if (routes.length > 1) {
    const choices = routes.map((path) => routeByPath.get(path)?.name).filter(Boolean)
    return { type: 'clarify', response: `Which section do you mean: ${choices.join(' or ')}?` }
  }
  const route = routes[0] || null

  const destination = requestedDestination(text)
  const asksForMapDirections = /\b(directions?|route|where should i go|help me find (my )?(destination|way)|navigate me)\b/.test(text)
  if (directionRequest(text) && (!route || (route === '/navigation' && asksForMapDirections))) {
    if (destination) {
      const response = `I prepared a Google Maps handoff for ${destination}. SEE4ME cannot provide turn-by-turn directions or assess route safety. An accessible link is available on Navigation Assistance.`
      return { type: 'prepare-directions', route: '/navigation', destination, response }
    }
    if (context.path === '/navigation') {
      return {
        type: 'ask-destination',
        route: '/navigation',
        response: 'What destination should I prepare in Google Maps? SEE4ME cannot provide turn-by-turn directions or assess route safety.',
      }
    }
    return {
      type: 'navigate',
      route: '/navigation',
      askDestination: true,
      response: 'Opening Navigation Assistance. What destination should I prepare in Google Maps? SEE4ME cannot provide turn-by-turn directions or assess route safety.',
    }
  }

  if (route && isNavigationRequest(text)) {
    const response = route === '/sos'
      ? 'I can open the Emergency SOS demonstration. It will not send an alert. Please confirm before I open that page.'
      : `Opening ${routeName(route)}.`
    const asksForDirections = route === '/navigation'
      && /\b(directions?|route|where should i go|help me find)\b/.test(text)
    return {
      type: 'navigate',
      route,
      requiresConfirmation: route === '/sos',
      askDestination: asksForDirections,
      response: asksForDirections ? `${response} What destination should I prepare in Google Maps?` : response,
    }
  }

  const readerContext = context.path === '/reader'
    || routeFromRecentAssistant(context.history) === '/reader'
    || route === '/reader'
  if (/\b(pdf|ocr|document|text file|plain text)\b/.test(text) && readerContext) {
    return { type: 'answer', response: readerAnswer() }
  }

  if (/\b(what is see4me|what does see4me do|tell me about see4me|what is this website)\b/.test(text)) {
    return {
      type: 'answer',
      response: 'SEE4ME is an accessible assistive-technology website. It brings together a text reader, image preview, voice guidance, location and map handoff, and a clearly labelled SOS demonstration. Some advanced services are not connected; I can explain the current page or list its available options.',
    }
  }

  if (route) return { type: 'answer', response: routeAnswer(route) }

  if (/\b(yes|yeah|sure|please do|do that|take me there|open it|go there|show me there)\b/.test(text)) {
    const previousRoute = routeFromRecentAssistant(context.history)
    if (previousRoute) {
      return {
        type: 'navigate',
        route: previousRoute,
        requiresConfirmation: previousRoute === '/sos',
        response: previousRoute === '/sos'
          ? 'I can open the Emergency SOS demonstration. It will not send an alert. Please confirm before I open that page.'
          : `Sure. Opening ${routeName(previousRoute)}.`,
      }
    }
  }

  if (includesAny(text, [
    /\b(thank you|thanks|that helps)\b/,
  ])) {
    return { type: 'answer', response: 'You’re welcome. You can ask for page instructions or available options whenever you need them.' }
  }

  return null
}

export default resolveLocalGuideIntent
