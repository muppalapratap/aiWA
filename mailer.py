"""Small, provider-neutral transactional email helper.

Configure SMTP_* variables in Vercel. In local development messages are logged
instead of sent, so the approval flow is testable without an email account.
"""
import os
import smtplib
from email.message import EmailMessage


def send_email(to_email: str, subject: str, body: str) -> bool:
    host = os.getenv("SMTP_HOST")
    sender = os.getenv("EMAIL_FROM", "no-reply@example.com")
    if not host:
        print(f"[email:development] To: {to_email}\nSubject: {subject}\n{body}")
        return False

    message = EmailMessage()
    message["From"] = sender
    message["To"] = to_email
    message["Subject"] = subject
    message.set_content(body)
    port = int(os.getenv("SMTP_PORT", "587"))
    with smtplib.SMTP(host, port, timeout=15) as smtp:
        if os.getenv("SMTP_TLS", "true").lower() != "false":
            smtp.starttls()
        username = os.getenv("SMTP_USERNAME")
        if username:
            smtp.login(username, os.getenv("SMTP_PASSWORD", ""))
        smtp.send_message(message)
    return True
