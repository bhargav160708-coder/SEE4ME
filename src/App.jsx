import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowRight, AudioLines, Camera, Check,
  CircleHelp, Eye, FileText, LifeBuoy, LocateFixed,
  House, List, LockKeyhole, Menu, MessageCircle, Mic, Navigation, Pause, Play, Send, ShieldCheck, Siren,
  Moon, RotateCcw, Square, Sun, Upload, Volume2, X,
} from 'lucide-react'
import {
  BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate,
} from 'react-router-dom'
import { requestAssistant } from './assistant/api.js'
import websiteKnowledge from './assistant/knowledge.js'
import { getPageInstructions, getWelcomeInstructions } from './assistant/pageGuidance.js'
import { resolveLocalGuideIntent } from './assistant/localGuide.js'
import { createVoiceRecognitionController } from './assistant/voiceRecognition.js'
import { resolveVoiceConsent, VOICE_CONSENT_QUESTION } from './assistant/voiceGuidance.js'
import * as cocoSsd from '@tensorflow-models/coco-ssd'
import './App.css'

let localVisionModelPromise

function loadLocalVisionModel() {
  if (!localVisionModelPromise) {
    localVisionModelPromise = cocoSsd.load({ base: 'lite_mobilenet_v2' }).catch((error) => {
      localVisionModelPromise = null
      throw error
    })
  }
  return localVisionModelPromise
}

const AssistantContext = createContext({
  openAssistant: () => {},
  startGuidedExperience: () => {},
  homeContentUnlocked: false,
})

const pageInfo = Object.fromEntries(websiteKnowledge.map(({ path, name, purpose, actions }) =>
  [path, path === '/'
    ? ['Home', 'Explore SEE4ME tools and public information pages.', 'Open Photo, Text Reader, Voice Assistant, Navigation Assistance, Emergency SOS, About, Features, Dashboard, Help, Privacy, or Terms.']
    : [path === '/vision' ? 'Photo' : name, purpose, actions.join(' ')]]))

function spokenPageArrival(path, destination = '') {
  const page = websiteKnowledge.find((entry) => entry.path === path)
  if (!page) return 'You are on the requested SEE4ME page.'
  const name = path === '/vision' ? 'Photo' : page.name
  if (path === '/') {
    return 'You’re on Home. You can ask me to open Photo, Text Reader, Navigation, or another section. What would you like to do?'
  }
  if (path === '/vision') return 'You’re on Photo. Would you like to take a photo or upload an image? The browser can recognize some common objects, but it cannot assess hazards or safety.'
  if (path === '/navigation') {
    return destination
      ? `You’re on Navigation. I prepared a Google Maps route for ${destination}. Use the Open Google Maps route link to continue; Maps provides any turn-by-turn guidance.`
      : 'You’re on Navigation. Please say the place you want to go to. I can prepare a Google Maps link; Maps provides any turn-by-turn guidance.'
  }
  const shortGuidance = {
    '/reader': 'Add or upload plain text, then ask me to read it aloud. Say “repeat”, “pause”, or “stop” to control reading.',
    '/sos': 'This is a demo only and sends no alert. Opening it requires explicit confirmation.',
    '/login': 'This sign-in preview is not connected. Do not enter a real password.',
    '/register': 'This registration preview does not create an account. Do not enter real credentials.',
    '/forgot-password': 'This recovery preview does not send email or change a password.',
    '/profile': 'This profile preview does not save changes. Avoid entering sensitive information.',
    '/settings': 'You can adjust speech speed or choose a system voice for this session.',
    '/admin': 'Admin tools are unavailable in this public preview.',
  }
  const guidance = shortGuidance[path] || `${page.purpose} ${page.actions[0] ? `You can ${page.actions[0].toLowerCase()}.` : ''}`
  return `You’re on ${name}. ${guidance} What would you like to do?`
}

const toolCards = [
  { to: '/vision', icon: Eye, title: 'AI Vision Assistant', text: 'Recognize some common objects locally in an uploaded or captured image.' },
  { to: '/reader', icon: FileText, title: 'Text Reader', text: 'Listen to text files with controls powered by your browser.' },
  { to: '/voice', icon: AudioLines, title: 'Voice Assistant', text: 'Ask natural-language questions about SEE4ME by typing or speaking.' },
  { to: '/navigation', icon: Navigation, title: 'Navigation Assistance', text: 'Check location permission or open a destination in maps.' },
  { to: '/sos', icon: Siren, title: 'Emergency SOS', text: 'Explore a clearly labelled, non-sending demonstration flow.' },
]

function useSpeech() {
  const [rate, setRate] = useState(0.85)
  const [voices, setVoices] = useState(() => window.speechSynthesis?.getVoices?.() || [])
  const [voiceURI, setVoiceURI] = useState('')
  useEffect(() => {
    const synthesis = window.speechSynthesis
    if (!synthesis?.addEventListener) return undefined
    const updateVoices = () => setVoices(synthesis.getVoices())
    synthesis.addEventListener('voiceschanged', updateVoices)
    return () => synthesis.removeEventListener('voiceschanged', updateVoices)
  }, [])
  const speak = useCallback((text, callbacks = {}) => {
    if (!('speechSynthesis' in window)) return false
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = rate
    utterance.voice = voices.find((voice) => voice.voiceURI === voiceURI) || null
    utterance.onstart = callbacks.onStart
    utterance.onend = callbacks.onEnd
    utterance.onerror = callbacks.onError
    window.speechSynthesis.speak(utterance)
    return true
  }, [rate, voices, voiceURI])
  const stop = useCallback(() => window.speechSynthesis?.cancel(), [])
  return { rate, setRate, voices, voiceURI, setVoiceURI, speak, stop }
}

function getCurrentPageControls() {
  const elements = [...document.querySelectorAll(
    '#guidance-centre button, #guidance-centre a, main button, main a, main input, main select, main textarea',
  )].filter((element) => !element.hidden && !element.closest('[aria-hidden="true"]') && element.getClientRects().length > 0)
  return elements.map((element, index) => {
    const label = element.getAttribute('aria-label')
      || element.labels?.[0]?.innerText
      || element.innerText
      || element.placeholder
      || element.tagName.toLowerCase()
    const selected = element.getAttribute('aria-pressed')
      || element.getAttribute('aria-selected')
      || element.getAttribute('aria-checked')
    const expanded = element.getAttribute('aria-expanded')
    const state = [element.disabled ? 'disabled' : 'enabled']
    if (selected !== null && selected !== undefined) state.push(selected === 'true' ? 'selected' : 'not selected')
    if (expanded !== null) state.push(expanded === 'true' ? 'expanded' : 'collapsed')
    const current = element.getAttribute('aria-current')
    if (current) state.push(current === 'page' ? 'current page' : 'current')
    return {
      position: `${index + 1} of ${elements.length}`,
      role: element.tagName === 'A' ? 'link' : element.tagName === 'BUTTON' ? 'button' : element.tagName.toLowerCase(),
      label: label.trim(),
      group: element.closest('#guidance-centre') ? 'Guidance Centre' : 'main content',
      state,
    }
  })
}

function AccessibilityBar({ status, setStatus }) {
  const location = useLocation()
  const info = pageInfo[location.pathname] || pageInfo['/']

  useEffect(() => {
    setStatus(`You are now on ${info[0]}. ${info[1]} Use the Guidance Centre for instructions and available options.`)
    document.title = `${info[0]} | SEE4ME`
  }, [location.pathname, info, setStatus])

  return (
    <div className="accessibility-bar" role="region" aria-label="Current page awareness">
      <div className="accessibility-inner">
        <p className="page-status" role="status" aria-live="polite" aria-atomic="true">{status}</p>
      </div>
    </div>
  )
}

function Header({ status, setStatus, theme, setTheme }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const navLinks = [['About', '/about'], ['Features', '/features'], ['Help', '/help']]
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="brand" aria-label="SEE4ME home">
          <span className="brand-mark"><Eye size={21} aria-hidden="true" /></span>
          <span>SEE<span className="brand-highlight">4</span>ME</span>
        </Link>
        <nav id="primary-navigation" className={menuOpen ? 'primary-nav is-open' : 'primary-nav'} aria-label="Main navigation">
          {navLinks.map(([label, to]) => <NavLink key={to} to={to} onClick={() => setMenuOpen(false)}>{label}</NavLink>)}
          <NavLink to="/dashboard" className="nav-dashboard" onClick={() => setMenuOpen(false)}>Explore dashboard</NavLink>
          <NavLink to="/login" className="nav-signin" onClick={() => setMenuOpen(false)}>Sign in</NavLink>
        </nav>
        <div className="header-actions">
          <button className="theme-toggle" type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
            <span>Use {theme === 'dark' ? 'light' : 'dark'} theme</span>
          </button>
          <button className="menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="primary-navigation" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}>
            {menuOpen ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <AccessibilityBar status={status} setStatus={setStatus} />
    </header>
  )
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <Link to="/" className="brand footer-brand"><span className="brand-mark"><Eye size={19} aria-hidden="true" /></span><span>SEE<span className="brand-highlight">4</span>ME</span></Link>
        <p>Designed for access. Built for independence.</p>
        <nav aria-label="Footer navigation">
          <Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link><Link to="/help">Help &amp; support</Link>
        </nav>
      </div>
      <p className="footer-note">SEE4ME is an early-stage demonstration. It is not a substitute for professional assistance or mobility aids.</p>
    </footer>
  )
}

