# Azzurro Hotel Operations Agent

Autonomous **Node.js** (zero-dependency) operations agent that manages a 20-room pretend hotel through the Azzurro Hotels API for a full simulated day (`06:00`–`22:00`).

## Quick Start

1. Copy `.env.example` to `.env` and set your private API key:
   ```bash
   cp .env.example .env
   ```
2. Start a practice or final day on the interview page, then immediately run:
   ```bash
   node src/index.js
   ```
3. Run tests:
   ```bash
   node --test
   ```

## Architecture

- **`src/api.js`** — Serialized API client with rate limiting (`<= ~3 req/s`, safely under the 5 req/s cap), timeouts, and exponential backoff retries on `429`/`5xx`/network errors.
- **`src/hotel.js`** — Core state machine and scheduler:
  - Seeds bookings from `GET /bookings` (hourly snapshot) and keeps live state accurate via `GET /events`.
  - Validates every room assignment (`clean`, free, right size or upgrade, `step_free` on floor 1, avoids moving occupied guests).
  - Preserves floor-1 and family rooms for imminent arrivals.
  - Manages 2 cleaners (never enters occupied rooms, prioritizes waiting guests & 4-hour SLA) and 1 repair person (2-hour SLA).
  - Prints a loud alert banner and logs every `notice` immediately.
  - Hot-reloads `runtime-rules.json` so rooms/floors can be blocked during a live run without restarting.
- **`src/comments.js`** — Parses guest booking comments into structured room constraints (step-free, floor preferences, quiet, room size upgrades, near/avoid specific rooms).
- **`src/messages.js`** — Classifies incoming guest messages into the 8 allowed topics, detects repair needs, strictly enforces `escalate = true` only for `refund` or `safety`, and generates safe replies that never promise refunds.
- **`src/override.js`** — Manual CLI helper for responding quickly to the mid-day surprise notice while the final run is active.
- **`src/logger.js`** — Saves structured JSONL logs (`logs/run-*.jsonl`, `logs/latest.jsonl`) and state snapshots (`logs/state.json`).

## Live Override Examples

```bash
node src/override.js block-floor 3
node src/override.js block-room 204
node src/override.js assign B123 102
node src/override.js repair 305
node src/override.js reply M42 refund true "I have escalated this to our manager to review."
```

## Security

Never commit `.env` or your API key to GitHub. `.env` and `logs/` are excluded in `.gitignore`.
