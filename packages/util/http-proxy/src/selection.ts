/** Per-operation network selection, independent of the process default. */
import { isLoopbackHost, isSupportedProxyUrl, proxyForUrl, resolveProxyPolicy, type EnvLookup } from './policy.ts'

/** The three routes a user may choose for a DSH-owned outbound operation. */
export type NetworkRouteSelection =
  | { readonly mode: 'direct' }
  | { readonly mode: 'proxy'; readonly url: string }
  | { readonly mode: 'system' }

/** The actual route for one destination after resolving the selected mode. */
export type NetworkRoute =
  | { readonly mode: 'direct' }
  | { readonly mode: 'proxy'; readonly url: string }

/** Resolve the operating system's proxy rule for one complete URL. */
export type SystemProxyResolver = (url: URL) => Promise<string>

/**
 * Resolve the launch environment's proxy policy for a headless Host.
 * @param env - the immutable environment snapshot used by the launcher's global dispatcher.
 * @returns a per-URL resolver compatible with explicit system selections.
 */
export function environmentSystemProxyResolver(env: EnvLookup): SystemProxyResolver {
  const { policy } = resolveProxyPolicy(env)
  return async (destination) => {
    const proxy = proxyForUrl(policy, destination)
    if (proxy === undefined) return 'DIRECT'
    const address = new URL(proxy)
    return `${address.protocol === 'https:' ? 'HTTPS' : 'PROXY'} ${address.host}`
  }
}

/**
 * Reject an unusable explicit route before any request or child process starts.
 * @param selection - the route supplied by a settings or RPC boundary.
 */
export function assertNetworkRouteSelection(selection: NetworkRouteSelection): void {
  if (selection.mode === 'direct' || selection.mode === 'system') return
  if (selection.mode !== 'proxy' || typeof selection.url !== 'string') throw new Error('Unknown network route selection')
  const url = URL.parse(selection.url)
  if (url === null || !isSupportedProxyUrl(selection.url) || url.username !== '' || url.password !== ''
    || url.search !== '' || url.hash !== '' || url.pathname !== '/') {
    throw new Error('The proxy address must be an HTTP(S) origin without credentials, path, query, or fragment')
  }
}

/**
 * Select the most specific configured route, leaving an explicit direct choice intact.
 * @param fallback - the application default.
 * @param overrides - broader to narrower operation and endpoint choices.
 * @returns the last defined choice, or the fallback.
 */
export function selectNetworkRoute(
  fallback: NetworkRouteSelection,
  ...overrides: readonly (NetworkRouteSelection | undefined)[]
): NetworkRouteSelection {
  return overrides.reduce<NetworkRouteSelection>((selected, next) => next ?? selected, fallback)
}

/**
 * Resolve a route for one destination. A local service always remains on this machine.
 * @param selection - the chosen route for this operation.
 * @param destination - the complete outbound URL.
 * @param system - operating-system resolver; required only in system mode for a non-local URL.
 * @returns the direct route or a validated HTTP(S) proxy URL.
 * @throws Error when a required resolver is unavailable or its first system rule cannot be used.
 */
export async function resolveNetworkRoute(
  selection: NetworkRouteSelection,
  destination: URL,
  system?: SystemProxyResolver,
): Promise<NetworkRoute> {
  assertNetworkRouteSelection(selection)
  if (isLoopbackHost(destination.hostname) || selection.mode === 'direct') return { mode: 'direct' }
  if (selection.mode === 'proxy') {
    return selection
  }
  if (system === undefined) throw new Error('System proxy selection is unavailable in this application')
  const rules = (await system(destination)).split(';').map(rule => rule.trim()).filter(Boolean)
  const first = rules[0]
  if (first === undefined) throw new Error('The system proxy resolver returned no route')
  if (first.toUpperCase() === 'DIRECT') return { mode: 'direct' }
  const match = /^(PROXY|HTTPS)\s+([^\s]+)$/i.exec(first)
  if (match === null) throw new Error('The system proxy selected a protocol this application cannot use')
  const url = `${match[1]?.toUpperCase() === 'HTTPS' ? 'https' : 'http'}://${match[2]}`
  try { assertNetworkRouteSelection({ mode: 'proxy', url }) }
  catch { throw new Error('The system proxy returned an invalid HTTP(S) proxy') }
  return { mode: 'proxy', url }
}