function WebsiteAssistant({ open, setOpen, mode, setMode, speak, stop, goBack, lastExplanationRef, guidedStartRef, homeContentUnlocked, onVoiceConsentAccepted, showLauncher = true }) {
  const location = useLocation()
  const navigate = useNavigate()
  const launcherRef = useRef(null)
  const inputRef = useRef(null)
  const voiceStartRef = useRef(null)
  const consentYesRef = useRef(null)
  const voiceControllerRef = useRef(null)
  const pendingVoiceNavigationRef = useRef(null)
  const speechOutputRef = useRef(speak)
  const submitQuestionRef = useRef(null)
  const requestInFlightRef = useRef(false)
  const lastFocusedControlRef = useRef('')
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState([])
  const [busy, setBusy] = useState(false)
  const [listening, setListening] = useState(false)
  const [recognitionPhase, setRecognitionPhase] = useState('idle')
  const [recognizedSpeech, setRecognizedSpeech] = useState('')
  const [transcriptIsInterim, setTranscriptIsInterim] = useState(false)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [speakReplies, setSpeakReplies] = useState(false)
  const [speechPaused, setSpeechPaused] = useState(false)
  const [speechActive, setSpeechActive] = useState(false)
  const [lastResponse, setLastResponse] = useState('')
  const [pendingRoute, setPendingRoute] = useState(null)
  const [voiceCommandMode, setVoiceCommandMode] = useState(false)
  const [voiceConsentGranted, setVoiceConsentGranted] = useState(false)
  const [microphoneGranted, setMicrophoneGranted] = useState(false)
  const [awaitingVoiceConsent, setAwaitingVoiceConsent] = useState(false)
  const [guidedConsentPending, setGuidedConsentPending] = useState(false)
  const [guidedFlowStarted, setGuidedFlowStarted] = useState(false)
  const [consentListening, setConsentListening] = useState(false)
  const voiceCommandModeRef = useRef(false)
  const voiceConsentGrantedRef = useRef(false)
  const guidedConsentPendingRef = useRef(false)
  const consentListeningRef = useRef(false)
  const consentRetriesRef = useRef(0)
  const consentAnswerHandlerRef = useRef(null)
  const assistantResponseRef = useRef(null)
  const pendingDestinationRef = useRef(false)
  const commandRestartTimerRef = useRef(null)
  const introductionFallbackTimerRef = useRef(null)
  const scheduleCommandRestartRef = useRef(null)
  const startListeningRef = useRef(null)
  const emptyTurnRetriesRef = useRef(0)
  const allowedRoutes = new Set(websiteKnowledge.map(({ path }) => path))

  const setVoiceMode = useCallback((enabled) => {
    voiceCommandModeRef.current = enabled
    setVoiceCommandMode(enabled)
  }, [])

  useEffect(() => {
    speechOutputRef.current = speak
  }, [speak])

  useEffect(() => () => {
    if (introductionFallbackTimerRef.current !== null) {
      window.clearTimeout(introductionFallbackTimerRef.current)
    }
  }, [])

  const scheduleCommandRestart = useCallback((delay = 350) => {
    if (commandRestartTimerRef.current !== null) window.clearTimeout(commandRestartTimerRef.current)
    commandRestartTimerRef.current = window.setTimeout(() => {
      commandRestartTimerRef.current = null
      if (voiceCommandModeRef.current && !requestInFlightRef.current && !voiceControllerRef.current?.isActive()) {
        const synthesis = window.speechSynthesis
        if (synthesis?.paused) return
        if (synthesis?.speaking) {
          scheduleCommandRestartRef.current?.(300)
          return
        }
        startListeningRef.current?.()
      }
    }, delay)
  }, [])

  useEffect(() => {
    scheduleCommandRestartRef.current = scheduleCommandRestart
    return () => {
      if (scheduleCommandRestartRef.current === scheduleCommandRestart) scheduleCommandRestartRef.current = null
    }
  }, [scheduleCommandRestart])

  useEffect(() => {
    lastFocusedControlRef.current = ''
    const rememberFocus = (event) => {
      if (event.target.closest?.('.website-assistant, .assistant-launcher')) return
      if (event.target.closest?.('main')) {
        const label = event.target.getAttribute?.('aria-label')
          || event.target.labels?.[0]?.innerText
          || event.target.innerText
          || event.target.placeholder
          || event.target.tagName?.toLowerCase()
        lastFocusedControlRef.current = label?.trim() || ''
      }
    }
    document.addEventListener('focusin', rememberFocus)
    document.addEventListener('pointerdown', rememberFocus)
    return () => {
      document.removeEventListener('focusin', rememberFocus)
      document.removeEventListener('pointerdown', rememberFocus)
    }
  }, [location.pathname])

  useEffect(() => {
    if (!open) return
    if (mode === 'voice' && !keyboardOpen) voiceStartRef.current?.focus()
    else inputRef.current?.focus()
  }, [open, mode, keyboardOpen])

  const startConsentListening = useCallback(() => {
    if (!guidedConsentPendingRef.current) return false
    if (introductionFallbackTimerRef.current !== null) {
      window.clearTimeout(introductionFallbackTimerRef.current)
      introductionFallbackTimerRef.current = null
    }
    consentListeningRef.current = true
    setConsentListening(true)
    setAwaitingVoiceConsent(false)
    setStatus('Listening for your yes or no. Your browser may ask for microphone permission.')
    return voiceControllerRef.current?.start() || false
  }, [])

  const showConsentFallback = useCallback((message = '') => {
    if (!guidedConsentPendingRef.current) return
    consentListeningRef.current = false
    setConsentListening(false)
    setVoiceMode(false)
    setSpeechActive(false)
    setAwaitingVoiceConsent(true)
    setStatus('Voice input is unavailable. Use the Yes or No buttons, or continue with the keyboard.')
    if (message) setError(message)
  }, [setVoiceMode])

  const startIntroduction = useCallback(() => {
    const welcome = getWelcomeInstructions()
    let promptFinished = false
    setVoiceMode(false)
    setKeyboardOpen(false)
    setSpeakReplies(true)
    setMode('voice')
    setOpen(true)
    setMessages((current) => [...current, { role: 'assistant', content: `${welcome} ${VOICE_CONSENT_QUESTION}`, local: true }])
    setLastResponse(VOICE_CONSENT_QUESTION)
    lastExplanationRef.current = VOICE_CONSENT_QUESTION
    setStatus('Speaking the welcome. The microphone is off.')
    const clearFallbackTimer = () => {
      if (introductionFallbackTimerRef.current !== null) {
        window.clearTimeout(introductionFallbackTimerRef.current)
        introductionFallbackTimerRef.current = null
      }
    }
    const fallbackToButtons = (message = '') => {
      if (promptFinished) return
      promptFinished = true
      clearFallbackTimer()
      showConsentFallback(message)
    }
    const startConsentTurn = () => {
      if (promptFinished) return
      promptFinished = true
      clearFallbackTimer()
      startConsentListening()
    }
    const speakConsentQuestion = () => {
      setLastResponse(VOICE_CONSENT_QUESTION)
      setStatus('Asking whether you want voice commands.')
      if (!speak(VOICE_CONSENT_QUESTION, {
        onStart: () => setSpeechActive(true),
        onEnd: startConsentTurn,
        onError: (event) => {
          const interrupted = event.error === 'canceled' || event.error === 'interrupted'
          fallbackToButtons(interrupted ? '' : `The consent question could not be spoken: ${event.error}.`)
        },
      })) {
        fallbackToButtons('Speech output is unavailable. Read the question, then choose Yes or No.')
      }
    }

    introductionFallbackTimerRef.current = window.setTimeout(() => {
      stop()
      fallbackToButtons('Speech is taking too long. Read the welcome and choose Yes or No. The microphone is still off.')
    }, 35000)

    if (!speak(welcome, {
      onStart: () => setSpeechActive(true),
      onEnd: speakConsentQuestion,
      onError: (event) => {
        const interrupted = event.error === 'canceled' || event.error === 'interrupted'
        fallbackToButtons(interrupted ? '' : `The welcome could not be spoken: ${event.error}.`)
      },
    })) {
      fallbackToButtons('Speech output is unavailable. Read the welcome, then choose Yes or No.')
    }
  }, [lastExplanationRef, setMode, setOpen, setVoiceMode, showConsentFallback, speak, startConsentListening, stop])

  const beginGuidedExperience = useCallback(() => {
    if (guidedConsentPendingRef.current) return
    consentRetriesRef.current = 0
    guidedConsentPendingRef.current = true
    setGuidedFlowStarted(true)
    setGuidedConsentPending(true)
    setAwaitingVoiceConsent(false)
    setVoiceMode(false)
    setMode('voice')
    setKeyboardOpen(false)
    setOpen(true)
    setError('')
    setStatus('Starting the introduction. The microphone remains off.')
    startIntroduction()
  }, [setMode, setOpen, setVoiceMode, startIntroduction])

  const confirmVoiceConsent = () => {
    if (!guidedConsentPendingRef.current) return
    consentListeningRef.current = false
    guidedConsentPendingRef.current = false
    setGuidedConsentPending(false)
    setAwaitingVoiceConsent(false)
    setError('')
    setSpeakReplies(true)
    setVoiceMode(true)
    pendingVoiceNavigationRef.current = '/'
    setStatus('Consent received. Opening Home.')
    onVoiceConsentAccepted()
  }

  const declineVoiceConsent = () => {
    consentListeningRef.current = false
    setConsentListening(false)
    guidedConsentPendingRef.current = false
    setGuidedConsentPending(false)
    setAwaitingVoiceConsent(false)
    setVoiceMode(false)
    voiceConsentGrantedRef.current = false
    setVoiceConsentGranted(false)
    assistantResponseRef.current?.('Okay. I will not listen. You can use the keyboard.', { speakEvenWhenOptional: true })
  }

  const handleConsentAnswer = (transcript) => {
    consentListeningRef.current = false
    setConsentListening(false)
    setMessages((current) => [...current, { role: 'user', content: transcript }])
    const answer = resolveVoiceConsent(transcript)
    if (answer === 'yes') {
      consentRetriesRef.current = 0
      guidedConsentPendingRef.current = false
      setGuidedConsentPending(false)
      setAwaitingVoiceConsent(false)
      voiceConsentGrantedRef.current = true
      setVoiceConsentGranted(true)
      setSpeakReplies(true)
      setVoiceMode(true)
      pendingVoiceNavigationRef.current = '/'
      setStatus('Consent received. Opening Home.')
      onVoiceConsentAccepted()
      return
    }
    if (answer === 'no') {
      guidedConsentPendingRef.current = false
      setGuidedConsentPending(false)
      setAwaitingVoiceConsent(false)
      voiceConsentGrantedRef.current = false
      setVoiceConsentGranted(false)
      setVoiceMode(false)
      assistantResponseRef.current?.('Okay. I will not listen. You can use the keyboard.', { speakEvenWhenOptional: true })
      return
    }
    assistantResponseRef.current?.('Sorry, I did not catch that. Please say yes or no.', {
      speakEvenWhenOptional: true,
      afterSpeak: startConsentListening,
    })
  }

  useEffect(() => {
    consentAnswerHandlerRef.current = handleConsentAnswer
  })

  useEffect(() => {
    guidedStartRef.current = beginGuidedExperience
    return () => {
      if (guidedStartRef.current === beginGuidedExperience) guidedStartRef.current = null
    }
  }, [beginGuidedExperience, guidedStartRef])

  useEffect(() => {
    if (awaitingVoiceConsent) consentYesRef.current?.focus()
  }, [awaitingVoiceConsent])

  useEffect(() => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    const controller = createVoiceRecognitionController({
      Recognition,
      onListeningChange: (isListening, phase) => {
        setListening(isListening)
        setRecognitionPhase(phase)
        if (phase === 'listening') {
          voiceConsentGrantedRef.current = true
          setVoiceConsentGranted(true)
          setMicrophoneGranted(true)
          setSpeakReplies(true)
          if (!consentListeningRef.current) setVoiceMode(true)
        }
        if (phase === 'starting') setStatus('Waiting for microphone permission. Listening will begin only after you approve it.')
        else if (phase === 'listening') setStatus('Listening. Speak naturally; a short pause gives you time to think.')
        else if (phase === 'stopping') setStatus('Finishing recognition and preparing your question.')
      },
      onTranscript: ({ finalText, interimText }) => {
        setRecognizedSpeech([finalText, interimText].filter(Boolean).join(' '))
        setTranscriptIsInterim(Boolean(interimText))
      },
      onSubmit: (transcript) => {
        emptyTurnRetriesRef.current = 0
        setRecognizedSpeech(transcript)
        setTranscriptIsInterim(false)
        if (consentListeningRef.current) {
          consentAnswerHandlerRef.current?.(transcript)
          return
        }
        setStatus('Thinking. Processing your question.')
        submitQuestionRef.current?.(transcript)
      },
      onError: (message) => {
        if (consentListeningRef.current) {
          consentListeningRef.current = false
          setConsentListening(false)
          const emptyConsentTurn = message.startsWith('No completed speech')
          if (emptyConsentTurn && consentRetriesRef.current < 1) {
            consentRetriesRef.current += 1
            assistantResponseRef.current?.('I did not hear you. Please say yes or no.', {
              speakEvenWhenOptional: true,
              afterSpeak: startConsentListening,
            })
          } else {
            showConsentFallback(message)
            assistantResponseRef.current?.('Voice input is not available. Use the Yes or No buttons, or continue with the keyboard.', { speakEvenWhenOptional: true })
          }
          return
        }
        const voiceWasActive = voiceCommandModeRef.current
        const emptyTurn = message.startsWith('No completed speech')
        setError(message)
        if (emptyTurn && voiceCommandModeRef.current && emptyTurnRetriesRef.current < 2) {
          emptyTurnRetriesRef.current += 1
          setStatus('I did not hear a completed command. I will listen again; speak when you are ready.')
          scheduleCommandRestart()
        } else {
          setStatus(emptyTurn
            ? 'Listening paused. Try again or use the keyboard.'
            : 'Listening stopped. Check microphone permission or use the keyboard.')
          if (voiceCommandModeRef.current) setVoiceMode(false)
          if (commandRestartTimerRef.current !== null) window.clearTimeout(commandRestartTimerRef.current)
          commandRestartTimerRef.current = null
          if (voiceWasActive) {
            const spokenError = emptyTurn
              ? 'I did not hear a complete command. Listening is paused; use the keyboard or resume voice commands when ready.'
              : 'Voice recognition stopped. Check microphone permission and browser support, or continue with the keyboard.'
            speechOutputRef.current(spokenError, {
              onStart: () => setSpeechActive(true),
              onEnd: () => setSpeechActive(false),
              onError: () => setSpeechActive(false),
            })
          }
        }
      },
    })
    voiceControllerRef.current = controller
    return () => {
      if (commandRestartTimerRef.current !== null) window.clearTimeout(commandRestartTimerRef.current)
      controller.dispose()
      voiceControllerRef.current = null
    }
  }, [scheduleCommandRestart, setVoiceMode, showConsentFallback, startConsentListening])

  useEffect(() => {
    const handleStopSpeech = () => {
      stop()
      setSpeechActive(false)
      setSpeechPaused(false)
      if (voiceCommandModeRef.current) scheduleCommandRestart()
    }
    window.addEventListener('see4me:stop-assistant-speech', handleStopSpeech)
    return () => window.removeEventListener('see4me:stop-assistant-speech', handleStopSpeech)
  }, [scheduleCommandRestart, stop])

  const stopSpeech = () => {
    stop()
    setSpeechActive(false)
    setSpeechPaused(false)
  }

  const closeAssistant = () => {
    voiceControllerRef.current?.cancel()
    consentListeningRef.current = false
    setConsentListening(false)
    guidedConsentPendingRef.current = false
    setGuidedConsentPending(false)
    if (introductionFallbackTimerRef.current !== null) {
      window.clearTimeout(introductionFallbackTimerRef.current)
      introductionFallbackTimerRef.current = null
    }
    if (commandRestartTimerRef.current !== null) window.clearTimeout(commandRestartTimerRef.current)
    commandRestartTimerRef.current = null
    pendingDestinationRef.current = false
    setVoiceMode(false)
    stopSpeech()
    setKeyboardOpen(false)
    setOpen(false)
    window.setTimeout(() => (launcherRef.current || document.querySelector('.welcome-guided-button'))?.focus(), 0)
  }

  const speakAnswer = (text, { afterSpeak, speakEvenWhenOptional = false } = {}) => {
    lastExplanationRef.current = text
    setSpeechPaused(false)
    if (!speakEvenWhenOptional && !speakReplies && !voiceCommandModeRef.current) {
      afterSpeak?.()
      return
    }
    const completed = () => {
      setSpeechActive(false)
      setSpeechPaused(false)
      afterSpeak?.()
      if (!afterSpeak && voiceCommandModeRef.current) scheduleCommandRestart()
    }
    if (!speak(text, {
      onStart: () => setSpeechActive(true),
      onEnd: () => { setStatus('Response ready.'); completed() },
      onError: (event) => {
        if (event.error !== 'canceled' && event.error !== 'interrupted') {
          setError(`Speech could not be played: ${event.error}. The written answer is still available.`)
        }
        completed()
      },
    })) {
      setError('Speech synthesis is not available in this browser. The written answer is still available.')
      completed()
    }
  }

  const appendAssistantResponse = (content, { local = true, speakEvenWhenOptional = false, afterSpeak } = {}) => {
    setMessages((current) => [...current, { role: 'assistant', content, local }])
    setLastResponse(content)
    lastExplanationRef.current = content
    setStatus('Response ready.')
    speakAnswer(content, { speakEvenWhenOptional, afterSpeak })
  }

  const navigateWithVoiceGuidance = (route, state) => {
    if (!allowedRoutes.has(route)) {
      appendAssistantResponse('I could not find that SEE4ME page. Please name a section such as Photo, Text Reader, or Help.', { speakEvenWhenOptional: true })
      return false
    }
    if (route === location.pathname) {
      if (route === '/navigation' && !state?.voiceDestination) pendingDestinationRef.current = true
      appendAssistantResponse(spokenPageArrival(route), { speakEvenWhenOptional: true })
      return true
    }
    if (route === '/navigation' && !state?.voiceDestination) pendingDestinationRef.current = true
    else pendingDestinationRef.current = false
    pendingVoiceNavigationRef.current = route
    navigate(route, state ? { state } : undefined)
    return true
  }

  useEffect(() => {
    const route = pendingVoiceNavigationRef.current
    if (!route || route !== location.pathname || (route === '/' && !homeContentUnlocked)) return undefined
    pendingVoiceNavigationRef.current = null
    const timer = window.setTimeout(() => {
      assistantResponseRef.current?.(spokenPageArrival(route, location.state?.voiceDestination), { speakEvenWhenOptional: true })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [location.pathname, homeContentUnlocked, location.state])

  useEffect(() => {
    assistantResponseRef.current = appendAssistantResponse
  })

  useEffect(() => {
    const handleAssistantAnnouncement = (event) => {
      const message = event.detail?.message
      if (typeof message === 'string' && message.trim()) {
        assistantResponseRef.current?.(message, { speakEvenWhenOptional: true })
      }
    }
    window.addEventListener('see4me:assistant-announce', handleAssistantAnnouncement)
    return () => window.removeEventListener('see4me:assistant-announce', handleAssistantAnnouncement)
  }, [])

  const runVisionCameraAction = (action) => {
    setStatus('Requesting camera access for your photo command.')
    const report = (content) => appendAssistantResponse(content, { speakEvenWhenOptional: true })
    const event = new CustomEvent('see4me:vision-camera-action', {
      detail: { action, report },
      cancelable: true,
    })
    window.dispatchEvent(event)
    if (!event.defaultPrevented) {
      report('The camera action is not available here. Open AI Vision Assistant first. Image analysis is not connected.')
    }
  }

  const runVisionImageAction = (action) => {
    const report = (content) => appendAssistantResponse(content, { speakEvenWhenOptional: true })
    window.dispatchEvent(new CustomEvent('see4me:vision-image-action', {
      detail: { action, report },
      cancelable: true,
    }))
  }

  const runReaderAction = (action) => {
    const report = (content, { silent = false } = {}) => {
      setMessages((current) => [...current, { role: 'assistant', content, local: true }])
      setLastResponse(content)
      lastExplanationRef.current = content
      setStatus('Response ready.')
      if (!silent) speakAnswer(content, { speakEvenWhenOptional: true })
    }
    const event = new CustomEvent('see4me:reader-action', {
      detail: {
        action,
        report,
        onComplete: () => {
          if (voiceCommandModeRef.current) scheduleCommandRestart()
        },
      },
      cancelable: true,
    })
    window.dispatchEvent(event)
    if (!event.defaultPrevented) {
      report('Text Reader is not open. Say “open Text Reader” first.')
    }
  }

  const deliverVoiceDestination = (destination) => {
    const event = new CustomEvent('see4me:prepare-directions', {
      detail: { destination },
      cancelable: true,
    })
    window.dispatchEvent(event)
    if (!event.defaultPrevented) navigate('/navigation', { state: { voiceDestination: destination } })
  }

  const requestCurrentLocation = () => {
    let completed = false
    const report = (content) => {
      completed = true
      appendAssistantResponse(content, { speakEvenWhenOptional: true })
    }
    const event = new CustomEvent('see4me:get-location', {
      detail: { report },
      cancelable: true,
    })
    window.dispatchEvent(event)
    if (!event.defaultPrevented && !completed) {
      report('Location assistance is available on Navigation Assistance. No location was requested from this page.')
    }
  }

  const focusMapsHandoff = () => {
    const report = (content) => appendAssistantResponse(content, { speakEvenWhenOptional: true })
    const event = new CustomEvent('see4me:open-maps', {
      detail: { report, requestDestination: () => { pendingDestinationRef.current = true } },
      cancelable: true,
    })
    window.dispatchEvent(event)
    if (!event.defaultPrevented) report('Open Navigation Assistance first to prepare a Google Maps route.')
  }

  const submitQuestion = async (rawQuestion) => {
    const cleanQuestion = rawQuestion.trim()
    if (!cleanQuestion || requestInFlightRef.current) return false
    requestInFlightRef.current = true
    if (speechActive || speechPaused) stopSpeech()
    const userMessage = { role: 'user', content: cleanQuestion }
    setMessages((current) => [...current, userMessage])
    setQuestion('')
    setError('')
    setBusy(true)
    setStatus('Thinking. Processing your question.')

    if (pendingRoute === '/sos') {
      const normalized = cleanQuestion.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
      const confirmation = resolveVoiceConsent(cleanQuestion) === 'yes'
        || /^(confirm|i confirm|open emergency sos|open sos page|go ahead)$/.test(normalized)
      const rejection = resolveVoiceConsent(cleanQuestion) === 'no'
        || /^(cancel|do not open|dont open)$/.test(normalized)
      setBusy(false)
      requestInFlightRef.current = false
      if (confirmation) {
        setPendingRoute(null)
        navigateWithVoiceGuidance('/sos')
      } else if (rejection) {
        setPendingRoute(null)
        appendAssistantResponse('The Emergency SOS page was not opened. No action was taken.', { speakEvenWhenOptional: true })
      } else {
        appendAssistantResponse('To continue, explicitly say “yes” or “confirm” to open the non-sending demonstration, or say “no” to cancel. No emergency action is available here.', { speakEvenWhenOptional: true })
      }
      return true
    }

    const activeElement = document.activeElement
    const focusedControl = activeElement?.closest?.('main')
      ? activeElement.getAttribute('aria-label') || activeElement.labels?.[0]?.innerText || activeElement.innerText || activeElement.placeholder
      : lastFocusedControlRef.current
    const pageContext = {
      path: location.pathname,
      controls: getCurrentPageControls(),
      focusedControl: focusedControl?.trim() || null,
    }
    const history = messages.slice(-8).map(({ role, content }) => ({ role, content: content.slice(0, 800) }))
    let localIntent = resolveLocalGuideIntent(cleanQuestion, {
      path: location.pathname,
      controls: pageContext.controls,
      focusedControl: pageContext.focusedControl,
      history,
      lastResponse: lastExplanationRef.current || lastResponse,
      lastInstructions: getPageInstructions(location.pathname),
    })

    if (pendingDestinationRef.current && !localIntent) {
      const normalized = cleanQuestion.toLowerCase().replace(/[’']/g, '').trim()
      if (/^(cancel|never mind|nevermind|stop)$/.test(normalized)) {
        pendingDestinationRef.current = false
        localIntent = { type: 'answer', response: 'No problem. I cancelled the destination request.' }
      } else {
        const destination = cleanQuestion.replace(/\s+/g, ' ').trim()
        localIntent = {
          type: 'prepare-directions',
          route: '/navigation',
          destination,
          response: `I prepared a Google Maps handoff for ${destination}. SEE4ME cannot provide turn-by-turn directions or assess route safety. An accessible link is available on Navigation Assistance.`,
        }
      }
    }

    if (localIntent) {
      let answerText = localIntent.response
      setError('')
      setBusy(false)
      requestInFlightRef.current = false
      if (localIntent.type === 'camera-action') {
        runVisionCameraAction(localIntent.action)
        return true
      } else if (localIntent.type === 'photo-image-action') {
        runVisionImageAction(localIntent.action)
        return true
      } else if (localIntent.type === 'reader-action') {
        runReaderAction(localIntent.action)
        return true
      } else if (localIntent.type === 'location-action') {
        requestCurrentLocation()
        return true
      } else if (localIntent.type === 'open-maps') {
        focusMapsHandoff()
        return true
      } else if (localIntent.type === 'ask-destination') {
        pendingDestinationRef.current = true
      } else if (localIntent.type === 'prepare-directions') {
        pendingDestinationRef.current = false
        if (location.pathname === '/navigation') deliverVoiceDestination(localIntent.destination)
        else if (navigateWithVoiceGuidance(localIntent.route, { voiceDestination: localIntent.destination })) return true
      } else if (localIntent.type === 'pause-listening') {
        voiceControllerRef.current?.cancel()
        if (commandRestartTimerRef.current !== null) window.clearTimeout(commandRestartTimerRef.current)
        commandRestartTimerRef.current = null
        setVoiceMode(false)
      } else if (localIntent.type === 'start-listening') {
        if (voiceConsentGrantedRef.current) {
          setSpeakReplies(true)
          setVoiceMode(true)
        } else {
          answerText = 'To begin voice commands, choose Start Voice Guide and allow microphone access when your browser asks. You can continue with the keyboard in the meantime.'
        }
      } else if (localIntent.type === 'stop') {
        stopSpeech()
        if (voiceCommandModeRef.current) scheduleCommandRestart()
      } else if (localIntent.type === 'back') {
        const previousPath = goBack()
        if (previousPath) {
          pendingVoiceNavigationRef.current = previousPath
          return true
        }
        answerText = location.pathname === '/' ? 'You are already on Home.' : 'There is no earlier page in this session, so I returned to Home.'
      } else if (localIntent.type === 'navigate') {
        if (localIntent.requiresConfirmation || localIntent.route === '/sos') {
          setPendingRoute(localIntent.route)
        } else if (allowedRoutes.has(localIntent.route)) {
          if (localIntent.askDestination) pendingDestinationRef.current = true
          if (navigateWithVoiceGuidance(localIntent.route)) return true
        }
      }
      setMessages((current) => [...current, { role: 'assistant', content: answerText, local: true }])
      setLastResponse(answerText)
      lastExplanationRef.current = answerText
      setStatus(localIntent.type === 'navigate' || localIntent.type === 'back'
        ? 'Local guide is navigating.'
        : localIntent.type === 'pause-listening' ? 'Voice commands paused.'
        : localIntent.type === 'stop' ? 'Speech stopped.' : 'Local guidance ready.')
      if ((speakReplies || voiceCommandModeRef.current) && localIntent.type !== 'stop') speakAnswer(answerText)
      return true
    }

    try {
      const payload = await requestAssistant({ question: cleanQuestion, history, pageContext })
      let responseText = payload.response
      if (payload.intent === 'navigate' && allowedRoutes.has(payload.route)) {
        if (payload.route === '/sos') {
          setPendingRoute(payload.route)
          responseText = `${responseText} I will not open it until you explicitly confirm. No alert or message will be sent.`
        } else {
          if (navigateWithVoiceGuidance(payload.route)) return true
        }
      }
      const answer = { role: 'assistant', content: responseText }
      setMessages((current) => [...current, answer])
      setLastResponse(responseText)
      lastExplanationRef.current = responseText
      setStatus(speakReplies || voiceCommandModeRef.current ? 'Response ready. Speaking the answer.' : 'Response ready.')
      if (speakReplies || voiceCommandModeRef.current) speakAnswer(responseText)
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : 'The assistant request failed unexpectedly. Please try again.'
      const localFallback = 'The optional AI service is unavailable right now. I can still explain this page, list its options, repeat or stop guidance, help you go back or home, and open known SEE4ME sections. Try asking “Where am I?” or “What can I do here?”'
      setMessages((current) => [...current, { role: 'assistant', content: localFallback, local: true }])
      setLastResponse(localFallback)
      lastExplanationRef.current = localFallback
      setError(message)
      setStatus('AI is unavailable. Local guidance remains ready.')
      if (speakReplies) speakAnswer(localFallback)
    } finally {
      requestInFlightRef.current = false
      setBusy(false)
    }
    return true
  }

  useEffect(() => {
    submitQuestionRef.current = submitQuestion
  })

  const startListening = () => {
    if (busy || requestInFlightRef.current) return
    if (guidedConsentPendingRef.current) {
      setStatus('Please choose Yes or No before starting voice recognition. The microphone is still off.')
      return
    }
    if (speechActive || speechPaused) stopSpeech()
    setError('')
    setRecognizedSpeech('')
    setTranscriptIsInterim(false)
    setSpeakReplies(true)
    setVoiceMode(true)
    const started = voiceControllerRef.current?.start() || false
    if (!started) setVoiceMode(false)
  }

  useEffect(() => {
    startListeningRef.current = startListening
  })

  const stopListening = () => {
    voiceControllerRef.current?.cancel()
    if (consentListeningRef.current) {
      showConsentFallback('Listening stopped. Use Yes or No, or continue with the keyboard.')
      return
    }
    if (voiceCommandModeRef.current) setVoiceMode(false)
    if (commandRestartTimerRef.current !== null) window.clearTimeout(commandRestartTimerRef.current)
    commandRestartTimerRef.current = null
    setStatus('Voice commands stopped. You can continue with the keyboard.')
  }
  const cancelListening = () => {
    voiceControllerRef.current?.cancel()
    if (voiceCommandModeRef.current) setVoiceMode(false)
    if (commandRestartTimerRef.current !== null) window.clearTimeout(commandRestartTimerRef.current)
    commandRestartTimerRef.current = null
    setRecognizedSpeech('')
    setTranscriptIsInterim(false)
    setStatus('Listening cancelled. Use the keyboard to continue or resume voice commands when ready.')
  }

  const assistantStatus = consentListening
    ? recognitionPhase === 'starting' ? 'Waiting for microphone permission to hear yes or no.' : listening ? 'Listening for your yes or no.' : 'Waiting for your consent answer.'
    : listening
      ? recognitionPhase === 'starting' ? 'Waiting for microphone permission.' : recognitionPhase === 'stopping' ? 'Finishing recognition.' : 'Listening. Speak naturally; pause briefly when you need to think.'
    : busy ? 'Thinking. Processing your question.'
      : speechActive ? 'Speaking the response.'
        : status || 'Waiting for your question.'

  return (
    <div className="assistant-widget">
      {showLauncher && <button
        ref={launcherRef}
        type="button"
        className="assistant-launcher"
        aria-expanded={open}
        aria-controls="see4me-assistant-panel"
        onClick={() => {
          if (open) closeAssistant()
          else { setMode('text'); setKeyboardOpen(true); setOpen(true) }
        }}
      >
        <MessageCircle size={19} aria-hidden="true" />
        <span>Ask SEE4ME</span>
      </button>}
      {open && <section id="see4me-assistant-panel" className="website-assistant" role="region" aria-labelledby="assistant-heading">
        <div className="assistant-heading">
          <div><h2 id="assistant-heading">{mode === 'voice' ? 'Voice Assistant' : 'Ask SEE4ME'}</h2><p>{mode === 'voice' ? 'Speak naturally; your words are not sent until the turn is complete.' : 'Website answers with page-aware context'}</p></div>
          <button type="button" className="assistant-close" onClick={closeAssistant} aria-label="Close assistant"><X size={19} /></button>
        </div>
        <p className="assistant-privacy" id="assistant-privacy-note">When AI is configured, your question, recent chat, and this page’s control labels are sent to its provider. If AI is unavailable, the request is not forwarded. Avoid sensitive information.</p>
        {awaitingVoiceConsent && <section className="assistant-confirmation" role="group" aria-labelledby="voice-consent-title">
          <h3 id="voice-consent-title">{VOICE_CONSENT_QUESTION}</h3>
          <p>Voice input did not start. Use these keyboard-accessible choices, or continue with the keyboard.</p>
          <div className="assistant-actions">
            <button ref={consentYesRef} type="button" className="button button-primary" onClick={confirmVoiceConsent}>Yes, start listening</button>
            <button type="button" className="button button-secondary" onClick={declineVoiceConsent}>No, keep microphone off</button>
          </div>
        </section>}
        {mode === 'voice' && <section className="assistant-voice" aria-label="Voice conversation controls">
          <div className={`assistant-mic-orb${listening ? ' is-listening' : ''}`} aria-hidden="true"><Mic size={31} /></div>
          <div className="assistant-transcript" aria-describedby="assistant-transcript-label">
            <strong id="assistant-transcript-label">{consentListening ? 'Consent answer' : transcriptIsInterim ? 'Recognized speech preview' : 'Recognized speech'}</strong>
            <p>{recognizedSpeech || (consentListening ? 'Please say yes or no.' : guidedFlowStarted ? 'The guide will listen after the welcome.' : 'Your words will appear here after you start listening.')}</p>
          </div>
          <div className="assistant-voice-actions">
            {!guidedFlowStarted && !guidedConsentPending && <button ref={voiceStartRef} type="button" className="button button-primary assistant-listen-button" onClick={startListening} disabled={listening || busy || (voiceCommandMode && (speechActive || speechPaused))}>
              <Mic size={21} aria-hidden="true" /> Start Listening
            </button>}
            {guidedFlowStarted && <p className="assistant-listening-note" role="status">{consentListening ? 'Listening for your yes or no.' : voiceCommandMode ? 'Listening automatically.' : 'Voice listening is off.'}</p>}
            <button type="button" className="button button-secondary" onClick={stopListening} disabled={!listening || busy}>
              <Square size={18} aria-hidden="true" /> Stop Listening
            </button>
            <button type="button" className="button button-quiet" onClick={cancelListening} disabled={!listening || busy}>
              <X size={18} aria-hidden="true" /> Cancel Listening
            </button>
          </div>
          <button type="button" className="assistant-keyboard-toggle" aria-expanded={keyboardOpen} aria-controls="assistant-question-form" onClick={() => {
            if (!keyboardOpen) {
              if (listening) voiceControllerRef.current?.cancel()
              if (voiceCommandModeRef.current) setVoiceMode(false)
              if (commandRestartTimerRef.current !== null) window.clearTimeout(commandRestartTimerRef.current)
              commandRestartTimerRef.current = null
              setKeyboardOpen(true)
            } else {
              setKeyboardOpen(false)
              setMode('voice')
              if (voiceConsentGrantedRef.current) {
                setVoiceMode(true)
                setStatus('Resuming voice commands.')
                scheduleCommandRestart(0)
              }
            }
          }}>
            {keyboardOpen
              ? voiceConsentGranted ? 'Resume voice commands' : 'Use voice instead'
              : voiceCommandMode ? 'Pause voice commands; use keyboard' : 'Use keyboard instead'}
          </button>
        </section>}
        {microphoneGranted && !voiceCommandMode && (voiceConsentGranted || !guidedFlowStarted) && <p className="assistant-privacy">Microphone permission is granted, but listening is paused. Choose Resume voice commands or use the keyboard.</p>}
        {voiceCommandMode && <p className="assistant-privacy">Voice commands are on. The guide listens after each spoken reply. Say “stop listening” or choose the keyboard control to pause.</p>}
        <p className="assistant-status" role="status" aria-live={speakReplies ? 'off' : 'polite'} aria-atomic="true">{assistantStatus}</p>
        {error && <p className="assistant-error" role="alert">{error}</p>}
        <ol className="assistant-messages" role="log" aria-label="Conversation" aria-live={speakReplies ? 'off' : 'polite'} aria-relevant="additions">
          {messages.length === 0 && <li className="assistant-empty">Ask about SEE4ME pages, controls, or features. Follow-up questions use this conversation.</li>}
          {messages.map((message, index) => <li className={`assistant-message message-${message.role}`} key={`${index}-${message.role}`}>
            <strong>{message.role === 'user' ? 'You' : message.local ? 'SEE4ME local guide' : 'SEE4ME'}</strong>
            <p>{message.content}</p>
          </li>)}
        </ol>
        {pendingRoute === '/sos' && <div className="assistant-confirmation" role="group" aria-labelledby="assistant-confirm-title">
          <h3 id="assistant-confirm-title">Confirm page navigation</h3>
          <p>Open Emergency SOS? This only opens its demonstration page. No message or alert will be sent.</p>
          <div className="assistant-actions">
            <button type="button" className="button button-danger" onClick={() => { setPendingRoute(null); navigateWithVoiceGuidance('/sos') }}>Open SOS page</button>
            <button type="button" className="button button-secondary" onClick={() => setPendingRoute(null)}>Cancel</button>
          </div>
        </div>}
        {(mode === 'text' || keyboardOpen) && <form id="assistant-question-form" className="assistant-form" onSubmit={(event) => { event.preventDefault(); submitQuestion(question) }}>
          <label className="field-label" htmlFor="assistant-question">Your question</label>
          <input
            ref={inputRef}
            id="assistant-question"
            type="text"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            aria-describedby="assistant-privacy-note"
            placeholder="Ask in your own words…"
            maxLength={2000}
            disabled={busy || listening}
          />
          <div className="assistant-actions">
            {mode === 'text' && <button type="button" className="button button-secondary" onClick={() => { setMode('voice'); setKeyboardOpen(false) }}>
              <Mic size={17} aria-hidden="true" /> Use voice instead
            </button>}
            <button type="submit" className="button button-primary" disabled={busy || listening || !question.trim()}>
              <Send size={17} aria-hidden="true" /> Ask
            </button>
          </div>
        </form>}
        <div className="assistant-speech">
          <label className="assistant-speech-toggle"><input type="checkbox" checked={speakReplies || voiceCommandMode} disabled={voiceCommandMode} onChange={(event) => {
            setSpeakReplies(event.target.checked)
            if (!event.target.checked) stopSpeech()
          }} /> Speak answers aloud</label>
          <div className="assistant-actions">
            <button type="button" className="assistant-speech-button" onClick={() => speakAnswer(lastResponse, { speakEvenWhenOptional: true })} disabled={!lastResponse}>Repeat Response</button>
            <button type="button" className="assistant-speech-button" onClick={() => { window.speechSynthesis?.pause(); setSpeechPaused(true) }} disabled={!speechActive || speechPaused}>Pause</button>
            <button type="button" className="assistant-speech-button" onClick={() => { window.speechSynthesis?.resume(); setSpeechPaused(false) }} disabled={!speechPaused}>Resume</button>
            <button type="button" className="assistant-speech-button" onClick={() => {
              stopSpeech()
              if (voiceCommandModeRef.current) scheduleCommandRestart()
            }} disabled={!speechActive && !speechPaused}>Stop Speaking</button>
          </div>
        </div>
      </section>}
    </div>
  )
}

function GuidanceCentre({ page, onHearInstructions, onTalk, onRepeatInstructions, onListOptions, onStop, onBack, onHome }) {
  return (
    <section id="guidance-centre" className="accessibility-center" aria-labelledby="guidance-centre-title">
      <div className="accessibility-center-heading">
        <div>
          <p className="eyebrow">Voice-first help, always available</p>
          <h2 id="guidance-centre-title">Guidance Centre</h2>
          <p>Current page: <strong>{page[0]}</strong>. {page[0] === 'Home'
            ? 'Explore the tool cards and page links, or ask the Guide to open a section. Keyboard controls remain available.'
            : 'Start Voice Guide from Home once and allow microphone access to use hands-free voice commands; keyboard controls remain available.'}</p>
        </div>
        <span className="accessibility-center-badge"><ShieldCheck size={17} aria-hidden="true" /> Voice and keyboard</span>
      </div>
      <div className="accessibility-center-grid">
        <button type="button" className="accessibility-center-action" onClick={onHearInstructions}><Volume2 size={19} aria-hidden="true" /><span>Hear Instructions</span></button>
        <button type="button" className="accessibility-center-primary" onClick={onTalk}>
          <Mic size={21} aria-hidden="true" /><span><strong>Talk to Guide</strong><small>Ask in your own words. Opening this panel does not request microphone access.</small></span><ArrowRight size={18} aria-hidden="true" />
        </button>
        <button type="button" className="accessibility-center-action" onClick={onRepeatInstructions}><RotateCcw size={18} aria-hidden="true" /><span>Repeat Instructions</span></button>
        <button type="button" className="accessibility-center-action" onClick={onListOptions}><List size={19} aria-hidden="true" /><span>Available Options</span></button>
        <button type="button" className="accessibility-center-action" onClick={onStop}><Square size={17} aria-hidden="true" /><span>Stop Speaking</span></button>
        <button type="button" className="accessibility-center-action" onClick={onBack}><ArrowLeft size={18} aria-hidden="true" /><span>Go Back</span></button>
        <button type="button" className="accessibility-center-action" onClick={onHome}><House size={18} aria-hidden="true" /><span>Go Home</span></button>
      </div>
    </section>
  )
}

function Layout({ speak, stop, children, theme, setTheme }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [homeContentUnlocked, setHomeContentUnlocked] = useState(false)
  const [status, setStatus] = useState('')
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [assistantMode, setAssistantMode] = useState('text')
  const lastGuidanceRef = useRef('')
  const lastExplanationRef = useRef('')
  const routeHistoryRef = useRef([])
  const currentPathRef = useRef(location.pathname)
  const guidedStartedRef = useRef(false)
  const guidedStartRef = useRef(null)
  const isHome = location.pathname === '/' && !homeContentUnlocked
  const acceptVoiceConsent = useCallback(() => {
    setHomeContentUnlocked(true)
    navigate('/')
  }, [navigate])
  const page = pageInfo[location.pathname] || pageInfo['/']
  const openAssistant = useCallback((mode = 'voice') => {
    setAssistantMode(mode)
    setAssistantOpen(true)
  }, [])

  const goBack = useCallback(() => {
    const previousPath = routeHistoryRef.current.pop()
    if (previousPath) {
      currentPathRef.current = previousPath
      navigate(previousPath)
      return previousPath
    }
    if (location.pathname !== '/') {
      currentPathRef.current = '/'
      navigate('/')
      return '/'
    }
    return null
  }, [location.pathname, navigate])

  const hearInstructions = () => {
    lastGuidanceRef.current = getPageInstructions(location.pathname)
    lastExplanationRef.current = lastGuidanceRef.current
    setStatus(`Speaking instructions for ${page[0]}.`)
    speak(lastGuidanceRef.current)
  }
  const repeatInstructions = () => {
    const instructions = lastGuidanceRef.current || getPageInstructions(location.pathname)
    lastGuidanceRef.current = instructions
    lastExplanationRef.current = instructions
    setStatus(`Repeating instructions for ${page[0]}.`)
    speak(instructions)
  }
  const listOptions = () => {
    const options = resolveLocalGuideIntent('available options', {
      path: location.pathname,
      controls: getCurrentPageControls(),
    })
    const message = options?.response || 'No page options are available to list.'
    lastGuidanceRef.current = message
    lastExplanationRef.current = message
    setStatus(`Reading available options for ${page[0]}.`)
    speak(message)
  }
  const handleBack = () => {
    const previousPath = goBack()
    setStatus(previousPath
      ? `Going back to ${pageInfo[previousPath]?.[0] || 'the previous page'}.`
      : 'You are already at Home.')
  }
  const handleHome = () => {
    if (location.pathname === '/') {
      setStatus('You are already at Home.')
      return
    }
    navigate('/')
    setStatus('Going to Home.')
  }
  const startGuidedExperience = () => {
    if (guidedStartedRef.current) {
      openAssistant('voice')
      setStatus('The guided introduction has already started. Use Talk to Guide or the keyboard option to continue.')
      return
    }
    guidedStartedRef.current = true
    if (guidedStartRef.current) guidedStartRef.current()
    else {
      openAssistant('voice')
      setStatus('The guide is opening. If the introduction does not begin, use Talk to Guide or the keyboard option.')
    }
  }

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    if (currentPathRef.current !== location.pathname) {
      routeHistoryRef.current.push(currentPathRef.current)
      currentPathRef.current = location.pathname
    }
    lastGuidanceRef.current = getPageInstructions(location.pathname)
  }, [location.pathname])

  const previousFocusPathRef = useRef(location.pathname)
  useEffect(() => {
    if (previousFocusPathRef.current === location.pathname) return
    previousFocusPathRef.current = location.pathname
    const heading = document.querySelector('#main-content h1')
    if (heading) {
      heading.setAttribute('tabindex', '-1')
      heading.focus()
    }
  }, [location.pathname])

  const assistantContext = {
    openAssistant,
    startGuidedExperience,
    homeContentUnlocked,
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <AssistantContext.Provider value={assistantContext}>
        {!isHome && <Header status={status} setStatus={setStatus} theme={theme} setTheme={setTheme} />}
        {!isHome && <GuidanceCentre
          page={page}
          onHearInstructions={hearInstructions}
          onTalk={() => openAssistant('voice')}
          onRepeatInstructions={repeatInstructions}
          onListOptions={listOptions}
          onStop={() => {
            window.dispatchEvent(new Event('see4me:stop-assistant-speech'))
            stop()
            setStatus('Speech stopped.')
          }}
          onBack={handleBack}
          onHome={handleHome}
        />}
        <WebsiteAssistant open={assistantOpen} setOpen={setAssistantOpen} mode={assistantMode} setMode={setAssistantMode} speak={speak} stop={stop} goBack={goBack} lastExplanationRef={lastExplanationRef} guidedStartRef={guidedStartRef} homeContentUnlocked={homeContentUnlocked} onVoiceConsentAccepted={acceptVoiceConsent} showLauncher={!isHome} />
        {children}
        {!isHome && <Footer />}
      </AssistantContext.Provider>
    </div>
  )
}

function PageFrame({ eyebrow, title, intro, children, className = '' }) {
  return <section className={`page-frame ${className}`} aria-labelledby="page-title">
    {eyebrow && <p className="eyebrow">{eyebrow}</p>}
    <h1 id="page-title">{title}</h1>
    {intro && <p className="page-intro">{intro}</p>}
    {children}
  </section>
}

function Home() {
  const { startGuidedExperience, homeContentUnlocked } = useContext(AssistantContext)
  useEffect(() => {
    document.title = 'Home | SEE4ME'
  }, [])
  if (homeContentUnlocked) {
    return <main id="main-content">
      <section className="hero-section">
        <div className="hero-copy">
          <p className="eyebrow">Welcome to SEE4ME</p>
          <h1>Your accessible guide to everyday tools.</h1>
          <p className="hero-description">See the world through intelligence. Explore practical tools with voice, keyboard, or touch. This is a public preview; some advanced services are not connected.</p>
          <div className="hero-buttons">
            <Link className="button button-primary" to="/dashboard">Explore SEE4ME <ArrowRight size={17} aria-hidden="true" /></Link>
            <Link className="button button-secondary" to="/about">Get to know us</Link>
          </div>
        </div>
        <div className="hero-art" aria-label="SEE4ME assistive technology preview">
          <div className="art-glow" /><div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
          <div className="art-person"><div className="person-head" /><div className="person-body" /><div className="person-arm" /><div className="person-phone"><Mic size={17} aria-hidden="true" /></div></div>
          <div className="art-card art-card-top"><Eye size={16} aria-hidden="true" /> Everyday access</div>
          <div className="art-card art-card-bottom"><AudioLines size={16} aria-hidden="true" /> Information, your way</div>
        </div>
      </section>
      <section className="section-block" aria-labelledby="home-tools-title">
        <div className="section-heading"><div><p className="eyebrow">A helpful place to start</p><h2 id="home-tools-title">Explore the toolkit</h2></div><Link className="text-link" to="/features">All features <ArrowRight size={16} aria-hidden="true" /></Link></div>
        <ToolGrid />
      </section>
      <section className="home-trust" aria-label="SEE4ME principles">
        <p>Built around three simple principles</p>
        <div><span>01</span><strong>Clear by design</strong><span>Simple, consistent interactions.</span></div>
        <div><span>02</span><strong>Choice always</strong><span>Voice, keyboard, and touch.</span></div>
        <div><span>03</span><strong>Honest technology</strong><span>Clear about what works—and what doesn’t.</span></div>
      </section>
      <section className="honesty-banner">
        <div className="banner-icon"><ShieldCheck size={20} aria-hidden="true" /></div>
        <div><h2>Technology should earn your trust.</h2><p>SEE4ME is a prototype. Image understanding, OCR, turn-by-turn directions, and real emergency alerts are not available.</p></div>
        <Link className="text-link" to="/help">What to expect <ArrowRight size={16} aria-hidden="true" /></Link>
      </section>
    </main>
  }
  return <main id="main-content" className="home-entry">
    <button className="button button-primary welcome-guided-button" type="button" onClick={startGuidedExperience}>
      <Play size={22} aria-hidden="true" /> START VOICE GUIDE
    </button>
  </main>
}

function ToolGrid({ items = toolCards }) {
  return <div className="tool-grid">{items.map(({ to, icon: Icon, title, text }) => <Link className="tool-card" to={to} key={to}>
    <span className="tool-icon"><Icon size={22} aria-hidden="true" /></span><span className="tool-card-arrow"><ArrowRight size={18} aria-hidden="true" /></span>
    <h3>{title}</h3><p>{text}</p><span className="card-link">Explore tool</span>
  </Link>)}</div>
}

function About() {
  return <main id="main-content"><PageFrame eyebrow="Our purpose" title="Independence starts with access." intro="SEE4ME brings assistive ideas into one welcoming place—with clarity, dignity, and the people who use them at the center.">
    <div className="content-card about-card"><h2>Built to support, not replace</h2><p>Access to information can make everyday moments easier. SEE4ME is being developed as a collection of browser-based tools that can help people read text, explore images, and use voice commands.</p><p>This version is an early demonstration. We are transparent when a capability needs a service or connection that is not yet available. It should not be relied on for safety-critical decisions.</p><Link className="button button-primary" to="/features">Explore the features <ArrowRight size={17} /></Link></div>
    <div className="principle-grid"><article><span>01</span><h2>Designed with care</h2><p>Semantic structure, keyboard access, and understandable language are foundational—not add-ons.</p></article><article><span>02</span><h2>Control stays with you</h2><p>Speech, camera, and location features only activate after an explicit action.</p></article><article><span>03</span><h2>Honesty over hype</h2><p>We distinguish available browser features from integrations still needed for a production service.</p></article></div>
  </PageFrame></main>
}

function Features() {
  return <main id="main-content"><PageFrame eyebrow="The toolkit" title="Useful tools, thoughtfully brought together." intro="Explore each tool at your own pace. The current build is a functional browser demonstration, and each page explains its limitations."><ToolGrid /></PageFrame></main>
}

function Dashboard() {
  return <main id="main-content"><PageFrame eyebrow="Your space" title="Welcome to your dashboard." intro="A public preview of the SEE4ME toolkit. Choose a tool to explore how it works.">
    <div className="notice notice-info"><ShieldCheck size={19} /><p><strong>Preview mode.</strong> There is no account service connected, so this dashboard is open to explore. Do not enter sensitive personal information.</p></div>
    <h2 className="subsection-title">Your assistive tools</h2><ToolGrid />
    <div className="dashboard-bottom"><div><h2>Need a hand?</h2><p>Find keyboard tips, browser support notes, and answers about this preview.</p></div><Link to="/help" className="button button-secondary">Visit help &amp; support <ArrowRight size={17} /></Link></div>
    <div className="account-shortcuts"><Link to="/profile">Profile preview</Link><Link to="/settings">Accessibility settings</Link><Link to="/admin">Admin access status</Link></div>
  </PageFrame></main>
}

function CapabilityNote({ children, variant = 'warning' }) {
  return <div className={`notice notice-${variant}`} role="status"><CircleHelp size={19} aria-hidden="true" /><p>{children}</p></div>
}

function VisionAssistant() {
  const [preview, setPreview] = useState('')
  const [message, setMessage] = useState('')
  const [analysis, setAnalysis] = useState('')
  const [analysisError, setAnalysisError] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisAttempt, setAnalysisAttempt] = useState(0)
  const updatePreview = useCallback((value) => {
    setPreview(value)
    setAnalysis('')
    setAnalysisError('')
    setAnalyzing(false)
  }, [])
  const [cameraOn, setCameraOn] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const inputRef = useRef(null)
  const uploadButtonRef = useRef(null)
  const videoRef = useRef(null)
  const streamRef = useRef(null)

  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), [])
  useEffect(() => {
    if (cameraOn && videoRef.current && streamRef.current) videoRef.current.srcObject = streamRef.current
  }, [cameraOn])
  useEffect(() => () => {
    if (preview.startsWith('blob:')) URL.revokeObjectURL(preview)
  }, [preview])
  const loadImage = (file) => {
    if (!file) return
    if (!file.type.startsWith('image/')) { setMessage('Please choose an image file.'); return }
    if (file.size > 10 * 1024 * 1024) { setMessage('This image is larger than 10 MB. Choose a smaller image.'); return }
    const url = URL.createObjectURL(file)
    updatePreview(url)
    setMessage(`Image preview ready: ${file.name}. The image stays in this browser; local object analysis will start now.`)
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setCameraOn(false)
  }
  const openCamera = useCallback(async (report) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      const error = 'Camera access is not available in this browser or page context. Upload an image instead.'
      setCameraError(error)
      report?.(error)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      streamRef.current = stream
      setCameraError('')
      setCameraOn(true)
      report?.('Camera ready. Say “capture photo” when you are ready. The image will be checked by the local object model.')
    } catch (error) {
      const message = `Could not access the camera: ${error.message}. Check browser permission or upload an image instead.`
      setCameraError(message)
      report?.(message)
    }
  }, [])
  const capture = useCallback((report) => {
    const video = videoRef.current
    if (!video?.videoWidth) {
      const error = 'The camera is not ready yet. Wait a moment and try again.'
      setCameraError(error)
      report?.(error)
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d')?.drawImage(video, 0, 0)
    updatePreview(canvas.toDataURL('image/jpeg', 0.88))
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setCameraOn(false)
    const confirmation = 'Photo captured. Local object analysis will start now. Say “retake photo” for another.'
    setMessage(confirmation)
    report?.(confirmation)
  }, [updatePreview])
  useEffect(() => {
    const handleVoiceCameraAction = (event) => {
      event.preventDefault()
      if (event.detail?.action === 'open' && cameraOn) {
        event.detail?.report?.('The camera is already open. Say “capture photo” when ready.')
      } else if (cameraOn) capture(event.detail?.report)
      else openCamera(event.detail?.report)
    }
    window.addEventListener('see4me:vision-camera-action', handleVoiceCameraAction)
    return () => window.removeEventListener('see4me:vision-camera-action', handleVoiceCameraAction)
  }, [cameraOn, capture, openCamera])
  useEffect(() => {
    const handleVoiceImageAction = (event) => {
      event.preventDefault()
      if (event.detail?.action === 'remove') {
        updatePreview('')
        setMessage('The image was removed from the preview.')
        event.detail?.report?.('The image and its object analysis were removed.')
        return
      }
      uploadButtonRef.current?.focus()
      event.detail?.report?.('To open your device’s image picker, activate the Upload an image button. Browsers require a direct action for file access.')
    }
    window.addEventListener('see4me:vision-image-action', handleVoiceImageAction)
    return () => window.removeEventListener('see4me:vision-image-action', handleVoiceImageAction)
  }, [updatePreview])
  useEffect(() => {
    if (!preview) return undefined
    let cancelled = false
    const image = new Image()
    image.onerror = () => {
      if (cancelled) return
      const error = 'The image could not be loaded for local analysis. Try another image.'
      setAnalysisError(error)
      setAnalyzing(false)
      window.dispatchEvent(new CustomEvent('see4me:assistant-announce', { detail: { message: error } }))
    }
    image.onload = async () => {
      if (cancelled) return
      setAnalyzing(true)
      setAnalysisError('')
      setAnalysis('')
      window.dispatchEvent(new CustomEvent('see4me:assistant-announce', { detail: { message: 'Loading the browser object model and checking this image. This may take a moment.' } }))
      try {
        const model = await loadLocalVisionModel()
        const detections = await model.detect(image, 10, 0.45)
        if (cancelled) return
        const objects = detections.slice(0, 5).map((detection) => {
          const center = detection.bbox[0] + detection.bbox[2] / 2
          const position = center < image.naturalWidth / 3 ? 'on the left' : center > image.naturalWidth * 2 / 3 ? 'on the right' : 'near the centre'
          return `${detection.class} ${position}`
        })
        const result = objects.length
          ? `The local model recognized ${objects.join(', ')}. It may be wrong and cannot tell distance or whether anything blocks your path.`
          : 'The local model could not confidently recognize common objects. That does not mean the path is clear.'
        setAnalysis(result)
        setMessage('Local object analysis finished. It is not a safety assessment.')
        window.dispatchEvent(new CustomEvent('see4me:assistant-announce', { detail: { message: result } }))
      } catch (error) {
        if (cancelled) return
        const detail = error instanceof Error ? error.message : 'The local model failed to load.'
        const failure = `Local image analysis failed: ${detail}. Check your connection and retry.`
        setAnalysisError(failure)
        window.dispatchEvent(new CustomEvent('see4me:assistant-announce', { detail: { message: failure } }))
      } finally {
        if (!cancelled) setAnalyzing(false)
      }
    }
    image.src = preview
    return () => { cancelled = true }
  }, [preview, analysisAttempt])
  return <main id="main-content"><PageFrame eyebrow="Assistive tool" title="AI Vision Assistant" intro="Choose or capture an image for local object recognition. The image stays in your browser; model weights may download on first use.">
    <CapabilityNote>Object recognition runs in your browser after the model downloads. It may miss or misidentify objects; it does not read image text, reliably detect obstacles, measure distance, or assess safety. After voice consent, say “take a picture” or “upload an image”.</CapabilityNote>
    <div className="tool-workspace"><div className="workspace-controls">
      <h2>Choose an image</h2><p>JPG, PNG, GIF, or WEBP. Maximum file size: 10 MB.</p>
      <input ref={inputRef} hidden type="file" accept="image/*" onChange={(event) => loadImage(event.target.files?.[0])} aria-label="Choose an image file" />
      <button ref={uploadButtonRef} className="button button-primary" type="button" onClick={() => inputRef.current?.click()}><Upload size={18} /> Upload an image</button>
      <button className="button button-secondary" type="button" onClick={cameraOn ? capture : openCamera}><Camera size={18} />{cameraOn ? 'Capture photo' : 'Use camera'}</button>
      {preview && <button className="button button-quiet" type="button" onClick={() => { updatePreview(''); setMessage('Image removed from the preview.') }}>Remove image</button>}
      {cameraError && <p className="field-error" role="alert">{cameraError}</p>}
      <p className="small-note">Your image stays in this browser preview and is not uploaded.</p>
      {message && <p className="inline-status" role="status">{message}</p>}
      {analyzing && <p className="inline-status" role="status" aria-live="polite">Loading the local model or analyzing the image…</p>}
      {analysisError && <div role="alert"><p className="field-error">{analysisError}</p><button className="button button-secondary" type="button" onClick={() => setAnalysisAttempt((attempt) => attempt + 1)}>Retry analysis</button></div>}
      {analysis && <p className="inline-status" role="status" aria-live="polite">{analysis}</p>}
    </div><div className="image-preview" aria-label="Image preview area">
      {cameraOn && <video ref={videoRef} autoPlay playsInline aria-label="Live camera preview" />}
      {!cameraOn && preview && <img src={preview} alt="Selected image preview." />}
      {!cameraOn && !preview && <div className="empty-preview"><Camera size={34} /><p>Your image preview will appear here</p></div>}
    </div></div>
  </PageFrame></main>
}

