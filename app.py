"""JP Neuro Hospital — WhatsApp AI Assistant server.

Endpoints:
  POST /api/message        — simulated WhatsApp webhook: {phone, message} -> {reply}
  GET  /api/notifications  — pending outbound messages for a phone (simulator polls)
  GET  /api/staff/summary  — today's bookings & cancellations
  POST /api/staff/confirm  — staff confirms a pending booking -> notifies patient
  GET  /api/doctor/summary — per-doctor day overview
  GET  /                   — WhatsApp simulator UI
  GET  /staff, /doctor     — dashboards
"""
import os
from collections import defaultdict
from datetime import date

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import db
from agent import Agent

BASE = os.path.dirname(os.path.abspath(__file__))
app = FastAPI(title="JP Neuro Hospital WhatsApp Assistant")
agent = Agent()

# outbound notifications queue: phone -> [messages]  (simulates WhatsApp send API)
outbox = defaultdict(list)


class InMsg(BaseModel):
    phone: str
    message: str


class ConfirmReq(BaseModel):
    appointment_id: str
    action: str = "confirmed"  # or "cancelled"


@app.post("/api/message")
def incoming_message(m: InMsg):
    """This is where the real Meta WhatsApp Cloud API webhook will plug in later."""
    patient = db.find_patient(m.phone)
    try:
        reply = agent.reply(m.phone, m.message)
    except Exception as e:
        print(f"[app] agent error for {m.phone}: {e}")
        reply = ("Sorry, something went wrong on our side 😔 Please try again in a "
                 "moment, or call us on *+91 93913 98245*.")
    return {"reply": reply, "mode": agent.mode,
            "patient": patient["name"] if patient else None,
            "existing": bool(patient)}


@app.post("/api/reset")
def reset(m: InMsg):
    agent.reset(m.phone)
    return {"ok": True}


@app.get("/api/notifications")
def notifications(phone: str):
    msgs = outbox.pop(phone, [])
    return {"messages": msgs}


@app.get("/api/staff/summary")
def staff_summary(day: str | None = None):
    d = day or date.today().isoformat()
    todays = db.get_appointments(date_str=d)
    all_apts = db.get_appointments()
    return {
        "date": d,
        "today": todays,
        "counts": {
            "total": len(todays),
            "confirmed": sum(a["status"] == "confirmed" for a in todays),
            "pending": sum(a["status"] == "pending" for a in todays),
            "cancelled": sum(a["status"] == "cancelled" for a in todays),
        },
        "all_pending": [a for a in all_apts if a["status"] == "pending"],
        "recent_cancellations": [a for a in all_apts if a["status"] == "cancelled"][-10:],
    }


@app.post("/api/staff/confirm")
def staff_confirm(req: ConfirmReq):
    apt = db.set_status(req.appointment_id, req.action)
    if not apt:
        return {"error": f"Appointment {req.appointment_id} not found"}
    if req.action == "confirmed":
        outbox[apt["phone"]].append(
            f"✅ Good news, {apt['patient_name'].split()[0]}! Your appointment *{apt['id']}* "
            f"with {apt['doctor']} on {apt['date']} at {apt['time']} is now *CONFIRMED* by our "
            f"staff. Please arrive 15 minutes early. See you soon! 💙")
    elif req.action == "cancelled":
        outbox[apt["phone"]].append(
            f"⚠️ Hi {apt['patient_name'].split()[0]}, unfortunately your appointment "
            f"*{apt['id']}* with {apt['doctor']} on {apt['date']} at {apt['time']} had to be "
            f"cancelled by the hospital. Please message us to rebook — sorry for the trouble 🙏")
    return {"ok": True, "appointment": apt}


@app.get("/api/doctor/summary")
def doctor_summary(day: str | None = None):
    d = day or date.today().isoformat()
    out = []
    for doc in db.get_doctors():
        apts = [a for a in db.get_appointments(date_str=d, doctor=doc["name"])
                if a["status"] != "cancelled"]
        out.append({"doctor": doc["name"], "specialty": doc["specialty"],
                    "count": len(apts), "appointments": apts})
    return {"date": d, "doctors": out}


@app.get("/")
def index():
    return FileResponse(os.path.join(BASE, "static", "index.html"))


@app.get("/staff")
def staff_page():
    return FileResponse(os.path.join(BASE, "static", "staff.html"))


@app.get("/doctor")
def doctor_page():
    return FileResponse(os.path.join(BASE, "static", "doctor.html"))


app.mount("/static", StaticFiles(directory=os.path.join(BASE, "static")), name="static")

if __name__ == "__main__":
    import uvicorn
    print(f"Agent mode: {agent.mode}"
          + ("" if agent.mode == "claude" else "  (set ANTHROPIC_API_KEY for full Claude AI mode)"))
    uvicorn.run(app, host="127.0.0.1", port=8000)
