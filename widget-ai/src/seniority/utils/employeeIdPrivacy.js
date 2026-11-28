// Presentation only: callers keep canonical IDs for matching and analysis.
// This does not replace server-side authorization or protect network responses.
export function maskEmployeeId(value) {
  const id = value == null ? '' : String(value).trim();
  if (!id) return '-';
  return `${id.slice(0, Math.max(0, id.length - 3))}***`;
}
