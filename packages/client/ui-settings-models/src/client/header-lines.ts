/**
 * Format stored provider headers for editing.
 * @param value - effective profile headers.
 * @returns one header per line.
 */
export function formatHeaderLines(value: unknown): string {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return ''
  return Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    .map(([name, content]) => `${name}: ${content}`).join('\n')
}

/**
 * Parse and validate the exact headers persisted for a provider.
 * @param text - one `Name: value` header per line.
 * @returns the header map or a validation failure.
 */
export function parseHeaderLines(text: string): { readonly ok: true; readonly headers: Record<string, string> } | { readonly ok: false } {
  const entries: [string, string][] = []
  const names = new Set<string>()
  for (const raw of text.split(/\r?\n/u)) {
    if (raw.trim().length === 0) continue
    const colon = raw.indexOf(':')
    if (colon < 1) return { ok: false }
    const name = raw.slice(0, colon).trim()
    const value = raw.slice(colon + 1).trim()
    if (names.has(name.toLowerCase())) return { ok: false }
    try { new Headers([[name, value]]) } catch { return { ok: false } }
    names.add(name.toLowerCase())
    entries.push([name, value])
  }
  return { ok: true, headers: Object.fromEntries(entries) }
}
