/** Resolve Host network destinations through Electron's operating-system proxy configuration. */
import type { DesktopHostChannel } from './host-process.ts'

/**
 * Attach the system proxy resolver to one Desktop Host child.
 * @param resolve - Electron Session's per-URL proxy resolution.
 * @returns the IPC channel for this Host generation.
 */
export function systemProxyChannel(resolve: (url: string) => Promise<string>): DesktopHostChannel {
  return {
    attach(child, host) {
      return (message): boolean => {
        if (typeof message !== 'object' || message === null || !('type' in message) || message.type !== 'system-proxy-resolve') return false
        if (!('requestId' in message) || !Number.isSafeInteger(message.requestId)
          || !('url' in message) || typeof message.url !== 'string') return true
        const requestId = message.requestId
        const requestedUrl = message.url
        const reply = (route?: string, error?: string): void => {
          if (child.connected && !host.stopping()) child.send({
            type: 'system-proxy-result', requestId,
            ...route === undefined ? {} : { route }, ...error === undefined ? {} : { error },
          })
        }
        void (async () => {
          try {
            const url = new URL(requestedUrl)
            if (!['http:', 'https:'].includes(url.protocol)) throw new Error('System proxy resolution requires an HTTP(S) URL')
            reply(await resolve(url.href))
          } catch (error) {
            reply(undefined, error instanceof Error ? error.message : 'System proxy resolution failed')
          }
        })()
        return true
      }
    },
  }
}
