"""Database layer for JP Neuro Hospital assistant (Supabase + CSV fallback)."""
import csv
import base64
import hashlib
import os
import re
import secrets
import threading
from datetime import datetime, date, timedelta

_LOCK = threading.RLock()

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
PATIENTS = os.path.join(DATA_DIR, "patients.csv")
APPOINTMENTS = os.path.join(DATA_DIR, "appointments.csv")
DOCTORS = os.path.join(DATA_DIR, "doctors.csv")
USERS = os.path.join(DATA_DIR, "users.csv")
APPROVALS = os.path.join(DATA_DIR, "approval_requests.csv")

DAY_ABBR = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

# Support both the Python-specific names and Vercel/Supabase integration names.
SUPABASE_URL = os.environ.get("SUPABASE_URL") or os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_KEY") or os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

supabase = None
if SUPABASE_URL and SUPABASE_KEY:
    from supabase import create_client, Client
    supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

def _read(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))

def _write(path, rows, fieldnames):
    with _LOCK, open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        w.writerows(rows)

# ---------- patients ----------
def find_patient(phone):
    phone_clean = phone.replace(" ", "")
    if supabase:
        res = supabase.table("patients").select("*").eq("phone", phone_clean).execute()
        return res.data[0] if res.data else None
    
    for p in _read(PATIENTS):
        if p["phone"].replace(" ", "") == phone_clean:
            return p
    return None

def add_patient(name, phone, age="", known_conditions=""):
    with _LOCK:
        return _add_patient(name, phone, age, known_conditions)

def _add_patient(name, phone, age="", known_conditions=""):
    phone_clean = phone.replace(" ", "")
    reg_date = date.today().isoformat()
    if supabase:
        supabase.table("patients").insert({
            "name": name, "phone": phone_clean, "age": age,
            "known_conditions": known_conditions, "registered_date": reg_date
        }).execute()
        return
        
    rows = _read(PATIENTS)
    rows.append({
        "name": name, "phone": phone_clean, "age": age,
        "known_conditions": known_conditions,
        "registered_date": reg_date,
    })
    _write(PATIENTS, rows, ["name", "phone", "age", "known_conditions", "registered_date"])

# ---------- doctors / slots ----------
def get_doctors():
    if supabase:
        res = supabase.table("doctors").select("*").execute()
        # A newly migrated project has an empty doctors table until seed data
        # is loaded. Keep the public booking assistant usable from the bundled
        # clinic catalogue in that case.
        return res.data or _read(DOCTORS)
    return _read(DOCTORS)

def find_doctor(query):
    # People naturally type variants such as "Dr Jayaprakash Tirupati" while
    # the stored name includes the middle initial and parentheses.  Match the
    # meaningful words instead of requiring one exact, contiguous substring.
    q = re.sub(r"[^a-z0-9]+", " ", query.lower().replace("dr.", "").replace("dr ", " ")).strip()
    query_words = {word for word in q.split() if len(word) > 1}
    for d in get_doctors():
        searchable = f"{d['name']} {d['specialty']}"
        words = set(re.sub(r"[^a-z0-9]+", " ", searchable.lower()).split())
        if q in re.sub(r"[^a-z0-9]+", " ", searchable.lower()) or (query_words and query_words.issubset(words)):
            return d
    return None

def doctor_works_on(doctor, d: date):
    return DAY_ABBR[d.weekday()] in doctor["days"].split(";")