function TextReader({ speak, stop }) {
  const [text, setText] = useState('')
  const [fileMessage, setFileMessage] = useState('')
  const [isPaused, setIsPaused] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const fileRef = useRef(null)
  const loadFile = async (file) => {
    if (!file) return
    if (!file.type.startsWith('text/') && !/\.(txt|md|csv|json)$/i.test(file.name)) {
      setFileMessage('This preview supports plain text files only. OCR for images and PDF documents is not configured.')
      return
    }
    if (file.size > 2 * 1024 * 1024) { setFileMessage('This file is larger than 2 MB. Choose a smaller text file.'); return }
    try { setText(await file.text()); setFileMessage(`${file.name} loaded. Contents are read locally in your browser.`) }
    catch (error) { setFileMessage(`Could not read this file: ${error.message}`) }
  }
  const startReading = useCallback((onComplete) => {
    if (!text.trim()) { setFileMessage('Add or upload text before starting speech.'); return }
    if (speak(text, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => {
        setIsSpeaking(false)
        setIsPaused(false)
        setFileMessage('Finished reading. Say “repeat the text” to hear it again.')
        onComplete?.()
      },
      onError: (event) => {
        setIsSpeaking(false)
        setIsPaused(false)
        setFileMessage(`Speech could not be completed: ${event.error}.`)
        onComplete?.()
      },
    })) {
      setIsPaused(false)
      setFileMessage('Starting speech.')
    } else {
      setFileMessage('Speech synthesis is not available in this browser.')
      onComplete?.()
    }
  }, [speak, text])
  const pause = () => { if (isSpeaking && window.speechSynthesis?.speaking) { window.speechSynthesis.pause(); setIsPaused(true) } }
  const resume = () => { if (window.speechSynthesis?.paused) { window.speechSynthesis.resume(); setIsPaused(false) } }
  useEffect(() => {
    const handleVoiceReaderAction = (event) => {
      if (!['read', 'repeat'].includes(event.detail?.action)) return
      event.preventDefault()
      if (!text.trim()) {
        event.detail?.report?.('Add or upload text first. You can use the keyboard to enter or select a plain-text file.')
        return
      }
      event.detail?.report?.('Reading your text now. I will resume voice commands when reading finishes.', { silent: true })
      startReading(event.detail?.onComplete)
    }
    window.addEventListener('see4me:reader-action', handleVoiceReaderAction)
    return () => window.removeEventListener('see4me:reader-action', handleVoiceReaderAction)
  }, [startReading, text])
  return <main id="main-content"><PageFrame eyebrow="Assistive tool" title="Text Reader" intro="Read text aloud with your browser’s built-in speech synthesis. Text files are processed locally; image and PDF OCR are not available in this preview.">
    <div className="tool-workspace reader-workspace"><div className="reader-controls">
      <h2>Your text</h2>
      <input ref={fileRef} hidden type="file" accept=".txt,.md,.csv,.json,text/*" onChange={(event) => loadFile(event.target.files?.[0])} aria-label="Upload a text file" />
      <button type="button" className="button button-secondary" onClick={() => fileRef.current?.click()}><Upload size={18} /> Upload text file</button>
      <p className="small-note">Supported: TXT, Markdown, CSV, JSON, and other plain-text files up to 2 MB.</p>
    </div>
    <label className="field-label" htmlFor="reader-text">Text to read</label>
    <textarea id="reader-text" className="reader-textarea" value={text} onChange={(event) => setText(event.target.value)} placeholder="Type or paste text here…" rows={9} />
    <div className="reader-buttons">
      <button type="button" className="button button-primary" onClick={() => startReading()}><Play size={17} /> Start speaking</button>
      <button type="button" className="button button-secondary" onClick={pause} disabled={!isSpeaking || isPaused}><Pause size={17} /> Pause</button>
      <button type="button" className="button button-secondary" onClick={resume} disabled={!isPaused}><Play size={17} /> Resume</button>
      <button type="button" className="button button-secondary" onClick={() => startReading()} disabled={!text}><RotateCcw size={16} /> Repeat text</button>
      <button type="button" className="button button-quiet" onClick={() => { stop(); setIsPaused(false); setIsSpeaking(false) }}><Square size={16} /> Stop</button>
      <button type="button" className="button button-quiet" onClick={() => { navigator.clipboard?.writeText(text).then(() => setFileMessage('Text copied to clipboard.')).catch((error) => setFileMessage(`Could not copy text: ${error.message}`)) }} disabled={!text}><FileText size={17} /> Copy text</button>
    </div>
    {fileMessage && <p className="inline-status" role="status">{fileMessage}</p>}
    </div>
  </PageFrame></main>
}

