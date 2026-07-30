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

from fastapi import FastAPI, Request, Depends, Form, HTTPException
from fastapi.responses import FileResponse, RedirectResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import db
from agent import Agent, StaffAgent

BASE = os.path.dirname(os.path.abspath(__file__))
app = FastAPI(title="JP Neuro Hospital WhatsApp Assistant")
agent = Agent()
staff_agent = StaffAgent()

# outbound notifications queue: phone -> [messages]  (simulates WhatsApp send API)
outbox = defaultdict(list)

class InMsg(BaseModel):
    phone: str
    message: str

class ConfirmReq(BaseModel):
    appointment_id: str
    action: str = "confirmed"  # or "cancelled"

class StaffChatReq(BaseModel):
    message: str
    session_id: str = "default"

class ResetPwdReq(BaseModel):
    username: str
    new_password: str

# --- Authentication Dependency ---
def check_auth(request: Request):
    token = request.cookies.get("auth_token")
    if not token or token not in ["staff_session", "doctor_session", "admin_session"]:
        raise HTTPException(status_code=401, detail="Unauthorized")
    return token

def check_admin(request: Request):
    token = request.cookies.get("auth_token")
    if token != "admin_session":
        raise HTTPException(status_code=403, detail="Admin only")
    return token

def check_auth_redirect(request: Request, required_roles=None):
    token = request.cookies.get("auth_token")
    if not token:
        return False
    role = token.replace("_session", "")
    if required_roles and role not in required_roles:
        return False
    return True

@app.post("/api/signup")
def signup(username: str = Form(...), password: str = Form(...), role: str = Form(...)):
    if role not in ["staff", "doctor"]:
        raise HTTPException(status_code=400, detail="Invalid role")
    res = db.create_user(username, password, role)
    if res.get("error"):
        raise HTTPException(status_code=400, detail=res["error"])
    return {"ok": True}

@app.post("/api/login")
def login(username: str = Form(...), password: str = Form(...)):
    user = db.verify_login(username, password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    response = JSONResponse({"ok": True, "role": user["role"]})
    response.set_cookie(key="auth_token", value=f"{user['role']}_session", httponly=True)
    return response

@app.post("/api/logout")
def logout():
    response = JSONResponse({"ok": True})
    response.delete_cookie("auth_token")
    return response

@app.get("/login")
def login_page():
    return FileResponse(os.path.join(BASE, "static", "login.html"))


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

@app.post("/api/staff/chat", dependencies=[Depends(check_auth)])
def staff_chat(req: StaffChatReq):
    try:
        reply = staff_agent.reply(req.session_id, req.message)
    except Exception as e:
        print(f"[app] staff_agent error: {e}")
        reply = "Sorry, something went wrong processing your request."
    return {"reply": reply}

@app.get("/api/notifications")
def notifications(phone: str):
    msgs = outbox.pop(phone, [])
    return {"messages": msgs}

@app.get("/api/calendar/month", dependencies=[Depends(check_auth)])
def calendar_month(month: str):
    apts = db.get_appointments_by_month(month)
    days = defaultdict(lambda: {"total": 0, "confirmed": 0, "pending": 0, "cancelled": 0})
    for a in apts:
        d = a["date"]
        st = a["status"]
        days[d]["total"] += 1
        if st in days[d]:
            days[d][st] += 1
    return {"month": month, "days": dict(days)}

@app.get("/api/staff/summary", dependencies=[Depends(check_auth)])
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

@app.post("/api/staff/confirm", dependencies=[Depends(check_auth)])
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

@app.get("/api/doctor/summary", dependencies=[Depends(check_auth)])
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

@app.get("/admin")
def admin_page(request: Request):
    if not check_auth_redirect(request, ["admin"]):
        return RedirectResponse(url="/login")
    return FileResponse(os.path.join(BASE, "static", "admin.html"))

@app.get("/api/admin/users", dependencies=[Depends(check_admin)])
def admin_get_users():
    return {"users": db.get_all_users()}

@app.delete("/api/admin/users/{username}", dependencies=[Depends(check_admin)])
def admin_delete_user(username: str):
    res = db.delete_user(username)
    if res.get("error"):
        raise HTTPException(status_code=400, detail=res["error"])
    return {"ok": True}

@app.post("/api/admin/users/reset", dependencies=[Depends(check_admin)])
def admin_reset_password(req: ResetPwdReq):
    res = db.reset_password(req.username, req.new_password)
    if res.get("error"):
        raise HTTPException(status_code=400, detail=res["error"])
    return {"ok": True}

@app.get("/staff")
def staff_page(request: Request):
    if not check_auth_redirect(request, ["staff", "admin"]):
        return RedirectResponse(url="/login")
    return FileResponse(os.path.join(BASE, "static", "staff.html"))

@app.get("/doctor")
def doctor_page(request: Request):
    if not check_auth_redirect(request, ["doctor", "admin"]):
        return RedirectResponse(url="/login")
    return FileResponse(os.path.join(BASE, "static", "doctor.html"))

app.mount("/static", StaticFiles(directory=os.path.join(BASE, "static")), name="static")

if __name__ == "__main__":
    import uvicorn
    print(f"Agent mode: {agent.mode}"
          + ("" if agent.mode == "claude" else "  (set ANTHROPIC_API_KEY for full Claude AI mode)"))
    uvicorn.run(app, host="127.0.0.1", port=8000)
