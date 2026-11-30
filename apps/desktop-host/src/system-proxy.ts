/** Correlated system-proxy requests from the Node Host to Electron Main. */
import type { SystemProxyResolver } from '@deepseek-ai/dsh-http-proxy'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Resolve an outbound URL through Desktop's operating-system proxy configuration, when available. */
    systemProxyResolver: SystemProxyResolver
  }
}

/** Resolve through the live Desktop IPC channel; pending work fails if it disconnects. */
export interface DesktopSystemProxy {
  readonly resolve: SystemProxyResolver
  readonly receive: (message: unknown) => boolean
  readonly dispose: () => void
}

/**
 * Create the Host side of Electron's per-URL system proxy resolver.
 * @param channel - the authenticated parent IPC channel.
 * @returns a resolver, response receiver, and disposer for pending requests.
 */
export function desktopSystemProxy(channel: NodeJS.Process): DesktopSystemProxy {
  const pending = new Map<number, { resolve: (route: string) => void; reject: (error: Error) => void }>()
  let nextId = 1
  const dispose = (): void => {
    for (const request of pending.values()) request.reject(new Error('Desktop system proxy connection closed'))
    pending.clear()
  }
  return {
    resolve: url => new Promise<string>((resolve, reject) => {
      if (!channel.connected || channel.send === undefined) {
        reject(new Error('Desktop system proxy connection is unavailable'))
        return
      }
      const requestId = nextId++
      pending.set(requestId, { resolve, reject })
      channel.send({ type: 'system-proxy-resolve', requestId, url: url.href }, (error) => {
        if (error) {
          pending.delete(requestId)
          reject(error)
        }
      })
    }),
    receive: (message) => {
      if (typeof message !== 'object' || message === null || !('type' in message) || message.type !== 'system-proxy-result') return false
      if (!('requestId' in message) || typeof message.requestId !== 'number') return true
      const request = pending.get(message.requestId)
      if (request === undefined) return true
      pending.delete(message.requestId)
      if ('route' in message && typeof message.route === 'string') request.resolve(message.route)
      else request.reject(new Error('error' in message && typeof message.error === 'string'
        ? message.error : 'System proxy resolution failed'))
      return true
    },
    dispose,
  }
}