function VoiceAssistant() {
  const { openAssistant } = useContext(AssistantContext)
  return <main id="main-content"><PageFrame eyebrow="Assistive tool" title="Voice Assistant" intro="Ask natural-language questions about the entire SEE4ME website by typing or speaking.">
    <section className="content-card voice-overview">
      <div className="voice-orb"><AudioLines size={33} aria-hidden="true" /></div>
      <div><h2>A patient, page-aware guide</h2><p>Speak a complete question, pause briefly, and SEE4ME will wait for your turn to finish before sending it. Interim words are shown as a preview, not submitted. Your current page and recent conversation provide context.</p></div>
      <button className="button button-primary voice-page-start" type="button" onClick={() => openAssistant('voice')}><Mic size={19} aria-hidden="true" /> Start a voice conversation</button>
    </section>
    <div className="notice notice-info voice-provider-note"><CircleHelp size={19} aria-hidden="true" /><p>Local website commands work without an API key. Broader AI conversation requires optional server-side configuration. The microphone starts only after you choose Start Listening or Start Voice Guide and allow browser permission. Keyboard access remains available.</p></div>
    <section className="content-card voice-how-to">
      <h2>How to talk with SEE4ME</h2>
      <ol>
        <li>On Home, choose Start Voice Guide once and allow the browser microphone prompt. Permission is requested by the shared voice-recognition controller.</li>
        <li>The guide speaks its introduction and command examples before listening for commands. Voice recognition does not start before browser permission.</li>
        <li>Speak naturally; interim words are previews, and a 2-second pause or Stop Listening finishes each turn.</li>
        <li>After each spoken reply, listening resumes automatically. Choose Pause voice commands; use keyboard to pause, or Resume voice commands to continue.</li>
        <li>Enable Speak answers aloud if you want spoken replies. Repeat Response, Pause, Resume, and Stop Speaking control playback.</li>
      </ol>
    </section>
    <h2 className="subsection-title">Manual navigation alternatives</h2>
    <div className="command-list">
      <Link to="/dashboard" className="command-button"><span>Open dashboard</span><ArrowRight size={17} aria-hidden="true" /></Link>
      <Link to="/reader" className="command-button"><span>Open Text Reader</span><ArrowRight size={17} aria-hidden="true" /></Link>
      <Link to="/vision" className="command-button"><span>Open AI Vision</span><ArrowRight size={17} aria-hidden="true" /></Link>
      <Link to="/help" className="command-button"><span>Open Help and Support</span><ArrowRight size={17} aria-hidden="true" /></Link>
    </div>
  </PageFrame></main>
}