def available_slots(doctor_query, date_str):
    doctor = find_doctor(doctor_query)
    if not doctor:
        return {"error": f"No doctor found matching '{doctor_query}'. Available: "
                         + ", ".join(f"{d['name']} ({d['specialty']})" for d in get_doctors())}
    try:
        d = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        return {"error": "Date must be in YYYY-MM-DD format."}
    if d < date.today():
        return {"error": "That date is in the past."}
    if not doctor_works_on(doctor, d):
        return {"doctor": doctor["name"], "date": date_str, "slots": [],
                "note": f"{doctor['name']} consults on {doctor['days'].replace(';', ', ')} only."}
                
    if supabase:
        res = supabase.table("appointments").select("time").eq("doctor", doctor["name"]).eq("date", date_str).neq("status", "cancelled").execute()
        booked = {a["time"] for a in res.data}
    else:
        booked = {a["time"] for a in _read(APPOINTMENTS)
                  if a["doctor"] == doctor["name"] and a["date"] == date_str
                  and a["status"] != "cancelled"}
                  
    free = [s for s in doctor["slots"].split(";") if s not in booked]
    if d == date.today():
        now_hm = datetime.now().strftime("%H:%M")
        free = [s for s in free if s > now_hm]
    return {"doctor": doctor["name"], "specialty": doctor["specialty"],
            "date": date_str, "day": DAY_ABBR[d.weekday()], "slots": free}

def next_available_days(doctor_query, count=3):
    doctor = find_doctor(doctor_query)
    if not doctor:
        return {"error": f"No doctor found matching '{doctor_query}'."}
    days, d = date.today(), []
    # Actually, the original implementation initialized days = [] and d = date.today()
    d = date.today()
    while len(days) < count and (d - date.today()).days < 21:
        if doctor_works_on(doctor, d):
            res = available_slots(doctor["name"], d.isoformat())
            if res.get("slots"):
                days.append({"date": d.isoformat(), "day": DAY_ABBR[d.weekday()],
                             "slots": res["slots"]})
        d += timedelta(days=1)
    return {"doctor": doctor["name"], "specialty": doctor["specialty"],
            "consulting_days": doctor["days"].replace(";", ", "), "upcoming": days}

# ---------- appointments ----------
APT_FIELDS = ["id", "patient_name", "phone", "doctor", "date", "time",
              "health_issue", "status", "created_at"]

def get_appointments(phone=None, date_str=None, doctor=None):
    if supabase:
        q = supabase.table("appointments").select("*")
        if phone: q = q.eq("phone", phone.replace(" ", ""))
        if date_str: q = q.eq("date", date_str)
        if doctor: q = q.eq("doctor", doctor)
        return q.execute().data
        
    rows = _read(APPOINTMENTS)
    if phone:
        rows = [a for a in rows if a["phone"].replace(" ", "") == phone.replace(" ", "")]
    if date_str:
        rows = [a for a in rows if a["date"] == date_str]
    if doctor:
        rows = [a for a in rows if a["doctor"] == doctor]
    return rows

def get_appointments_by_month(month_str, doctor=None):
    if supabase:
        q = supabase.table("appointments").select("*").like("date", f"{month_str}%")
        if doctor: q = q.eq("doctor", doctor)
        return q.execute().data
        
    rows = _read(APPOINTMENTS)
    rows = [a for a in rows if a["date"].startswith(month_str)]
    if doctor:
        rows = [a for a in rows if a["doctor"] == doctor]
    return rows

def book_appointment(name, phone, doctor_query, date_str, time_str, health_issue):
    with _LOCK:
        return _book_appointment(name, phone, doctor_query, date_str, time_str, health_issue)

def _book_appointment(name, phone, doctor_query, date_str, time_str, health_issue):
    slots = available_slots(doctor_query, date_str)
    if slots.get("error"): return slots
    if time_str not in slots.get("slots", []):
        return {"error": f"{time_str} is not available for {slots['doctor']} on {date_str}. "}
        
    apt_id = f"APT-{int(datetime.now().timestamp())}"
    
    apt = {"id": apt_id, "patient_name": name, "phone": phone.replace(" ", ""),
           "doctor": slots["doctor"], "date": date_str, "time": time_str,
           "health_issue": health_issue, "status": "pending",
           "created_at": datetime.now().isoformat(timespec="seconds")}
           
    if supabase:
        supabase.table("appointments").insert(apt).execute()
    else:
        rows = _read(APPOINTMENTS)
        rows.append(apt)
        _write(APPOINTMENTS, rows, APT_FIELDS)
        
    if not find_patient(phone):
        add_patient(name, phone, known_conditions=health_issue)
        
    return {"success": True, "appointment": apt,
            "note": "Booked as PENDING — hospital staff will confirm shortly."}

