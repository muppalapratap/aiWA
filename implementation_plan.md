# JP Neuro Hospital — WhatsApp AI Assistant: Implementation Plan

**Reference:** "Build a WhatsApp AI Agent in Just 30 Minutes (Claude Code Tutorial)" — same tier: lightweight Python backend + Claude API as the agent brain + WhatsApp Cloud API (simulated first).

## Goals
- Friendly inbound patient assistant for JP Neuro Hospital 🏥
- Answers queries: available slots, doctor availability, directions, general FAQs
- Books appointments end-to-end, capturing the health issue / reason for visit
- Recognizes **existing vs new patients** by phone number
- Asks **one question at a time**, uses emojis naturally
- Test locally with a **WhatsApp simulator UI** now; swap in Meta WhatsApp Cloud API later

## Architecture

```
[WhatsApp Simulator UI]  ──►  [FastAPI Backend]  ──►  [Claude API (tool-use agent)]
   (later: Meta Cloud API          app.py                 agent.py
    webhook, same endpoint)          │                       │ tools
                                     ▼                       ▼
                          patients.csv / appointments.csv   hospital_context.md
                              (database layer)             (knowledge base)
```

### 1. Messaging Interface
- **Now (testing):** Browser-based WhatsApp-look simulator (`static/index.html`). You pick a phone number and chat — messages hit the same `/api/message` endpoint a real webhook would.
- **Later (production):** Meta WhatsApp Cloud API webhook posts to the same endpoint; only a thin adapter is added. No agent changes needed.

### 2. Backend Server — Python FastAPI (`app.py`)
- `POST /api/message` — receives `{phone, message}`, looks up the patient in CSV, calls the agent, returns the reply
- Serves the simulator UI and dashboards
- Maintains per-phone-number conversation history (in memory)

### 3. AI Agent — Claude with tool use (`agent.py`)
- Model: `claude-sonnet-5` via the Anthropic API (`ANTHROPIC_API_KEY` env var)
- System prompt = persona rules (friendly, emojis, ONE question at a time) + `hospital_context.md` + patient profile (existing/new)
- **Tools the agent can call:**
  - `check_available_slots(doctor, date)` — free slots for a doctor/day
  - `check_doctor_availability(doctor_or_specialty)` — schedules & days off
  - `book_appointment(name, phone, doctor, date, time, health_issue)` — writes to CSV
  - `cancel_appointment(phone, appointment_id)`
  - `get_my_appointments(phone)` — existing patient's upcoming bookings
- **Demo mode:** if no API key is set, a rule-based fallback handles the same flows so the simulator is testable immediately.

### 4. Knowledge Base — `data/hospital_context.md`
Address, directions, departments, doctor roster & timings, visiting hours, insurance, FAQs. Plain text — easy to edit anytime.

### 5. Database Layer — CSV files (`data/`)
- `patients.csv` — name, phone, age, known conditions, registered date
- `appointments.csv` — id, patient name, phone, doctor, date, time, health issue, status (confirmed/pending/cancelled)
- `doctors.csv` — name, specialty, days, slot times

### 6. Staff & Doctor Views (Phase 2 — basic version included now)
- **Staff dashboard** (`/staff`): today's bookings, cancellations, confirm pending bookings → confirmation message queued to the patient's chat
- **Doctor overview** (`/doctor`): per-doctor summary count for the day, click to expand appointment details

## Phases
1. **Phase 1 (now):** Simulator + agent + booking flow + CSV data + basic staff/doctor dashboards ✅ this build
2. **Phase 2:** Real WhatsApp — Meta Cloud API webhook + send API, phone number verification
3. **Phase 3:** Notifications (booking confirmed/cancelled pushes), reminders, richer role-based access

## Run
```
pip install -r requirements.txt
set ANTHROPIC_API_KEY=sk-ant-...   (optional — demo mode works without it)
python app.py
```
Open http://localhost:8000 for the simulator, /staff and /doctor for dashboards.
