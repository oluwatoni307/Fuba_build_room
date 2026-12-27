// Dates typed in the form are the programme's local time. The database stores exact moments.
// Decided 2026-12-18: West Africa Time, UTC+1, which has no daylight saving.
const OFFSET_HOURS = 1;
const OFFSET_TEXT = "+01:00";

export function toDatabaseTime(local: string): string {
  if (local === "") return "";
  return `${local.length === 16 ? `${local}:00` : local}${OFFSET_TEXT}`;
}

export function fromDatabaseTime(moment: string | null): string {
  if (!moment) return "";
  return new Date(new Date(moment).getTime() + OFFSET_HOURS * 3_600_000).toISOString().slice(0, 16);
}

/** Formats an ISO timestamp in West Africa Time (UTC+1), independent of device timezone. */
export function formatWatDateTime(moment: string | null): string {
  if (!moment) return "";
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(moment));
  return `${formatted} WAT`;
}