def cancel_appointment(phone, apt_id):
    with _LOCK:
        return _cancel_appointment(phone, apt_id)

def _cancel_appointment(phone, apt_id):
    phone_clean = phone.replace(" ", "")
    if supabase:
        res = supabase.table("appointments").select("*").eq("id", apt_id).eq("phone", phone_clean).execute()
        if not res.data: return {"error": f"No appointment {apt_id} found."}
        if res.data[0]["status"] == "cancelled": return {"error": f"{apt_id} is already cancelled."}
        supabase.table("appointments").update({"status": "cancelled"}).eq("id", apt_id).execute()
        res.data[0]["status"] = "cancelled"
        return {"success": True, "cancelled": res.data[0]}
        
    rows = _read(APPOINTMENTS)
    for a in rows:
        if a["id"] == apt_id and a["phone"].replace(" ", "") == phone_clean:
            if a["status"] == "cancelled":
                return {"error": f"{apt_id} is already cancelled."}
            a["status"] = "cancelled"
            _write(APPOINTMENTS, rows, APT_FIELDS)
            return {"success": True, "cancelled": a}
    return {"error": f"No appointment {apt_id} found for this phone number."}

def set_status(apt_id, status):
    with _LOCK:
        if supabase:
            res = supabase.table("appointments").update({"status": status}).eq("id", apt_id).execute()
            return res.data[0] if res.data else None
            
        rows = _read(APPOINTMENTS)
        for a in rows:
            if a["id"] == apt_id:
                a["status"] = status
                _write(APPOINTMENTS, rows, APT_FIELDS)
                return a
    return None

# ---------- users ----------
USER_FIELDS = ["username", "email", "password_hash", "role", "status", "created_at", "approved_at"]
APPROVAL_FIELDS = ["id", "username", "requested_role", "target_role", "status", "created_at", "resolved_at", "resolved_by"]

def _hash_password(password, salt=None):
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 310000)
    return base64.b64encode(salt + digest).decode()

def _password_matches(password, stored):
    # Supports existing development CSV accounts once; reset them from admin afterwards.
    if not stored or "$" not in stored and len(stored) < 60:
        return secrets.compare_digest(password, stored or "")
    raw = base64.b64decode(stored.encode())
    return secrets.compare_digest(raw[16:], hashlib.pbkdf2_hmac("sha256", password.encode(), raw[:16], 310000))

def _safe_user(user):
    return {k: v for k, v in user.items() if k not in ("password", "password_hash")}

def _csv_users():
    users = _read(USERS) if os.path.exists(USERS) else []
    for user in users:
        user.setdefault("email", f"{user['username']}@local.invalid")
        if "password_hash" not in user:
            user["password_hash"] = _hash_password(user.pop("password", ""))
        user.setdefault("status", "approved")
        user.setdefault("created_at", "")
        user.setdefault("approved_at", "")
    return users

def get_all_users():
    if supabase:
        return [_safe_user(u) for u in supabase.table("users").select("*").execute().data]
    return [_safe_user(u) for u in _csv_users()]

def _get_user(username):
    if supabase:
        result = supabase.table("users").select("*").eq("username", username).execute().data
        return result[0] if result else None
    return next((u for u in _csv_users() if u["username"] == username), None)

def verify_login(username, password):
    user = _get_user(username)
    if not user or not _password_matches(password, user.get("password_hash") or user.get("password")):
        return None
    if user.get("status", "approved") != "approved":
        return {"error": "Your account is awaiting approval."}
    return _safe_user(user)

