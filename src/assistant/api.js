const assistantEndpoint = '/api/chat'

export async function requestAssistant(payload, fetchImpl = fetch) {
  let response
  try {
    response = await fetchImpl(assistantEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error('The assistant request was interrupted. You can try again.', { cause: error })
    }
    throw new Error('Could not connect to the SEE4ME assistant API. Start it with npm run api and try again.', { cause: error })
  }

  let responseText
  try {
    responseText = await response.text()
  } catch {
    throw new Error('The assistant API response could not be read. Check the API server and try again.')
  }

  let result
  try {
    result = JSON.parse(responseText)
  } catch {
    if (response.status >= 500) {
      throw new Error('The assistant API server is unavailable or returned an invalid response. Start it with npm run api and try again.')
    }
    throw new Error('The assistant API returned an unreadable response instead of JSON. Check the API route and Vite proxy configuration.')
  }

  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new Error('The assistant API returned an unexpected response. Check the API server and try again.')
  }

  if (!response.ok) {
    throw new Error(typeof result.error === 'string'
      ? result.error
      : `The assistant API request failed (HTTP ${response.status}).`)
  }
  if (typeof result.response !== 'string' || !result.response.trim()) {
    throw new Error('The assistant returned an empty answer. Please try asking another way.')
  }

  return result
}
