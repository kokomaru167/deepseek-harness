import { describe, expect, it } from 'vitest'
import { environmentSystemProxyResolver, resolveNetworkRoute, selectNetworkRoute } from '../src/selection.ts'

describe('per-operation network selection', () => {
  it('uses the headless Host launch proxy for system choices only', async () => {
    const environment = { get: (name: string) => ({ HTTPS_PROXY: 'http://proxy.example:7890', NO_PROXY: 'local.example' })[name] === undefined
      ? undefined : { value: ({ HTTPS_PROXY: 'http://proxy.example:7890', NO_PROXY: 'local.example' })[name]! } }
    const system = environmentSystemProxyResolver(environment)
    expect(await resolveNetworkRoute({ mode: 'system' }, new URL('https://remote.example'), system))
      .toEqual({ mode: 'proxy', url: 'http://proxy.example:7890' })
    expect(await resolveNetworkRoute({ mode: 'system' }, new URL('https://local.example'), system))
      .toEqual({ mode: 'direct' })
    expect(await resolveNetworkRoute({ mode: 'direct' }, new URL('https://remote.example'), system))
      .toEqual({ mode: 'direct' })
  })
  it('keeps a local model direct even when installation uses a proxy', async () => {
    const defaultRoute = { mode: 'system' } as const
    const install = selectNetworkRoute(defaultRoute, { mode: 'proxy', url: 'http://127.0.0.1:7890' })
    const model = selectNetworkRoute(defaultRoute, undefined, { mode: 'direct' })
    expect(await resolveNetworkRoute(install, new URL('https://registry.npmjs.org/plugin')))
      .toEqual({ mode: 'proxy', url: 'http://127.0.0.1:7890' })
    expect(await resolveNetworkRoute(model, new URL('http://192.168.1.2:11434/v1/chat/completions')))
      .toEqual({ mode: 'direct' })
    expect(await resolveNetworkRoute(install, new URL('http://localhost:11434/v1/chat/completions')))
      .toEqual({ mode: 'direct' })
  })

  it('uses the operating system answer for each destination and does not silently fall through', async () => {
    const system = async (url: URL): Promise<string> => url.hostname === 'direct.example'
      ? 'DIRECT' : 'PROXY gateway.example:8080; DIRECT'
    expect(await resolveNetworkRoute({ mode: 'system' }, new URL('https://direct.example'), system))
      .toEqual({ mode: 'direct' })
    expect(await resolveNetworkRoute({ mode: 'system' }, new URL('https://remote.example'), system))
      .toEqual({ mode: 'proxy', url: 'http://gateway.example:8080' })
    await expect(resolveNetworkRoute({ mode: 'system' }, new URL('https://remote.example'), async () => 'SOCKS5 proxy.example:1080; DIRECT'))
      .rejects.toThrow('protocol this application cannot use')
    await expect(resolveNetworkRoute({ mode: 'system' }, new URL('https://remote.example')))
      .rejects.toThrow('unavailable')
  })
})
