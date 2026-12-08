export const DEFAULT_TURN_SILENCE_MS = 2000

export function createVoiceRecognitionController({
  Recognition,
  onListeningChange = () => {},
  onTranscript = () => {},
  onSubmit = () => {},
  onError = () => {},
  silenceMs = DEFAULT_TURN_SILENCE_MS,
  schedule = setTimeout,
  cancelScheduled = clearTimeout,
}) {
  let activeSession = null
  let nextSessionId = 0
  let disposed = false

  const clearTimer = (session) => {
    if (session.timer !== null) {
      cancelScheduled(session.timer)
      session.timer = null
    }
  }

  const detachHandlers = (session) => {
    session.recognition.onstart = null
    session.recognition.onresult = null
    session.recognition.onerror = null
    session.recognition.onend = null
  }

  const completedText = (session) => [...session.finalParts.entries()]
    .sort(([first], [second]) => first - second)
    .map(([, text]) => text)
    .join(' ')
    .trim()

  const finish = (session, stopRecognition = false) => {
    if (disposed || activeSession !== session || session.finished || session.cancelled) return false
    session.finished = true
    clearTimer(session)
    activeSession = null
    detachHandlers(session)
    onListeningChange(false, 'idle')
    const transcript = completedText(session)
    if (transcript) onSubmit(transcript, session.id)
    else onError('No completed speech was recognized. Try again or use the keyboard.')

    if (stopRecognition) {
      try {
        session.recognition.stop()
      } catch (error) {
        if (error?.name !== 'InvalidStateError') onError(`Could not stop speech recognition: ${error.message}`)
      }
    }
    return true
  }

  const fail = (session, message) => {
    if (activeSession !== session || session.finished || session.cancelled) return
    session.finished = true
    clearTimer(session)
    activeSession = null
    detachHandlers(session)
    onListeningChange(false, 'idle')
    onError(message)
  }

  const armSilenceTimer = (session) => {
    clearTimer(session)
    session.timer = schedule(() => finish(session, true), silenceMs)
  }

  const handleResult = (session, event) => {
    if (disposed || activeSession !== session || session.finished || session.cancelled) return
    const results = event.results || []
    let finalChanged = false
    const interimParts = []

    for (let index = 0; index < results.length; index += 1) {
      const result = results[index]
      const text = result?.[0]?.transcript?.trim()
      if (!text) continue
      if (result.isFinal) {
        if (session.finalParts.get(index) !== text) {
          session.finalParts.set(index, text)
          finalChanged = true
        }
      } else {
        interimParts.push(text)
      }
    }

    const interimText = interimParts.join(' ').trim()
    const finalText = completedText(session)
    onTranscript({ finalText, interimText })

    if (interimText) clearTimer(session)
    else if (finalChanged) armSilenceTimer(session)
  }

  return {
    start() {
      if (disposed || activeSession) return false
      if (typeof Recognition !== 'function') {
        onError('Speech recognition is not available in this browser. Use the keyboard option to type your question.')
        return false
      }

      let recognition
      try {
        recognition = new Recognition()
      } catch (error) {
        onError(`Could not create speech recognition: ${error.message}. Use the keyboard option instead.`)
        return false
      }

      const session = {
        id: ++nextSessionId,
        recognition,
        finalParts: new Map(),
        timer: null,
        finished: false,
        cancelled: false,
      }
      activeSession = session
      recognition.lang = globalThis.navigator?.language || 'en-US'
      recognition.interimResults = true
      recognition.continuous = true
      recognition.onstart = () => {
        if (activeSession === session && !session.cancelled && !session.finished) {
          onListeningChange(true, 'listening')
        }
      }
      recognition.onresult = (event) => handleResult(session, event)
      recognition.onerror = (event) => {
        if (activeSession !== session || session.cancelled || session.finished) return
        fail(session, `Speech recognition error: ${event.error || 'unknown error'}. Check microphone permission or use the keyboard option.`)
      }
      recognition.onend = () => finish(session)
      onListeningChange(true, 'starting')

      try {
        recognition.start()
        return true
      } catch (error) {
        fail(session, `Could not start speech recognition: ${error.message}. Use the keyboard option instead.`)
        return false
      }
    },

    stop() {
      const session = activeSession
      if (!session || session.finished || session.cancelled) return false
      clearTimer(session)
      onListeningChange(true, 'stopping')
      try {
        session.recognition.stop()
        return true
      } catch (error) {
        if (error?.name === 'InvalidStateError') {
          finish(session)
          return true
        }
        fail(session, `Could not stop speech recognition: ${error.message}`)
        return false
      }
    },

    cancel() {
      const session = activeSession
      if (!session || session.finished || session.cancelled) return false
      session.cancelled = true
      clearTimer(session)
      activeSession = null
      detachHandlers(session)
      onListeningChange(false, 'idle')
      try {
        session.recognition.abort()
      } catch (error) {
        if (error?.name !== 'InvalidStateError') onError(`Could not cancel speech recognition: ${error.message}`)
      }
      return true
    },

    dispose() {
      disposed = true
      const session = activeSession
      if (!session) return
      session.cancelled = true
      clearTimer(session)
      activeSession = null
      detachHandlers(session)
      try {
        session.recognition.abort()
      } catch (error) {
        if (error?.name !== 'InvalidStateError') onError(`Could not cancel speech recognition during cleanup: ${error.message}`)
      }
    },

    isActive() {
      return Boolean(activeSession && !activeSession.finished && !activeSession.cancelled)
    },
  }
}
