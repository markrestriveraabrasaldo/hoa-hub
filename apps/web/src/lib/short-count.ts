/** What fits on a tab. */
const MOST_SHOWN = 99;

/** `7`, or `99+`. */
export function shortCount(count: number): string {
  return count > MOST_SHOWN ? `${String(MOST_SHOWN)}+` : String(count);
}
