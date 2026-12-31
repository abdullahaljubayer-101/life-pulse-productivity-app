// Maestro runs this on the machine and not on the phone. Takes the time on the phone as NOW, like "23:41", and gives the
// buttons of a time a few minutes later. The app offers every fifth minute.
const [hour, minute] = NOW.split(":").map(Number);
const soon = Math.ceil((hour * 60 + minute + 4) / 5) * 5;
const soonHour = Math.floor(soon / 60) % 24;
output.day = soon >= 24 * 60 ? "Tomorrow" : "Today";
output.half = soonHour >= 12 ? "pm" : "am";
output.hour = `${soonHour % 12 || 12} ${output.half}`;
output.minute = `${soon % 60} minutes`;
