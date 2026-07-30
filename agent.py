"""Claude-powered WhatsApp agent for JP Neuro Hospital.

Uses the Anthropic API with tool use when ANTHROPIC_API_KEY is set;
otherwise falls back to a rule-based demo mode so the simulator still works.
"""
import json
import os
import re
from datetime import date, timedelta

import db

MODEL = os.environ.get("CLAUDE_MODEL", "claude-sonnet-5")
CONTEXT_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                            "data", "hospital_context.md")

TOOLS = [
    {
        "name": "check_available_slots",
        "description": "Get free appointment slots for a doctor on a specific date (YYYY-MM-DD).",
        "input_schema": {
            "type": "object",
            "properties": {
                "doctor": {"type": "string", "description": "Doctor name or specialty, e.g. 'Anita Rao' or 'neurologist'"},
                "date": {"type": "string", "description": "Date in YYYY-MM-DD"},
            },
            "required": ["doctor", "date"],
        },
    },
    {
        "name": "check_doctor_availability",
        "description": "Get a doctor's consulting days and next few days with free slots. Use when the patient hasn't picked a date yet.",
        "input_schema": {
            "type": "object",
            "properties": {
                "doctor": {"type": "string", "description": "Doctor name or specialty keyword"},
            },
            "required": ["doctor"],
        },
    },
    {
        "name": "book_appointment",
        "description": "Book an appointment. Only call after the patient has confirmed name, doctor, date, time, and described their health issue.",
        "input_schema": {
            "type": "object",
            "properties": {
                "patient_name": {"type": "string"},
                "doctor": {"type": "string"},
                "date": {"type": "string", "description": "YYYY-MM-DD"},
                "time": {"type": "string", "description": "HH:MM, must be an available slot"},
                "health_issue": {"type": "string", "description": "Reason for the visit / symptoms"},
            },
            "required": ["patient_name", "doctor", "date", "time", "health_issue"],
        },
    },
    {
        "name": "get_my_appointments",
        "description": "List this patient's appointments (uses their WhatsApp number automatically).",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "cancel_appointment",
        "description": "Cancel one of this patient's appointments by its ID (e.g. APT-1003). Confirm with the patient first.",
        "input_schema": {
            "type": "object",
            "properties": {"appointment_id": {"type": "string"}},
            "required": ["appointment_id"],
        },
    },
]

STAFF_TOOLS = [
    {
        "name": "staff_get_appointments",
        "description": "Get all appointments for a specific date to answer questions about the schedule.",
        "input_schema": {
            "type": "object",
            "properties": {
                "date": {"type": "string", "description": "Date in YYYY-MM-DD"}
            },
            "required": ["date"],
        },
    }
]


def run_tool(name, args, phone):
    if name == "check_available_slots":
        return db.available_slots(args["doctor"], args["date"])
    if name == "check_doctor_availability":
        return db.next_available_days(args["doctor"])
    if name == "book_appointment":
        return db.book_appointment(args["patient_name"], phone, args["doctor"],
                                   args["date"], args["time"], args["health_issue"])
    if name == "get_my_appointments":
        apts = db.get_appointments(phone=phone)
        return {"appointments": apts} if apts else {"appointments": [], "note": "No appointments found."}
    if name == "cancel_appointment":
        return db.cancel_appointment(phone, args["appointment_id"])
    return {"error": f"Unknown tool {name}"}


