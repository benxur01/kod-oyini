/** Kirish so'ralgan sahifa (`TeacherApp`dagi `from`). Kirish sahifalari orasida yurganda ham yo'qolmaydi. */
export function returnTo(state: unknown): { from: string } | null {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && from.startsWith('/oqituvchi') ? { from } : null;
}