function NavigationPage() {
  const routeLocation = useLocation()
  const initialDestination = typeof routeLocation.state?.voiceDestination === 'string'
    ? routeLocation.state.voiceDestination
    : ''
  const [location, setLocation] = useState('')
  const [message, setMessage] = useState('')
  const [destination, setDestination] = useState(initialDestination)
  const mapLinkRef = useRef(null)
  const [mapUrl, setMapUrl] = useState(() => initialDestination
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(initialDestination)}`
    : '')
  const directionsUrl = useCallback((place, origin = location) => {
    const params = new URLSearchParams({ api: '1', destination: place })
    if (origin) params.set('origin', origin)
    return `https://www.google.com/maps/dir/?${params.toString()}`
  }, [location])
  const prepareDestination = useCallback((place) => {
    const cleanDestination = place.trim()
    if (!cleanDestination) return
    setDestination(cleanDestination)
    setMapUrl(directionsUrl(cleanDestination))
    setMessage(`Google Maps route prepared for ${cleanDestination}. SEE4ME does not provide turn-by-turn directions.`)
  }, [directionsUrl])
  useEffect(() => {
    const handleVoiceDestination = (event) => {
      event.preventDefault()
      prepareDestination(event.detail?.destination || '')
    }
    window.addEventListener('see4me:prepare-directions', handleVoiceDestination)
    return () => window.removeEventListener('see4me:prepare-directions', handleVoiceDestination)
  }, [prepareDestination])
  useEffect(() => {
    const handleVoiceOpenMap = (event) => {
      event.preventDefault()
      if (!mapUrl) {
        event.detail?.requestDestination?.()
        event.detail?.report?.('Please say a destination first. I will prepare a Google Maps route.')
        return
      }
      mapLinkRef.current?.focus()
      event.detail?.report?.(`The Google Maps route for ${destination} is ready. Activate the focused link to continue; your browser may require a direct action.`)
    }
    window.addEventListener('see4me:open-maps', handleVoiceOpenMap)
    return () => window.removeEventListener('see4me:open-maps', handleVoiceOpenMap)
  }, [destination, mapUrl])
  const locate = useCallback((report) => {
    if (!navigator.geolocation) {
      const error = 'Location is not supported by this browser.'
      setMessage(error)
      report?.(error)
      return
    }
    setMessage('Requesting your location. Your browser will ask for permission.')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coordinates = `${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)}`
        setLocation(coordinates)
        const result = `Location received: ${coordinates}. Accuracy can vary; this is not turn-by-turn or safety navigation.`
        setMessage(result)
        report?.(result)
      },
      (error) => {
        const message = `Could not get location: ${error.message}. Check browser permission or try again.`
        setMessage(message)
        report?.(message)
      },
      { enableHighAccuracy: false, timeout: 10000 },
    )
  }, [])
  useEffect(() => {
    const handleVoiceLocation = (event) => {
      event.preventDefault()
      locate(event.detail?.report)
    }
    window.addEventListener('see4me:get-location', handleVoiceLocation)
    return () => window.removeEventListener('see4me:get-location', handleVoiceLocation)
  }, [locate])
  const openMap = (event) => {
    event.preventDefault()
    if (!destination.trim()) { setMessage('Enter a destination before opening a map.'); return }
    const routeUrl = directionsUrl(destination.trim())
    setMapUrl(routeUrl)
    window.open(routeUrl, '_blank', 'noopener,noreferrer')
    setMessage('Opened your destination in Google Maps. Follow the mapping service’s instructions and use your usual mobility aids.')
  }
  return <main id="main-content"><PageFrame eyebrow="Assistive tool" title="Navigation Assistance" intro="Check your browser location or open a destination in a mapping provider. SEE4ME does not provide turn-by-turn guidance or detect hazards.">
    <CapabilityNote>Do not rely on this page to avoid obstacles or assess route safety. It does not replace a mobility aid, trained assistance, or a dedicated navigation service.</CapabilityNote>
    <div className="content-card navigation-card"><div className="card-heading-icon"><LocateFixed size={21} /><h2>Current location</h2></div><p>Location is only requested after you choose Get my location or ask the Guide to find it. Your browser may ask for permission.</p><button type="button" className="button button-secondary" onClick={locate}><LocateFixed size={18} /> Get my location</button>{location && <p className="location-result">Coordinates: <strong>{location}</strong></p>}</div>
    <form className="content-card destination-form" onSubmit={openMap}><label className="field-label" htmlFor="destination">Destination</label><p>Enter a place or ask the guide to prepare a Google Maps route. SEE4ME does not provide turn-by-turn instructions.</p><div className="destination-row"><input id="destination" value={destination} onChange={(event) => { setDestination(event.target.value); setMapUrl('') }} placeholder="For example, Central Library" /><button className="button button-primary" type="submit"><Navigation size={17} /> Open in Maps</button></div>{mapUrl && <a ref={mapLinkRef} className="button button-secondary" href={mapUrl} target="_blank" rel="noreferrer">Open Google Maps route for {destination}</a>}</form>
    {message && <p className="inline-status" role="status">{message}</p>}
  </PageFrame></main>
}

