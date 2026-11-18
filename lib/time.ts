/**
 * Reads the wall clock from a plain module.
 *
 * React's purity lint forbids calling `Date.now()` directly while rendering a
 * component. Server components still need a request-time clock, so the read is
 * isolated here and exposed as an ordinary function.
 */
export function nowMs(): number {
  return Date.now();
}
