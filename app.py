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
from jose import jwt, JWTError

import db
from mailer import send_email
from agent import Agent, StaffAgent

BASE = os.path.dirname(os.path.abspath(__file__))
app = FastAPI(title="JP Neuro Hospital WhatsApp Assistant")
agent = Agent()
staff_agent = StaffAgent()

if os.getenv("JP_ADMIN_PASSWORD"):
    db.bootstrap_admin(
        os.getenv("JP_ADMIN_USER", "admin"),
        os.getenv("JP_ADMIN_EMAIL", "muppala.pratap@gmail.com"),
        os.environ["JP_ADMIN_PASSWORD"],
    )

if os.getenv("STAFF_SUPER_USER") and os.getenv("STAFF_SUPER_USER_PASSWORD"):
    db.bootstrap_user(
        os.environ["STAFF_SUPER_USER"],
        os.getenv("STAFF_SUPER_USER_EMAIL", f"{os.environ['STAFF_SUPER_USER']}@local.invalid"),
        os.environ["STAFF_SUPER_USER_PASSWORD"],
        "staff",
    )

if os.getenv("DR_USER_NAME") and os.getenv("DR_USER_PASSWORD"):
    db.bootstrap_user(
        os.environ["DR_USER_NAME"],
        os.getenv("DR_USER_EMAIL", f"{os.environ['DR_USER_NAME']}@local.invalid"),
        os.environ["DR_USER_PASSWORD"],
        "doctor",
    )

# outbound notifications queue: phone -> [messages]  (simulates WhatsApp send API)
outbox = defaultdict(list)
AUTH_SECRET = os.environ.get("AUTH_SECRET", "development-only-change-me")
AUTH_ALGORITHM = "HS256"
ADMIN_NOTIFICATION_EMAIL = os.getenv("ADMIN_NOTIFICATION_EMAIL", "muppala.pratap@gmail.com")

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

class ApprovalReq(BaseModel):
    decision: str

# --- Authentication Dependency ---
def check_auth(request: Request):
    token = request.cookies.get("auth_token")
    if not token:
        raise HTTPException(status_code=401, detail="Unauthorized")
    try:
        user = jwt.decode(token, AUTH_SECRET, algorithms=[AUTH_ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=401, detail="Unauthorized")
    if not user.get("username") or user.get("role") not in ("staff", "doctor", "admin"):
        raise HTTPException(status_code=401, detail="Unauthorized")
    return user

def check_admin(request: Request):
    user = check_auth(request)
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    return user

def check_auth_redirect(request: Request, required_roles=None):
    try:
        user = check_auth(request)
    except HTTPException:
        return False
    if required_roles and user["role"] not in required_roles:
        return False
    return True

@app.post("/api/signup")
def signup(username: str = Form(...), email: str = Form(...), password: str = Form(...), role: str = Form(...)):
    if role not in ["staff", "doctor"]:
        raise HTTPException(status_code=400, detail="Invalid role")
    username = username.strip().lower()
    if not username.replace("_", "").isalnum() or len(username) < 3:
        raise HTTPException(status_code=400, detail="Use a 3+ character username with letters, numbers, or underscores.")
    res = db.create_user(username, email, password, role)
    if res.get("error"):
        raise HTTPException(status_code=400, detail=res["error"])
    target = "a doctor" if role == "staff" else "an administrator"
    send_email(email, "JP Neuro account request received", f"Hi {username},\n\nYour {role} account request was sent to {target} for approval. We will email you when it is approved.\n\nJP Neuro Medical Centre")
    if role == "doctor":
        send_email(ADMIN_NOTIFICATION_EMAIL, "Doctor approval required", f"A doctor account request from {username} ({email}) is waiting for your approval in the JP Neuro admin dashboard.")
    else:
        for approver in db.get_all_users():
            if approver.get("role") == "doctor" and approver.get("status") == "approved" and approver.get("email"):
                send_email(approver["email"], "Staff approval required", f"A staff account request from {username} ({email}) is waiting for approval in the JP Neuro doctor dashboard.")
    return {"ok": True, "message": f"Request sent to {target} for approval."}

@app.post("/api/login")
def login(username: str = Form(...), password: str = Form(...)):
    user = db.verify_login(username, password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if user.get("error"):
        raise HTTPException(status_code=403, detail=user["error"])
    
    response = JSONResponse({"ok": True, "role": user["role"]})
    token = jwt.encode({"username": user["username"], "role": user["role"]}, AUTH_SECRET, algorithm=AUTH_ALGORITHM)
    response.set_cookie(key="auth_token", value=token, httponly=True, samesite="lax", secure=bool(os.getenv("VERCEL")), max_age=60 * 60 * 8)
    return response

@app.post("/api/logout")
def logout():
    response = JSONResponse({"ok": True})
    response.delete_cookie("auth_token")
    return response

@app.get("/api/approval-requests")
def approval_requests(user=Depends(check_auth)):
    if user["role"] not in ("doctor", "admin"):
        raise HTTPException(status_code=403, detail="Approver access required")
    return {"requests": db.get_approval_requests("admin" if user["role"] == "admin" else "doctor")}

@app.post("/api/approval-requests/{request_id}")
def resolve_approval_request(request_id: str, action: ApprovalReq, user=Depends(check_auth)):
    target_role = "admin" if user["role"] == "admin" else "doctor" if user["role"] == "doctor" else None
    if not target_role:
        raise HTTPException(status_code=403, detail="Approver access required")
    request = next((r for r in db.get_approval_requests(target_role) if r["id"] == request_id), None)
    if not request:
        raise HTTPException(status_code=404, detail="Approval request not found")
    result = db.resolve_approval(request_id, action.decision, user["username"])
    if result.get("error"):
        raise HTTPException(status_code=400, detail=result["error"])
    applicant = result["user"]
    verdict = "approved" if action.decision == "approved" else "declined"
    send_email(applicant["email"], f"JP Neuro account {verdict}", f"Hi {applicant['username']},\n\nYour {applicant['role']} account request has been {verdict}." + (" You can now sign in." if verdict == "approved" else " Please contact an administrator if you need help."))
    return {"ok": True}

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
    user = next((u for u in db.get_all_users() if u["username"] == req.username), None)
    if user and user.get("email"):
        send_email(user["email"], "JP Neuro password reset", "An administrator reset your password. Contact the administrator securely if you need the new sign-in password.")
    send_email(ADMIN_NOTIFICATION_EMAIL, "JP Neuro password reset completed", f"Password reset completed for user: {req.username}.")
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
