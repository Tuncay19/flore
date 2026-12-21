// Tarix bütün gün üçün saxlanır. Saat qurşağı tarixi bir gün irəli və ya geri çəkmir.
export function calendarFile(event: { id: number; title: string; date: string; person: string; reminder: string }) {
  const safe = (value: string) => value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/[,;]/g, "\\$&");
  const days = Number(event.reminder.match(/^[137]/)?.[0] ?? 0);
  const title = safe(event.title + " · " + event.person);
  const date = event.date.replace(/-/g, "");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Flore//Calendar//AZ", "BEGIN:VEVENT",
    "UID:flore-" + event.id + "-" + date + "@flore.local", "DTSTAMP:" + stamp,
    "DTSTART;VALUE=DATE:" + date, "SUMMARY:" + title, "BEGIN:VALARM",
    "ACTION:DISPLAY", "DESCRIPTION:" + title, "TRIGGER:" + (days ? "-P" + days + "D" : "PT0S"),
    "END:VALARM", "END:VEVENT", "END:VCALENDAR", "",
  ];
  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "flore-" + date + ".ics";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
