/** A choice for both apps, because a phone has no list of its own. The API takes every time zone that exists. */
export const timeZones = [
  "Pacific/Honolulu", "America/Anchorage", "America/Los_Angeles", "America/Vancouver", "America/Phoenix",
  "America/Denver", "America/Mexico_City", "America/Chicago", "America/Winnipeg", "America/New_York",
  "America/Toronto", "America/Bogota", "America/Lima", "America/Halifax", "America/Santiago", "America/St_Johns",
  "America/Sao_Paulo", "America/Argentina/Buenos_Aires", "Atlantic/Azores", "Africa/Accra", "Africa/Casablanca",
  "Europe/London", "Europe/Dublin", "Europe/Lisbon", "Africa/Lagos", "Europe/Amsterdam", "Europe/Berlin",
  "Europe/Brussels", "Europe/Budapest", "Europe/Copenhagen", "Europe/Madrid", "Europe/Oslo", "Europe/Paris",
  "Europe/Prague", "Europe/Rome", "Europe/Stockholm", "Europe/Vienna", "Europe/Warsaw", "Europe/Zurich",
  "Africa/Cairo", "Africa/Johannesburg", "Asia/Jerusalem", "Europe/Athens", "Europe/Bucharest", "Europe/Helsinki",
  "Africa/Nairobi", "Asia/Baghdad", "Asia/Kuwait", "Asia/Qatar", "Asia/Riyadh", "Europe/Istanbul", "Europe/Moscow",
  "Asia/Tehran", "Asia/Dubai", "Asia/Kabul", "Asia/Karachi", "Asia/Tashkent", "Asia/Colombo", "Asia/Kolkata",
  "Asia/Kathmandu", "Asia/Dhaka", "Asia/Yangon", "Asia/Bangkok", "Asia/Ho_Chi_Minh", "Asia/Jakarta",
  "Asia/Hong_Kong", "Asia/Kuala_Lumpur", "Asia/Manila", "Asia/Shanghai", "Asia/Singapore", "Asia/Taipei",
  "Australia/Perth", "Asia/Seoul", "Asia/Tokyo", "Australia/Adelaide", "Australia/Brisbane", "Australia/Sydney",
  "Pacific/Auckland",
] as const;

/** Like "Dhaka" for "Asia/Dhaka". */
export const cityOf = (timeZone: string): string => timeZone.split("/").at(-1)!.replaceAll("_", " ");

/** The list by city, together with the zone that somebody has already. */
export function timeZoneChoices(current: string): { value: string; name: string }[] {
  return [...new Set<string>([current, ...timeZones])]
    .map((value) => ({ value, name: cityOf(value) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
