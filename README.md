# JP Neuro Hospital — WhatsApp AI Assistant 🧠

A friendly WhatsApp bot ("Neura") that answers patient queries, checks doctor
availability, gives directions, and books appointments — tested locally with a
WhatsApp simulator before connecting the real Meta WhatsApp Cloud API.

## Quick start

```
pip install -r requirements.txt
python app.py
```

Then open:
- **http://localhost:8000** — WhatsApp simulator (pick a patient number and chat)
- **http://localhost:8000/staff** — Staff dashboard (confirm/cancel bookings → patient gets a WhatsApp message)
- **http://localhost:8000/doctor** — Doctor overview (per-doctor day summary, click to expand)

## Claude AI mode vs demo mode

Without an API key the bot runs a scripted **demo mode** (full booking flow works).
For the real conversational AI (as in the reference video), set your key first:

```
set ANTHROPIC_API_KEY=sk-ant-your-key-here
python app.py
```

Get a key at https://console.anthropic.com. Model defaults to `claude-sonnet-5`
(override with `CLAUDE_MODEL`).

## Project layout

| File | Purpose |
|---|---|
| `app.py` | FastAPI server — webhook endpoint, dashboards, notification queue |
| `agent.py` | Claude tool-use agent + demo-mode fallback, persona rules |
| `db.py` | CSV database layer (patients, doctors, appointments, slots) |
| `data/hospital_context.md` | Knowledge base — edit this to change hospital info |
| `data/doctors.csv` | Doctor roster, consulting days, slot times |
| `data/patients.csv` | Patient records (existing vs new detection by phone) |
| `data/appointments.csv` | All bookings with status |
| `static/` | Simulator + staff + doctor UIs |

## Going live on real WhatsApp (Phase 2)

1. Create a Meta developer app with the WhatsApp product; get a phone number ID + token.
2. Expose `POST /api/message` publicly (e.g. ngrok / cloud host) and register it as
   the webhook — map Meta's payload (`entry[0].changes[0].value.messages[0]`) to
   `{phone, message}`.
3. Replace the notification queue in `app.py` with calls to the WhatsApp send API
   (`POST /v20.0/{phone_number_id}/messages`).

The agent, database, and dashboards need no changes.

## Deployment

Vercel production deployments use Supabase for persistent users, approvals, and appointments. See `.env.example` for the required server environment variables.
