/**
 * Parses hotel_time strings into minutes since midnight (0..1439+).
 * Supports "HH:MM", "HH:MM:SS", ISO timestamps, or raw numeric minutes.
 */
export function parseHotelMinutes(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;

  const str = String(value).trim();
  if (!str) return null;

  // 12-hour format: "2:25pm", "4:35 pm", "9am"
  const ampm = str.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
  if (ampm) {
    let h = Number(ampm[1]);
    const m = Number(ampm[2] || 0);
    const meridiem = ampm[3].toLowerCase();
    if (meridiem === 'pm' && h < 12) h += 12;
    if (meridiem === 'am' && h === 12) h = 0;
    return h * 60 + m;
  }

  // Plain HH:MM or HH:MM:SS
  const hhmm = str.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (hhmm) {
    const h = Number(hhmm[1]);
    const m = Number(hhmm[2]);
    return h * 60 + m;
  }

  // ISO-like timestamp containing THH:MM or space HH:MM
  const embedded = str.match(/[T ](\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (embedded) {
    const h = Number(embedded[1]);
    const m = Number(embedded[2]);
    return h * 60 + m;
  }

  const parsedNum = Number(str);
  if (Number.isFinite(parsedNum)) return parsedNum;
  return null;
}

export function minutesDiff(later, earlier) {
  const a = parseHotelMinutes(later);
  const b = parseHotelMinutes(earlier);
  if (a === null || b === null) return null;
  return a - b;
}

export function formatMinutes(totalMin) {
  if (totalMin === null || totalMin === undefined || !Number.isFinite(totalMin)) return '--:--';
  const clamped = Math.max(0, Math.round(totalMin));
  const h = Math.floor(clamped / 60) % 24;
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
