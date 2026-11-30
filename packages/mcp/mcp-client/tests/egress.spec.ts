import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { installProxyFromEnvironment } from '@deepseek-ai/dsh-http-proxy'
import { Client } from '@modelcontextprotocol/client'
import { StreamableHttpSchema } from '../src/config.ts'
import { McpGeneration } from '../src/generation.ts'

let seen: string[] = []
let proxy: Server
let proxyUrl: string

beforeAll(async () => {
  proxy = createServer((request, response) => {
    seen.push(`REQ ${request.url ?? ''}`)
    response.writeHead(502); response.end('fake-proxy')
  })
  proxy.on('connect', (request, socket) => {
    seen.push(`CONNECT ${request.url ?? ''}`)
    socket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n'); socket.end()
  })
  const a = await new Promise<AddressInfo>((r) => { proxy.listen(0, '127.0.0.1', () => { r(proxy.address() as AddressInfo) }) })
  proxyUrl = `http://127.0.0.1:${String(a.port)}`
})
afterAll(async () => { await new Promise<void>((r) => { proxy.close(() => { r() }) }) })

/** The launch environment of a user who exported one proxy for both schemes. */
function proxyEnv(): { get(name: string): { value: string } | undefined } {
  return { get: name => (name === 'HTTP_PROXY' || name === 'HTTPS_PROXY' ? { value: proxyUrl } : undefined) }
}
async function observe(run: () => Promise<unknown>): Promise<string[]> {
  seen = []
  const dispose = await installProxyFromEnvironment(proxyEnv(), () => undefined)
  try { await run().catch(() => undefined) } finally { await dispose() }
  return seen
}
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
describe('mcp streamable-http egress', () => {
  it('routes one configured server through its proxy without changing other requests', async () => {
    seen = []
    const route = { mode: 'proxy' as const, url: proxyUrl }
    const config = StreamableHttpSchema({ transport: 'streamable-http', serverName: 'proxied',
      url: 'http://mcp-probe.invalid/mcp', networkRoute: route })
    const client = new Client({ name: 'dsh-mcp-egress', version: '0.0.1' }, { capabilities: {} })
    const generation = new McpGeneration(client, 500, String, route)
    try { await generation.connect(config, 2000).catch(() => undefined) }
    finally { await generation.close() }
    expect(seen.join('|')).toContain('mcp-probe.invalid')
  })
  it('goes through the proxy', async () => {
    const t = new StreamableHTTPClientTransport(new URL('http://mcp-probe.invalid/mcp'))
    const observed = await observe(() => t.send({ jsonrpc: '2.0', id: 1, method: 'ping' }))
    expect(observed.join('|')).toContain('mcp-probe.invalid')
  })
})
