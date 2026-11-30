import { describe, expect, it } from 'vitest'
import { desktopSystemProxy } from '../src/system-proxy.ts'

describe('Desktop system proxy IPC', () => {
  it('pairs concurrent URL resolutions and rejects pending work on disconnect', async () => {
    const sent: { requestId: number; url: string }[] = []
    const channel = {
      connected: true,
      send(message: { requestId: number; url: string }, callback: (error: Error | null) => void) {
        sent.push(message)
        callback(null)
      },
    } as NodeJS.Process
    const proxy = desktopSystemProxy(channel)
    const first = proxy.resolve(new URL('https://models.example/v1'))
    const second = proxy.resolve(new URL('https://registry.example/plugin'))
    expect(sent.map(request => request.url)).toEqual([
      'https://models.example/v1', 'https://registry.example/plugin',
    ])
    expect(proxy.receive({ type: 'system-proxy-result', requestId: sent[1]?.requestId, route: 'DIRECT' })).toBe(true)
    expect(await second).toBe('DIRECT')
    proxy.dispose()
    await expect(first).rejects.toThrow('connection closed')
  })
})
