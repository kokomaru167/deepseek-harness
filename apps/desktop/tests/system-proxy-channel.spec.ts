import { expect, it, vi } from 'vitest'
import { systemProxyChannel } from '../src/system-proxy-channel.ts'
import type { DesktopHostChild } from '../src/host-process.ts'

it('resolves each Host URL through Electron and returns the paired result', async () => {
  const send = vi.fn(() => true)
  const child: DesktopHostChild = { connected: true, send, kill: () => true }
  const resolve = vi.fn(async (url: string) => url.includes('models') ? 'DIRECT' : 'PROXY proxy.example:8080')
  const receive = systemProxyChannel(resolve).attach(child, { fail: vi.fn(), stopping: () => false })
  expect(receive({ type: 'system-proxy-resolve', requestId: 2, url: 'https://models.example/v1' })).toBe(true)
  expect(receive({ type: 'system-proxy-resolve', requestId: 3, url: 'https://registry.example/plugin' })).toBe(true)
  await vi.waitFor(() => { expect(send).toHaveBeenCalledTimes(2) })
  expect(send).toHaveBeenCalledWith({ type: 'system-proxy-result', requestId: 2, route: 'DIRECT' })
  expect(send).toHaveBeenCalledWith({ type: 'system-proxy-result', requestId: 3, route: 'PROXY proxy.example:8080' })
})

it('rejects invalid destinations without asking Electron', async () => {
  const send = vi.fn(() => true)
  const child: DesktopHostChild = { connected: true, send, kill: () => true }
  const resolve = vi.fn(async () => 'DIRECT')
  const receive = systemProxyChannel(resolve).attach(child, { fail: vi.fn(), stopping: () => false })
  expect(receive({ type: 'system-proxy-resolve', requestId: 4, url: 'file:///secret' })).toBe(true)
  await vi.waitFor(() => { expect(send).toHaveBeenCalledOnce() })
  expect(resolve).not.toHaveBeenCalled()
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: 'system-proxy-result', requestId: 4, error: expect.any(String) }))
})
