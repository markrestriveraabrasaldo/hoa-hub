/** What a spreadsheet would run as a formula. A tab or a line break in front does not stop it. */
const RUNS_AS_FORMULA = /^\s*[=+\-@]/;
const NEEDS_QUOTES = /[",\r\n]/;

/** One line of a CSV file. */
export function csvLine(cells: readonly string[]): string {
  return `${cells.map(cell).join(',')}\r\n`;
}

/** A leading `'` makes a spreadsheet show the value as text (manual-payment spec, "Payment reports"). */
function cell(value: string): string {
  const safe = RUNS_AS_FORMULA.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
