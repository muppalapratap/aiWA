import "server-only";
/**
 * cal.com integration — PLACEHOLDER.
 * ------------------------------------------------------------------
 * These functions currently delegate to the local SQLite availability/
 * booking logic so the whole app works with zero external services.
 *
 * To wire up the real cal.com API later, replace the marked bodies with
 * calls to the cal.com v2 REST API using the env vars in .env.example:
 *   - CALCOM_API_KEY
 *   - CALCOM_BASE_URL      (e.g. https://api.cal.com/v2)
 *   - CALCOM_EVENT_TYPE_ID (per-doctor event type)
 *
 * Suggested mapping:
 *   getAvailability  -> GET  /slots?eventTypeId=..&startTime=..&endTime=..
 *   createBooking    -> POST /bookings
 *   cancelBooking    -> POST /bookings/{uid}/cancel
 * Keep the return shapes below stable so the UI/actions don't change.
 */
import {
  availableSlots,
  bookAppointment,
  cancelAppointment,
  type SlotResult,
  type BookResult,
} from "./availability";

export const CALCOM_ENABLED = Boolean(process.env.CALCOM_API_KEY);

export async function getAvailability(
  doctorName: string,
  date: string
): Promise<SlotResult> {
  // TODO(cal.com): call GET /slots and map to SlotResult.
  return availableSlots(doctorName, date);
}

export async function createBooking(input: {
  name: string;
  phone: string;
  doctor: string;
  date: string;
  time: string;
  healthIssue: string;
}): Promise<BookResult> {
  // TODO(cal.com): call POST /bookings, then persist locally.
  return bookAppointment({
    name: input.name,
    phone: input.phone,
    doctorQuery: input.doctor,
    date: input.date,
    time: input.time,
    healthIssue: input.healthIssue,
  });
}

export async function cancelBooking(input: {
  phone: string;
  appointmentId: string;
}): Promise<{ success: true; cancelled: unknown } | { error: string }> {
  // TODO(cal.com): call POST /bookings/{uid}/cancel, then update locally.
  return cancelAppointment(input.phone, input.appointmentId);
}
