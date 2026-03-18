export function resolveDate(input?: string): string {
  if (!input || input === "yesterday") {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return formatDate(d);
  }
  if (input === "today") {
    return formatDate(new Date());
  }
  // Assume YYYY-MM-DD, validate format
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    throw new Error(`Invalid date format: "${input}". Use "today", "yesterday", or "YYYY-MM-DD".`);
  }
  return input;
}

export function nextDay(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + 1);
  return formatDate(d);
}

function formatDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