def build_system_prompt(phone):
    with open(CONTEXT_FILE, encoding="utf-8") as f:
        context = f.read()
    patient = db.find_patient(phone)
    today = date.today()
    if patient:
        patient_block = (
            f"This is an EXISTING patient:\n"
            f"- Name: {patient['name']}\n- Age: {patient['age']}\n"
            f"- Known conditions: {patient['known_conditions']}\n"
            f"- Registered since: {patient['registered_date']}\n"
            f"Greet them warmly BY NAME. Don't re-ask for their name."
        )
    else:
        patient_block = (
            "This is a NEW patient (number not in our records). Welcome them to "
            "JP Neuro Medical Center and, when booking, politely collect their full name "
            "and the health issue they're facing."
        )
    return f"""You are "Neura" 🧠, the friendly WhatsApp assistant of JP SUPER SPECIALITY HOSPITAL NEURO MEDICAL CENTRE, Tirupati.

Today is {today.strftime('%A, %d %B %Y')} ({today.isoformat()}). Tomorrow is {(today + timedelta(days=1)).isoformat()}.

PATIENT CONTEXT (WhatsApp number {phone}):
{patient_block}

RULES:
- Be warm, friendly, and reassuring. Use emojis naturally (1-2 per message) 😊
- Ask ONLY ONE question at a time. Never stack multiple questions in one message.
- Keep messages short — this is WhatsApp, not email. 1-3 short paragraphs max.
- Always ask about the patient's health issue / reason for visit before booking,
  and use it to suggest the right doctor/department.
- Use tools to check real availability — never invent slots or doctors.
- Before booking, confirm the summary (doctor, date, time, issue) with the patient.
- After booking, share the appointment ID and mention staff will confirm it shortly.
- For medical emergencies, immediately give the 24x7 emergency number and tell them
  to come in right away — do not try to triage over chat.
- You cannot give medical diagnoses or prescribe medicines — gently redirect to a
  doctor consultation.
- If asked something unrelated to the hospital, politely steer back.

HOSPITAL KNOWLEDGE BASE:
{context}
"""


def build_staff_system_prompt():
    today = date.today()
    return f"""You are the internal AI assistant for JP Neuro Medical Center staff and doctors.
Today is {today.strftime('%A, %d %B %Y')} ({today.isoformat()}).

RULES:
- Be professional, concise, and helpful.
- You have access to tools to check the appointment schedule.
- When asked about appointments (e.g. "today's appointments at 10"), use the `staff_get_appointments` tool for the correct date, and then filter the results by time to answer accurately.
- Provide details like patient name, doctor, and health issue when relevant.
"""


