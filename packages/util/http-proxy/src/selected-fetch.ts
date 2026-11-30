/** A fetch transport pinned to one operation's selected network route. */
import type { Dispatcher } from 'undici'
import { assertNetworkRouteSelection, resolveNetworkRoute, type NetworkRouteSelection, type SystemProxyResolver } from './selection.ts'

/** A fetch implementation and the connection pools it owns. */
export interface SelectedFetch {
  readonly fetch: typeof globalThis.fetch
  /** Drain and close the connection pools after the operation finishes. */
  readonly close: () => Promise<void>
  readonly [Symbol.asyncDispose]: () => Promise<void>
}

/**
 * Give one operation its own transport without changing other in-flight requests.
 * @param selection - the route chosen for this operation.
 * @param system - per-URL operating-system resolver, needed in system mode.
 * @returns a fetch function and its disposer; callers close it after the last response body is consumed.
 */
export function createSelectedFetch(selection: NetworkRouteSelection, system?: SystemProxyResolver): SelectedFetch {
  assertNetworkRouteSelection(selection)
  const client = import('undici')
  const agents = new Map<string, Promise<Dispatcher>>()
  let closed = false
  const routeFetch: typeof globalThis.fetch = async (input, init) => {
    if (closed) throw new Error('The selected network transport is closed')
    const destination = new URL(input instanceof Request ? input.url : input.toString())
    const route = await resolveNetworkRoute(selection, destination, system)
    const key = route.mode === 'direct' ? 'direct' : route.url
    let pending = agents.get(key)
    if (pending === undefined) {
      pending = client.then(({ Agent, ProxyAgent }) => route.mode === 'direct'
        ? new Agent() : new ProxyAgent(route.url))
      agents.set(key, pending)
    }
    const dispatcher = await pending
    if (closed) throw new Error('The selected network transport is closed')
    const { fetch } = await client
    const original = input instanceof Request ? input : undefined
    const requestInit = original === undefined ? init : {
      method: original.method, headers: original.headers, body: original.body,
      redirect: original.redirect, signal: original.signal, ...init,
    }
    return fetch(original?.url ?? input as string | URL,
      { ...requestInit, dispatcher, ...original?.body ? { duplex: 'half' } : {} } as Parameters<typeof fetch>[1]) as Promise<Response>
  }
  const close = async (): Promise<void> => {
    closed = true
    await Promise.all([...agents.values()].map(async (pending) => { await (await pending).close() }))
  }
  return { fetch: routeFetch, close, [Symbol.asyncDispose]: close }
}
