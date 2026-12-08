# SEE4ME

SEE4ME is an accessible, responsive assistive-technology web application built with React, Vite, React Router, and Lucide React. Its conversational assistant uses a small Node.js API and a server-side OpenAI Chat Completions integration when configured.

## Run locally

1. Copy `.env.example` to `.env` and set `OPENAI_API_KEY` on the server. Optionally set `OPENAI_MODEL`; it defaults to `gpt-4o-mini`.
2. In one terminal, run `npm run api`.
3. In a second terminal, run `npm run dev`.

The Vite development server proxies `/api` requests to the local Node API. Without `OPENAI_API_KEY`, the assistant returns a clear “not connected” response; it does not simulate AI answers.

For production, run `npm run build`, then `npm start`. The Node server serves the built SPA and `/api` from the same origin. Configure `PORT`, `HOST`, and the AI credentials in the hosting environment. Deploy only over HTTPS.

Never commit `.env` or expose `OPENAI_API_KEY` in a `VITE_` variable. `.env.example` contains placeholders only.

Run API unit tests with `npm test`. The separate `npm run test:ai` suite contains 35 live model scenarios and makes provider requests when `OPENAI_API_KEY` is set; these may incur API charges. Without a key, they are skipped.

## Conversational assistant

- The assistant is available from every page and accepts typed questions or explicit, user-started browser speech recognition.
- It sends the current route, the live page’s control labels/roles/states, the last focused page control, and up to 8 recent messages to the server.
- `src/assistant/knowledge.js` is the structured source of page purposes, actions, links, and limitations used by the server prompt.
- The server restricts model-proposed navigation to known SEE4ME routes. Opening Emergency SOS always requires a second, explicit confirmation; no alert is sent.
- Spoken replies are opt-in. Repeat, pause, resume, and stop controls are provided.
- `server/assistant.live.test.js` defines 35 live language scenarios across pages, paraphrases, follow-ups, controls, navigation, and unsupported features. Run them with `OPENAI_API_KEY` configured using `npm run test:ai`; without a key, those scenarios are reported as skipped.
- Every route includes a Guidance Centre with page instructions, voice guidance, available controls, repeat/stop, and home/back navigation.
- Light and dark themes are available from the header. The initial theme follows the operating-system preference for the current session.

## Other current capabilities and limits

- Public home, About, Features, dashboard preview, Help, Privacy, Terms, profile, settings, and account-form pages.
- Local image preview and optional camera capture; there is no vision model connected and no image is sent to the conversational AI.
- Plain-text reading with browser speech controls; PDF and image OCR are not configured.
- Explicitly requested browser geolocation and a handoff to Google Maps. SEE4ME does not provide safe-route or obstacle guidance.
- A non-sending SOS demonstration.
- Sign-in, registration, password recovery, profile persistence, database storage, and admin roles are not configured.

Questions and page context are sent to the configured AI provider only after the user submits a question. Avoid sending sensitive information. Review the provider's privacy and data-retention terms before deployment. The in-memory API rate limit is a basic guard; production deployments should add durable abuse controls and monitoring.