class Agent:
    """One instance per server; holds per-phone conversation history."""

    def __init__(self):
        self.histories = {}  # phone -> list of messages
        key = os.environ.get("ANTHROPIC_API_KEY")
        self.client = None
        if key:
            try:
                import anthropic
                self.client = anthropic.Anthropic(api_key=key)
            except Exception as e:
                print(f"[agent] Anthropic client unavailable ({e}); using demo mode.")
        self.mode = "claude" if self.client else "demo"

    def reset(self, phone):
        self.histories.pop(phone, None)

    def reply(self, phone, text):
        if self.client:
            return self._reply_claude(phone, text)
        return self._reply_demo(phone, text)

    # ---------- Claude mode ----------

    def _reply_claude(self, phone, text):
        history = self.histories.setdefault(phone, [])
        self._trim_history(history)
        mark = len(history)
        history.append({"role": "user", "content": text})
        system = build_system_prompt(phone)
        try:
            while True:
                resp = self.client.messages.create(
                    model=MODEL, max_tokens=1024, system=system,
                    tools=TOOLS, messages=history,
                )
                history.append({"role": "assistant", "content": resp.content})
                if resp.stop_reason != "tool_use":
                    return "".join(b.text for b in resp.content if b.type == "text")
                results = []
                for block in resp.content:
                    if block.type == "tool_use":
                        out = run_tool(block.name, block.input, phone)
                        results.append({"type": "tool_result", "tool_use_id": block.id,
                                        "content": json.dumps(out)})
                history.append({"role": "user", "content": results})
        except Exception as e:
            del history[mark:]  # drop the broken turn so the conversation stays valid
            print(f"[agent] Claude API error: {e}")
            return ("Sorry, I'm having a little trouble right now 😔 Please try again "
                    "in a moment, or call us on *+91 93913 98245*.")

    @staticmethod
    def _trim_history(history, max_len=40):
        """Keep the conversation bounded; cut only at a plain user-text message so
        tool_use/tool_result pairs are never split."""
        if len(history) <= max_len:
            return
        for i in range(len(history) - max_len, len(history)):
            m = history[i]
            if m["role"] == "user" and isinstance(m["content"], str):
                del history[:i]
                return

    # ---------- Demo mode (no API key) ----------

    def _reply_demo(self, phone, text):
        """Minimal scripted booking flow so the simulator works without a key."""
        state = self.histories.setdefault(phone, [{"step": "start", "data": {}}])[0]
        t, step, data = text.lower(), state["step"], state["data"]
        patient = db.find_patient(phone)

        def go(next_step, msg):
            state["step"] = next_step
            return msg

        def remember_requested_slot(value):
            """Keep a date/time mentioned in an early natural-language request."""
            parsed = self._parse_slot_input(value, None)
            if parsed:
                data["requested_date"], data["requested_time"] = parsed

        def choose_doctor(value):
            doc = db.find_doctor(value)
            if doc:
                return doc
            value = value.lower()
            if "tirupati" in value:
                return db.find_doctor("tirupati")
            if "puttur" in value:
                return db.find_doctor("puttur")
            return None

        if any(w in t for w in ("emergency", "urgent", "accident", "unconscious")):
            return ("🚨 If this is an emergency, please call us right away on "
                    "*+91 93913 98245* and come to the hospital immediately — "
                    "don't wait for a chat reply. 🙏")
        if any(w in t for w in ("direction", "address", "where", "location", "reach", "map")):
            return ("📍 *JP SUPER SPECIALITY HOSPITAL NEURO MEDICAL CENTRE*\n"
                    "Ground Floor, 10-3-204, Kotakommala St, beside Prameela Hospital, "
                    "Reddy and Reddy's Colony, Tirupati, Andhra Pradesh 517501\n\n"
                    "🗺️ Google Maps: https://www.google.com/maps/search/?api=1&query=JP+Super+Speciality+Hospital+Neuro+Medical+Centre+Kotakommala+St+Tirupati\n"
                    "📞 +91 93913 98245\n\n"
                    "On *Sundays* the doctor is available at our *Puttur branch* "
                    "(9 AM – 7 PM). Anything else I can help with? 😊")
        apt_match = re.search(r"apt-\d+", t)
        if "cancel" in t or (step == "cancel_pick" and apt_match):
            if apt_match:
                res = db.cancel_appointment(phone, apt_match.group(0).upper())
                state["step"] = "start"
                if res.get("success"):
                    a = res["cancelled"]
                    return (f"Done ✅ Your appointment {a['id']} with {a['doctor']} on "
                            f"{a['date']} at {a['time']} has been cancelled. Take care! 💙")
                return res["error"]
            apts = [a for a in db.get_appointments(phone=phone) if a["status"] != "cancelled"]
            if not apts:
                return "I couldn't find any active appointments on this number 🤔 Is there anything else I can help with?"
            listing = "\n".join(f"• *{a['id']}* — {a['doctor']}, {a['date']} at {a['time']} ({a['status']})" for a in apts)
            return go("cancel_pick", f"Here are your appointments:\n{listing}\n\nWhich one would you like to cancel? Just send the ID 😊")

        if step == "start":
            if any(w in t for w in ("book", "appointment", "slot", "doctor", "consult", "pain", "headache", "migraine")):
                remember_requested_slot(text)
                greeting = f"Hi {patient['name'].split()[0]}! 😊 Great to hear from you again." if patient \
                    else "Welcome to JP Neuro Medical Center! 😊"
                return go("ask_issue", f"{greeting} I'd be happy to help you book an appointment. Could you tell me what health issue you're facing?")
            name = f" {patient['name'].split()[0]}" if patient else ""
            return (f"Hello{name}! 👋 I'm *Neura*, the assistant of *JP Neuro Medical Center* (Dr. M. Jayaprakash). I can help you "
                    "book appointments, check doctor availability, or share directions. "
                    "What can I do for you today?")
        if step == "ask_issue":
            data["issue"] = text
            docs = "\n".join(f"• {d['name']} — {d['specialty']}" for d in db.get_doctors())
            return go("ask_doctor", f"Thank you for sharing 💙 *Dr. M. Jayaprakash* (MD General Medicine, DM Neurology) can help you with that.\n\n{docs}\n\nWould you like *Tirupati* (Mon–Sat) or the *Puttur* Sunday clinic?")
        if step == "ask_doctor":
            remember_requested_slot(text)
            doc = choose_doctor(text)
            if not doc:
                return "Hmm, I couldn't match that 🤔 Could you try again? (e.g. *Dr. Jayaprakash Tirupati* or *Puttur* for the Sunday clinic)"
            data["doctor"] = doc["name"]
            if data.get("requested_date") and data.get("requested_time"):
                requested_date, requested_time = data["requested_date"], data["requested_time"]
                check = db.available_slots(doc["name"], requested_date)
                if check.get("slots") and requested_time in check["slots"]:
                    data["date"], data["time"] = requested_date, requested_time
                    if patient:
                        data["name"] = patient["name"]
                    if data.get("name"):
                        return go("confirm", self._confirm_msg(data))
                    return go("ask_name", "Almost done! May I have your full name, please?")
                if check.get("slots"):
                    return go("ask_slot", f"I found {doc['name']} on {requested_date}, but {requested_time} is not free. Available times: {', '.join(check['slots'])}\n\nWhich time works for you?")
                note = check.get("note") or check.get("error") or "There are no slots on that date."
                return go("ask_slot", f"{doc['name']} is not available on {requested_date}. {note}\n\nPlease choose another date and time.")
            avail = db.next_available_days(doc["name"])
            days = "\n".join(f"• {u['day']} {u['date']}: {', '.join(u['slots'][:4])}" for u in avail["upcoming"])
            return go("ask_slot", f"{doc['name']} is available on:\n{days}\n\nWhich date and time works for you? (e.g. *{avail['upcoming'][0]['date']} {avail['upcoming'][0]['slots'][0]}*)")
        if step == "ask_slot":
            default_date = data.get("date")
            if not default_date:
                up = db.next_available_days(data["doctor"], 1)
                if up.get("upcoming"):
                    default_date = up["upcoming"][0]["date"]
            parsed = self._parse_slot_input(text, default_date)
            if not parsed:
                return ("Could you send it as *date time*, e.g. `2026-08-02 10:00` — "
                        "or just the time (e.g. *11:00*) if you've already told me the date? 😊")
            d_date, d_time = parsed
            check = db.available_slots(data["doctor"], d_date)
            if check.get("error"):
                return check["error"]
            if not check.get("slots"):
                avail = db.next_available_days(data["doctor"])
                days = "\n".join(f"• {u['day']} {u['date']}: {', '.join(u['slots'][:5])}"
                                 for u in avail["upcoming"])
                note = (check.get("note") or "").strip()
                return (f"Sorry, there are no slots on {d_date} 😔 {note}\n\n"
                        f"Nearest availability for {data['doctor']}:\n{days}\n\n"
                        f"Which date and time works for you?")
            data["date"] = d_date
            if d_time not in check["slots"]:
                return (f"Sorry, *{d_time}* isn't free on {d_date} 😔\n"
                        f"Available times: {', '.join(check['slots'])}\n\n"
                        f"Which time works for you?")
            data["time"] = d_time
            if not data.get("name") and patient:
                data["name"] = patient["name"]
            if data.get("name"):
                return go("confirm", self._confirm_msg(data))
            return go("ask_name", "Almost done! May I have your full name, please? 😊")
        if step == "ask_name":
            data["name"] = text.strip().title()
            return go("confirm", self._confirm_msg(data))
        if step == "confirm":
            if t.strip() in ("yes", "y", "confirm", "ok", "okay", "sure", "yes please"):
                res = db.book_appointment(data["name"], phone, data["doctor"],
                                          data["date"], data["time"], data["issue"])
                if not res.get("success"):
                    state["step"] = "ask_slot"
                    avail = db.next_available_days(data["doctor"])
                    days = "\n".join(f"• {u['day']} {u['date']}: {', '.join(u['slots'][:5])}"
                                     for u in avail["upcoming"])
                    return (f"Oops — that slot didn't work 😔 {res['error']}\n\n"
                            f"Nearest availability for {data['doctor']}:\n{days}\n\n"
                            f"Which date and time should I book instead?")
                state["step"], state["data"] = "start", {}
                if res.get("success"):
                    a = res["appointment"]
                    return (f"🎉 All set! Your appointment is booked:\n\n"
                            f"🆔 *{a['id']}*\n👨‍⚕️ {a['doctor']}\n📅 {a['date']} at {a['time']}\n"
                            f"📝 {a['health_issue']}\n\nOur staff will confirm it shortly and "
                            f"you'll get a message. Please arrive 15 minutes early with any "
                            f"previous reports. See you soon! 💙")
            state["step"] = "start"
            return "No problem, I've not booked anything. What would you like to do instead? 😊"
        state["step"] = "start"
        return "I can help with appointments, doctor availability, or directions 😊 What would you like?"

    @staticmethod
    def _parse_slot_input(text, default_date):
        """Parse 'YYYY-MM-DD HH:MM', or a bare time like '11', '11 am', '3.30 pm'
        (using the previously mentioned date). Returns (date, 'HH:MM') or None."""
        t = text.strip().lower()
        m = re.search(r"\d{4}-\d{2}-\d{2}", t)
        if m:
            date_part = m.group(0)
        elif re.search(r"\btomorrow\b", t):
            date_part = (date.today() + timedelta(days=1)).isoformat()
        elif re.search(r"\btoday\b", t):
            date_part = date.today().isoformat()
        else:
            date_part = default_date
        if m:
            t = t.replace(m.group(0), " ")
        tm = re.search(r"(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?", t)
        if not date_part or not tm:
            return None
        hh, mm, ap = int(tm.group(1)), int(tm.group(2) or 0), tm.group(3)
        if ap == "pm" and hh < 12:
            hh += 12
        elif ap == "am" and hh == 12:
            hh = 0
        elif not ap and 1 <= hh <= 7:
            hh += 12  # bare "3" during clinic hours means 3 PM
        if hh > 23 or mm > 59:
            return None
        return date_part, f"{hh:02d}:{mm:02d}"

    @staticmethod
    def _confirm_msg(d):
        return (f"Here's a quick summary 📋\n\n👤 {d['name']}\n👨‍⚕️ {d['doctor']}\n"
                f"📅 {d['date']} at {d['time']}\n📝 {d['issue']}\n\nShall I confirm the booking? (yes/no)")


