# Technician Compliance System Prototype

Working Node.js + Express + TypeScript prototype for real-time technician compliance checks using Slack events, Google Sheets, PostgreSQL, and a persistent escalation timer.

## What it does

1. Receives Slack Events API messages at `POST /slack/events`
2. Detects departure-style technician messages
3. Reads unit and note data from Google Sheets or the bundled JSON fallback
4. Sends a Slack DM if notes are missing
5. Re-checks after a configurable time window and escalates to ops if still unresolved
6. Stores compliance activity in PostgreSQL for reporting
7. Recovers pending escalations from PostgreSQL after service restarts

## Environment variables

Copy `.env.example` to `.env` and fill in what you have.

Notes:

- `GOOGLE_SERVICE_ACCOUNT_KEY` accepts either raw JSON or a file path to the service-account JSON file.
- If `USE_MOCK_SHEETS=true` or Google credentials are missing, the app reads `test-data/sheetData.json`.
- If `SLACK_BOT_TOKEN` is empty, outgoing Slack messages are simulated and exposed in `GET /compliance/status`.

## Run locally

### Node + Postgres

```bash
npm install
npm run dev
```

### Docker

```bash
docker compose up
```

## Deploy live

### Recommended stack

- Render for the public API
- Neon for PostgreSQL
- Slack Events API pointed at your Render URL
- A real Google Sheet shared with the service account

### Render setup

1. Push this repo to GitHub.
2. Create a Neon database and copy its connection string into `DATABASE_URL`.
3. In Render, create a new Web Service from the GitHub repo.
4. Render can read [render.yaml](C:\Users\donmi\Music\compliance-system\render.yaml), or you can set these manually:
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
5. Add environment variables:
   - `DATABASE_URL`
   - `SLACK_BOT_TOKEN`
   - `SLACK_SIGNING_SECRET`
   - `SLACK_OPS_CHANNEL`
   - `GOOGLE_SERVICE_ACCOUNT_KEY`
   - `GOOGLE_SHEET_ID`
   - `GOOGLE_SHEET_RANGE`
   - `GOOGLE_PROPERTY_COLUMN`
   - `GOOGLE_TECHNICIAN_COLUMN`
   - `GOOGLE_UNIT_COLUMN`
   - `GOOGLE_NOTES_COLUMN`
   - `COMPLIANCE_ESCALATION_MINUTES`
   - `USE_MOCK_SHEETS=false`
6. Deploy and note the public URL, for example `https://your-app.onrender.com`.
7. In Slack Event Subscriptions, set the Request URL to:
   - `https://your-app.onrender.com/slack/events`

### Live-demo advice

- Set `COMPLIANCE_ESCALATION_MINUTES=1` during assessment demos.
- Use a single always-on web instance so cron timing stays predictable.
- Because escalation due times are stored in Postgres, pending checks survive app restarts.

## API endpoints

- `POST /slack/events`
- `GET /compliance/status`
- `POST /compliance/check`
- `GET /metrics`
- `GET /health`

## Quick test flow

Set `USE_MOCK_SHEETS=true` and `COMPLIANCE_ESCALATION_MINUTES=1`.

Manual trigger:

```bash
curl -X POST http://localhost:3000/compliance/check \
  -H "Content-Type: application/json" \
  -d "{\"technicianName\":\"U12345\",\"propertyId\":\"PROP-100\",\"slackUserId\":\"U12345\"}"
```

Slack payload trigger:

```bash
curl -X POST http://localhost:3000/slack/events \
  -H "Content-Type: application/json" \
  --data @test-data/slack-departure-event.json
```

Then inspect:

```bash
curl http://localhost:3000/compliance/status
curl http://localhost:3000/metrics
```

`GET /compliance/status` returns the latest compliance logs, DB-backed pending escalation timers, and recent Slack messages, including simulated ones when Slack credentials are absent.

To simulate resolution before escalation, fill in the empty `notes` values in `test-data/sheetData.json` for `PROP-100` and `U12345` before the timer expires.

## Slack setup

1. Create a Slack app and enable Events API.
2. Set the request URL to `/slack/events`.
3. Subscribe to the appropriate message event for the technician channel.
4. Add `SLACK_BOT_TOKEN` and `SLACK_SIGNING_SECRET` to `.env`.

## Google Sheets setup

Expected columns:

- `property_id`
- `technician_name`
- `unit`
- `notes`

If your sheet uses different headers, update the corresponding `GOOGLE_*_COLUMN` variables.

## Data model

### technicians

- `id`
- `name`
- `slack_id`
- `created_at`

### compliance_logs

- `id`
- `technician_id`
- `property_id`
- `missing_notes_count`
- `status`
- `created_at`
- `updated_at`
- `escalated_at`
- `escalation_due_at`

## Design notes

- Compliance logs and escalation due times persist in PostgreSQL.
- The scheduler polls Postgres every minute, so pending escalations survive process restarts.
- For multi-instance production use, move the scheduler into a dedicated worker or add leader election to avoid duplicate processing.