def create_user(username, email, password, role):
    with _LOCK:
        if _get_user(username): return {"error": "Username already exists."}
        if len(password) < 10: return {"error": "Use a password with at least 10 characters."}
        now = datetime.now().isoformat(timespec="seconds")
        user = {"username": username, "email": email.lower(), "password_hash": _hash_password(password),
                "role": role, "status": "pending", "created_at": now, "approved_at": ""}
        request = {"id": f"REQ-{secrets.token_hex(5).upper()}", "username": username,
                   "requested_role": role, "target_role": "doctor" if role == "staff" else "admin",
                   "status": "pending", "created_at": now, "resolved_at": "", "resolved_by": ""}
        if supabase:
            supabase.table("users").insert(user).execute(); supabase.table("approval_requests").insert(request).execute()
        else:
            rows = _csv_users(); rows.append(user); _write(USERS, rows, USER_FIELDS)
            requests = _read(APPROVALS) if os.path.exists(APPROVALS) else []; requests.append(request); _write(APPROVALS, requests, APPROVAL_FIELDS)
        return {"success": True, "approval_request": request}

def bootstrap_user(username, email, password, role):
    """Create an approved operational account from server environment variables only."""
    with _LOCK:
        now = datetime.now().isoformat(timespec="seconds")
        user = {"username": username, "email": email, "password_hash": _hash_password(password), "role": role, "status": "approved", "created_at": now, "approved_at": now}
        existing = _get_user(username)
        if supabase:
            if existing: supabase.table("users").update({"email": email, "password_hash": user["password_hash"], "role": role, "status": "approved", "approved_at": now}).eq("username", username).execute()
            else: supabase.table("users").insert(user).execute()
        else:
            rows = _csv_users()
            if existing:
                for row in rows:
                    if row["username"] == username: row.update(user)
            else: rows.append(user)
            _write(USERS, rows, USER_FIELDS)
        return {"success": True}

def bootstrap_admin(username, email, password):
    return bootstrap_user(username, email, password, "admin")

def get_approval_requests(target_role=None):
    if supabase:
        query = supabase.table("approval_requests").select("*").eq("status", "pending")
        if target_role: query = query.eq("target_role", target_role)
        return query.execute().data
    rows = _read(APPROVALS) if os.path.exists(APPROVALS) else []
    return [r for r in rows if r["status"] == "pending" and (not target_role or r["target_role"] == target_role)]

def resolve_approval(request_id, decision, resolved_by):
    with _LOCK:
        if decision not in ("approved", "rejected"): return {"error": "Invalid decision."}
        if supabase:
            found = supabase.table("approval_requests").select("*").eq("id", request_id).execute().data
            if not found: return {"error": "Approval request not found."}
            request = found[0]; now = datetime.now().isoformat(timespec="seconds")
            supabase.table("approval_requests").update({"status": decision, "resolved_by": resolved_by, "resolved_at": now}).eq("id", request_id).execute()
            update = {"status": decision, "approved_at": now if decision == "approved" else None}
            supabase.table("users").update(update).eq("username", request["username"]).execute()
            return {"success": True, "request": request, "user": _get_user(request["username"])}
        rows = _read(APPROVALS) if os.path.exists(APPROVALS) else []
        request = next((r for r in rows if r["id"] == request_id and r["status"] == "pending"), None)
        if not request: return {"error": "Approval request not found."}
        now = datetime.now().isoformat(timespec="seconds"); request.update({"status": decision, "resolved_by": resolved_by, "resolved_at": now}); _write(APPROVALS, rows, APPROVAL_FIELDS)
        users = _csv_users()
        for user in users:
            if user["username"] == request["username"]: user.update({"status": decision, "approved_at": now if decision == "approved" else ""}); target = user; break
        _write(USERS, users, USER_FIELDS)
        return {"success": True, "request": request, "user": target}

def delete_user(username):
    with _LOCK:
        if supabase: supabase.table("users").delete().eq("username", username).execute()
        else: _write(USERS, [u for u in _csv_users() if u["username"] != username], USER_FIELDS)
        return {"success": True}

def reset_password(username, new_password):
    if len(new_password) < 10: return {"error": "Use a password with at least 10 characters."}
    with _LOCK:
        if not _get_user(username): return {"error": "User not found."}
        if supabase: supabase.table("users").update({"password_hash": _hash_password(new_password)}).eq("username", username).execute()
        else:
            users = _csv_users()
            for user in users:
                if user["username"] == username: user.pop("password", None); user["password_hash"] = _hash_password(new_password)
            _write(USERS, users, USER_FIELDS)
        return {"success": True}