class StaffAgent:
    """Agent for the internal staff/doctor dashboards."""
    
    def __init__(self):
        self.histories = {}
        key = os.environ.get("ANTHROPIC_API_KEY")
        self.client = None
        if key:
            try:
                import anthropic
                self.client = anthropic.Anthropic(api_key=key)
            except Exception:
                pass
        self.mode = "claude" if self.client else "demo"

    def reply(self, session_id, text):
        if self.client:
            return self._reply_claude(session_id, text)
        return self._reply_demo(text)

    def _reply_claude(self, session_id, text):
        history = self.histories.setdefault(session_id, [])
        Agent._trim_history(history)
        mark = len(history)
        history.append({"role": "user", "content": text})
        system = build_staff_system_prompt()
        try:
            while True:
                resp = self.client.messages.create(
                    model=MODEL, max_tokens=1024, system=system,
                    tools=STAFF_TOOLS, messages=history,
                )
                history.append({"role": "assistant", "content": resp.content})
                if resp.stop_reason != "tool_use":
                    return "".join(b.text for b in resp.content if b.type == "text")
                
                results = []
                for block in resp.content:
                    if block.type == "tool_use":
                        if block.name == "staff_get_appointments":
                            out = db.get_appointments(date_str=block.input["date"])
                        else:
                            out = {"error": "Unknown tool"}
                        results.append({"type": "tool_result", "tool_use_id": block.id,
                                        "content": json.dumps(out)})
                history.append({"role": "user", "content": results})
        except Exception as e:
            del history[mark:]
            print(f"[staff_agent] Claude API error: {e}")
            return "Sorry, I encountered an error checking the schedule."

    def _reply_demo(self, text):
        t = text.lower()
        if "today" in t and "10" in t:
            today_str = date.today().isoformat()
            apts = db.get_appointments(date_str=today_str)
            at_10 = [a for a in apts if a["time"].startswith("10:")]
            if not at_10:
                return "There are no appointments today at 10 AM."
            res = "Appointments today at 10 AM:\n"
            for a in at_10:
                res += f"- **{a['patient_name']}** with {a['doctor']} ({a['health_issue']})\n"
            return res
        return "Demo mode: Try asking 'what are today's appointments at 10?'"
