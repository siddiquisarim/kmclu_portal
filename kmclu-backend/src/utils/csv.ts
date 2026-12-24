/** One CSV cell: quoted, IST dates, and protected against spreadsheet formula injection. */
export function csvCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  let s =
    val instanceof Date
      ? val.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour12: false })
      : typeof val === "object"
        ? JSON.stringify(val)
        : String(val);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
}