function EmergencyPage() {
  const [contact, setContact] = useState('')
  const [message, setMessage] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const submit = (event) => {
    event.preventDefault()
    if (!contact.trim()) { setMessage('Enter a trusted contact before continuing.'); return }
    setConfirmed(true)
  }
  return <main id="main-content"><PageFrame eyebrow="Assistive tool" title="Emergency SOS" intro="Review a demonstration of the confirmation flow. No alert, message, or phone call will be sent by this website.">
    <div className="notice notice-danger"><Siren size={20} /><p><strong>Demo only—not an emergency service.</strong> SEE4ME is not connected to emergency services, SMS, or email. If you need urgent help, use your local emergency number or a trusted contact directly.</p></div>
    <form className="content-card sos-card" onSubmit={submit}><label className="field-label" htmlFor="trusted-contact">Trusted contact phone number</label><p>This number stays in this page’s temporary memory and is not saved.</p><input id="trusted-contact" type="tel" autoComplete="tel" value={contact} onChange={(event) => { setContact(event.target.value); setConfirmed(false) }} placeholder="Enter a phone number" aria-describedby="sos-note" /><p id="sos-note" className="small-note">Never enter a number you do not have permission to use.</p><button className="button button-danger" type="submit"><Siren size={18} /> Review demo alert</button>
    {confirmed && <div className="confirm-box" role="status"><h2>Confirmation required</h2><p>This is only a demonstration. No message will be sent to <strong>{contact}</strong>, and no emergency service has been contacted.</p><div className="reader-buttons"><button type="button" className="button button-danger" onClick={() => { setMessage('Demonstration complete. No alert was sent.'); setConfirmed(false) }}>Continue demo only</button><button type="button" className="button button-secondary" onClick={() => setConfirmed(false)}>Cancel</button></div></div>}
    {message && <p className="inline-status" role="status">{message}</p>}</form>
  </PageFrame></main>
}

