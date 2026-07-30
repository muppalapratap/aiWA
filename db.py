"""Database layer for JP Neuro Hospital assistant (Supabase + CSV fallback)."""
import csv
import os
import threading
from datetime import datetime, date, timedelta

_LOCK = threading.RLock()

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
PATIENTS = os.path.join(DATA_DIR, "patients.csv")
APPOINTMENTS = os.path.join(DATA_DIR, "appointments.csv")
DOCTORS = os.path.join(DATA_DIR, "doctors.csv")
USERS = os.path.join(DATA_DIR, "users.csv")

DAY_ABBR = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_KEY")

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
        return res.data
    return _read(DOCTORS)

def find_doctor(query):
    q = query.lower().replace("dr.", "").replace("dr ", "").strip()
    for d in get_doctors():
        if q in d["name"].lower() or q in d["specialty"].lower():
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
def get_all_users():
    if supabase:
        res = supabase.table("users").select("*").execute()
        return res.data
    if os.path.exists(USERS):
        return _read(USERS)
    return []

def verify_login(username, password):
    if supabase:
        res = supabase.table("users").select("*").eq("username", username).eq("password", password).execute()
        return res.data[0] if res.data else None
    for u in get_all_users():
        if u["username"] == username and u["password"] == password:
            return u
    return None

def create_user(username, password, role):
    with _LOCK:
        if supabase:
            res = supabase.table("users").select("*").eq("username", username).execute()
            if res.data:
                return {"error": "Username already exists."}
            supabase.table("users").insert({"username": username, "password": password, "role": role}).execute()
            return {"success": True}
        
        users = get_all_users()
        if any(u["username"] == username for u in users):
            return {"error": "Username already exists."}
        users.append({"username": username, "password": password, "role": role})
        _write(USERS, users, ["username", "password", "role"])
        return {"success": True}

def delete_user(username):
    with _LOCK:
        if supabase:
            supabase.table("users").delete().eq("username", username).execute()
            return {"success": True}
        
        users = get_all_users()
        new_users = [u for u in users if u["username"] != username]
        _write(USERS, new_users, ["username", "password", "role"])
        return {"success": True}

def reset_password(username, new_password):
    with _LOCK:
        if supabase:
            supabase.table("users").update({"password": new_password}).eq("username", username).execute()
            return {"success": True}
            
        users = get_all_users()
        for u in users:
            if u["username"] == username:
                u["password"] = new_password
                break
        _write(USERS, users, ["username", "password", "role"])
        return {"success": True}
