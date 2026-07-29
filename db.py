"""CSV database layer for JP Neuro Hospital assistant."""
import csv
import os
import threading
from datetime import datetime, date, timedelta

_LOCK = threading.RLock()  # CSV files are shared state; serialize writes

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
PATIENTS = os.path.join(DATA_DIR, "patients.csv")
APPOINTMENTS = os.path.join(DATA_DIR, "appointments.csv")
DOCTORS = os.path.join(DATA_DIR, "doctors.csv")

DAY_ABBR = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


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
    for p in _read(PATIENTS):
        if p["phone"].replace(" ", "") == phone.replace(" ", ""):
            return p
    return None


def add_patient(name, phone, age="", known_conditions=""):
    with _LOCK:
        return _add_patient(name, phone, age, known_conditions)


def _add_patient(name, phone, age="", known_conditions=""):
    rows = _read(PATIENTS)
    rows.append({
        "name": name, "phone": phone, "age": age,
        "known_conditions": known_conditions,
        "registered_date": date.today().isoformat(),
    })
    _write(PATIENTS, rows, ["name", "phone", "age", "known_conditions", "registered_date"])


# ---------- doctors / slots ----------

def get_doctors():
    return _read(DOCTORS)


def find_doctor(query):
    """Match by (partial) name or specialty keyword."""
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
    days, d = [], date.today()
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
    rows = _read(APPOINTMENTS)
    if phone:
        rows = [a for a in rows if a["phone"].replace(" ", "") == phone.replace(" ", "")]
    if date_str:
        rows = [a for a in rows if a["date"] == date_str]
    if doctor:
        rows = [a for a in rows if a["doctor"] == doctor]
    return rows


def book_appointment(name, phone, doctor_query, date_str, time_str, health_issue):
    with _LOCK:
        return _book_appointment(name, phone, doctor_query, date_str, time_str, health_issue)


def _book_appointment(name, phone, doctor_query, date_str, time_str, health_issue):
    slots = available_slots(doctor_query, date_str)
    if slots.get("error"):
        return slots
    if time_str not in slots.get("slots", []):
        return {"error": f"{time_str} is not available for {slots['doctor']} on {date_str}. "
                         f"Free slots: {', '.join(slots.get('slots', [])) or 'none — try another day'}."
                         + (" " + slots.get("note", "") if slots.get("note") else "")}
    rows = _read(APPOINTMENTS)
    apt_id = "APT-" + str(1000 + len(rows) + 1)
    apt = {"id": apt_id, "patient_name": name, "phone": phone,
           "doctor": slots["doctor"], "date": date_str, "time": time_str,
           "health_issue": health_issue, "status": "pending",
           "created_at": datetime.now().isoformat(timespec="seconds")}
    rows.append(apt)
    _write(APPOINTMENTS, rows, APT_FIELDS)
    if not find_patient(phone):
        add_patient(name, phone, known_conditions=health_issue)
    return {"success": True, "appointment": apt,
            "note": "Booked as PENDING — hospital staff will confirm shortly and the "
                    "patient will get a confirmation message."}


def cancel_appointment(phone, apt_id):
    with _LOCK:
        return _cancel_appointment(phone, apt_id)


def _cancel_appointment(phone, apt_id):
    rows = _read(APPOINTMENTS)
    for a in rows:
        if a["id"] == apt_id and a["phone"].replace(" ", "") == phone.replace(" ", ""):
            if a["status"] == "cancelled":
                return {"error": f"{apt_id} is already cancelled."}
            a["status"] = "cancelled"
            _write(APPOINTMENTS, rows, APT_FIELDS)
            return {"success": True, "cancelled": a}
    return {"error": f"No appointment {apt_id} found for this phone number."}


def set_status(apt_id, status):
    with _LOCK:
        rows = _read(APPOINTMENTS)
        for a in rows:
            if a["id"] == apt_id:
                a["status"] = status
                _write(APPOINTMENTS, rows, APT_FIELDS)
                return a
    return None