function AuthPage({ type }) {
  const [message, setMessage] = useState('')
  const config = {
    login: { title: 'Welcome back', eyebrow: 'Sign in', submit: 'Sign in', fields: [['Email address', 'email'], ['Password', 'password']] },
    register: { title: 'Create your account', eyebrow: 'Join SEE4ME', submit: 'Create account', fields: [['Your name', 'text'], ['Email address', 'email'], ['Password', 'password']] },
    forgot: { title: 'Reset your password', eyebrow: 'Account help', submit: 'Send reset instructions', fields: [['Email address', 'email']] },
  }[type]
  return <main id="main-content"><PageFrame eyebrow={config.eyebrow} title={config.title} intro="Account services are not connected in this preview. No credentials are sent or stored.">
    <div className="notice notice-info"><LockKeyhole size={19} /><p><strong>Preview only.</strong> A secure authentication backend is needed before accounts can be created or accessed. Do not enter a real password.</p></div>
    <form className="auth-card" onSubmit={(event) => { event.preventDefault(); setMessage('This form is a non-submitting preview. Authentication is not configured.') }}>
      {config.fields.map(([label, inputType]) => {
        const id = `auth-${label.toLowerCase().replace(/\s+/g, '-')}`
        return <div className="form-field" key={label}><label className="field-label" htmlFor={id}>{label}</label><input id={id} type={inputType} required autoComplete={inputType === 'password' ? (type === 'register' ? 'new-password' : 'current-password') : inputType === 'email' ? 'email' : 'name'} placeholder={inputType === 'password' ? 'Do not enter a real password' : label} /></div>
      })}
      <button className="button button-primary button-full" type="submit">{config.submit} <ArrowRight size={17} /></button>
      {message && <p className="inline-status" role="status">{message}</p>}
      <div className="auth-links">{type !== 'login' && <Link to="/login">Back to sign in</Link>}{type === 'login' && <><Link to="/forgot-password">Forgot password?</Link><Link to="/register">Create an account</Link></>}</div>
    </form>
  </PageFrame></main>
}

function Profile() {
  const [message, setMessage] = useState('')
  return <main id="main-content"><PageFrame eyebrow="Your account" title="Profile" intro="Profile editing will be available when secure account storage is configured. This form does not save information.">
    <div className="notice notice-info"><LockKeyhole size={19} /><p>Do not enter sensitive personal information. Changes are not saved.</p></div>
    <form className="auth-card" onSubmit={(event) => { event.preventDefault(); setMessage('Profile service is not connected. No information was saved.') }}><div className="form-field"><label htmlFor="profile-name" className="field-label">Name</label><input id="profile-name" type="text" autoComplete="name" /></div><div className="form-field"><label htmlFor="profile-email" className="field-label">Email</label><input id="profile-email" type="email" autoComplete="email" /></div><button className="button button-primary" type="submit">Save changes <Check size={17} /></button>{message && <p role="status" className="inline-status">{message}</p>}</form>
  </PageFrame></main>
}

function Settings({ rate, setRate, voices, voiceURI, setVoiceURI, speak }) {
  return <main id="main-content"><PageFrame eyebrow="Make it yours" title="Accessibility Settings" intro="Speech settings apply in this browser session. They are not saved to an account.">
    <section className="content-card settings-card" aria-labelledby="speech-settings-title"><h2 id="speech-settings-title">Speech output</h2><div className="form-field"><label htmlFor="speech-rate" className="field-label">Speech rate: {rate.toFixed(1)}×</label><input id="speech-rate" type="range" min="0.6" max="1.5" step="0.1" value={rate} onChange={(event) => setRate(Number(event.target.value))} /><div className="range-labels"><span>Slower</span><span>Faster</span></div></div><div className="form-field"><label htmlFor="speech-voice" className="field-label">Speech voice</label><select id="speech-voice" value={voiceURI} disabled={!voices.length} onChange={(event) => setVoiceURI(event.target.value)}><option value="">System default</option>{voices.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} ({voice.lang})</option>)}</select></div><button className="button button-secondary" type="button" onClick={() => speak('This is a sample of SEE4ME speech output.') }><Volume2 size={17} /> Test speech</button><p className="small-note">{voices.length ? 'Available voices depend on your operating system and browser.' : 'No selectable speech voices are available in this browser; the system default may still work.'} SEE4ME does not start speaking automatically.</p></section>
    <section className="content-card settings-card"><h2>Keyboard access</h2><p>Use Tab to move through links and controls, Shift + Tab to move back, and Enter or Space to activate the focused control. Use your screen reader’s own commands to navigate headings and landmarks.</p><button type="button" className="button button-quiet" onClick={() => document.querySelector('.skip-link')?.focus()}>Focus skip link <ArrowLeft size={17} /></button></section>
  </PageFrame></main>
}

function Help() {
  return <main id="main-content"><PageFrame eyebrow="We're here to help" title="Help & Support" intro="Use SEE4ME with a keyboard, screen reader, touch, or supported browser speech recognition. You can explore every page without an account.">
    <div className="help-grid">
      <section className="content-card"><h2>Keyboard essentials</h2><ul><li>Press Tab to move through interactive controls.</li><li>Press Enter or Space to activate a focused control.</li><li>Use the “Skip to main content” link at the start of each page.</li><li>Find the Guidance Centre below the navigation on every page.</li><li>Headings and landmarks are available to screen readers.</li></ul></section>
      <section className="content-card"><h2>Ask SEE4ME</h2><p>Choose <strong>Ask SEE4ME</strong> from any page to type a question or start microphone input. Ask about pages, controls, features, and follow-ups. When configured, its server-side AI uses the current page and recent conversation. If the provider is unavailable, the assistant reports that instead of guessing.</p></section>
      <section className="content-card"><h2>Speech output</h2><p>Enable “Speak answers aloud” in Ask SEE4ME to hear responses, or use repeat, pause, resume, and stop. Page instructions remain available through “Hear instructions”. Speech voices depend on your browser and operating system.</p></section>
      <section className="content-card"><h2>Permissions and safety</h2><p>Camera, microphone, and location access are requested only after you choose the related control. Image analysis and OCR services are not configured. Navigation is not safety-rated. SOS does not send alerts.</p></section>
    </div>
    <div className="help-contact"><LifeBuoy size={22} /><div><h2>Need more information?</h2><p>This prototype has no support mailbox or backend service connected yet.</p></div></div>
  </PageFrame></main>
}

function Legal({ kind }) {
  const privacy = kind === 'privacy'
  return <main id="main-content"><PageFrame eyebrow="SEE4ME information" title={privacy ? 'Privacy Policy' : 'Terms and Conditions'} intro={privacy ? 'How this early-stage browser demonstration handles your information.' : 'Important information about this demonstration and its limitations.'}>
    <article className="legal-content content-card">
      {privacy ? <>
        <h2>Information you provide</h2><p>Account forms are previews and do not submit data. If conversational AI is configured, a question you submit, up to 8 recent conversation messages, the current page path, its control labels and states, and the focused control label are sent to the SEE4ME server and then to the configured AI provider to generate a reply. Avoid submitting sensitive or identifying information. SEE4ME does not intentionally store chat requests; the provider may process them according to its own terms and data controls.</p>
        <h2>Browser permissions</h2><p>Camera, microphone, and location access are requested only after you activate the relevant browser feature. Your browser and operating system control these permissions. You can revoke them through browser settings.</p>
        <h2>Local processing and third parties</h2><p>Text files selected in Text Reader are read in your browser. Selected images are previewed locally and are not sent to conversational AI. Speech recognition, speech synthesis, Google Maps, and the configured AI provider are provided by your browser or those third parties and may be subject to their own privacy policies.</p>
        <h2>Contact and updates</h2><p>This prototype does not have a privacy support contact or production data retention system configured.</p>
      </> : <>
        <h2>Demonstration only</h2><p>SEE4ME is an early-stage prototype. It is provided for exploration and evaluation, without warranties of availability, accuracy, or fitness for a particular purpose.</p>
        <h2>Not safety-critical</h2><p>Do not rely on this site to identify hazards, navigate safely, contact emergency services, or make medical or other critical decisions. Use established accessibility aids, trained assistance, and emergency services as appropriate.</p>
        <h2>External services</h2><p>Browser speech features, location services, external mapping websites, and the AI provider when configured may have separate terms. You are responsible for reviewing those terms and deciding whether to grant browser permissions or submit questions.</p>
        <h2>Service availability</h2><p>Features that require a server, AI provider, or account system may be unavailable in this demonstration. We label limitations where they apply.</p>
      </>}
    </article>
  </PageFrame></main>
}

function Admin() {
  return <main id="main-content"><PageFrame eyebrow="Administration" title="Admin Dashboard" intro="Administrative tools are intentionally unavailable in this public demonstration.">
    <div className="notice notice-warning"><LockKeyhole size={19} /><p><strong>Secure backend required.</strong> User management, usage statistics, and administrator access must be implemented server-side with verified role-based authorization. No administrator access is available here.</p></div>
    <Link to="/dashboard" className="button button-secondary">Return to dashboard <ArrowRight size={17} /></Link>
  </PageFrame></main>
}

function AppContent() {
  const { speak, stop, rate, setRate, voices, voiceURI, setVoiceURI } = useSpeech()
  const [theme, setTheme] = useState('dark')
  const child = (
    <Routes>
      <Route path="/" element={<Home />} /><Route path="/about" element={<About />} /><Route path="/features" element={<Features />} />
      <Route path="/login" element={<AuthPage type="login" />} /><Route path="/register" element={<AuthPage type="register" />} /><Route path="/forgot-password" element={<AuthPage type="forgot" />} />
      <Route path="/dashboard" element={<Dashboard />} /><Route path="/vision" element={<VisionAssistant />} /><Route path="/reader" element={<TextReader speak={speak} stop={stop} />} />
      <Route path="/voice" element={<VoiceAssistant />} /><Route path="/navigation" element={<NavigationPage />} /><Route path="/sos" element={<EmergencyPage />} />
      <Route path="/profile" element={<Profile />} /><Route path="/settings" element={<Settings rate={rate} setRate={setRate} voices={voices} voiceURI={voiceURI} setVoiceURI={setVoiceURI} speak={speak} />} />
      <Route path="/help" element={<Help />} /><Route path="/privacy" element={<Legal kind="privacy" />} /><Route path="/terms" element={<Legal kind="terms" />} /><Route path="/admin" element={<Admin />} />
      <Route path="*" element={<PageFrame title="Page not found" intro="The page you requested could not be found."><Link className="button button-primary" to="/">Return home</Link></PageFrame>} />
    </Routes>
  )
  return <Layout speak={speak} stop={stop} theme={theme} setTheme={setTheme}>{child}</Layout>
}

export default function App() {
  return <BrowserRouter><AppContent /></BrowserRouter>
}
