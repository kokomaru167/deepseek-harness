import { createServer, connect, type Server, type Socket } from 'node:net'
import { request as httpRequest } from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
import { createChildNetworkRoute } from '../src/child-route.ts'

const servers: Server[] = []
afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => server.close(() => resolve()))))
})

async function listen(server: Server): Promise<number> {
  servers.push(server)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('No test port')
  return address.port
}

async function exchange(port: number, payload: string): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const socket = connect(port, '127.0.0.1', () => socket.write(payload))
    let answer = ''
    socket.on('data', (chunk) => {
      answer += chunk.toString()
      if (answer.includes('200 Connection Established') && !answer.includes('pong')) socket.write('ping')
      if (answer.includes('pong') || answer.includes('502')) { socket.end(); resolve(answer) }
    })
    socket.once('error', reject)
  })
}

describe('child network route', () => {
  it('clears inherited proxies for direct operations and isolates a manual proxy', async () => {
    await using direct = await createChildNetworkRoute({ mode: 'direct' })
    await using proxy = await createChildNetworkRoute({ mode: 'proxy', url: 'http://127.0.0.1:7890' })
    const slot = Number(process.env.GIT_CONFIG_COUNT ?? 0)
    expect(direct.env['HTTPS_PROXY']).toBe('')
    expect(direct.env['NO_PROXY']).toBe('*')
    expect(direct.env[`GIT_CONFIG_VALUE_${slot}`]).toBe('')
    expect(proxy.env['HTTPS_PROXY']).toBe('http://127.0.0.1:7890')
    expect(proxy.env[`GIT_CONFIG_VALUE_${slot}`]).toBe('http://127.0.0.1:7890')
  })

  it('preserves existing Git command-line configuration while appending the route', async () => {
    const previous = process.env.GIT_CONFIG_COUNT
    process.env.GIT_CONFIG_COUNT = '1'
    try {
      await using route = await createChildNetworkRoute({ mode: 'direct' })
      expect(route.env['GIT_CONFIG_COUNT']).toBe('2')
      expect(route.env['GIT_CONFIG_KEY_1']).toBe('http.proxy')
      expect(route.env['GIT_CONFIG_VALUE_1']).toBe('')
    } finally {
      if (previous === undefined) delete process.env.GIT_CONFIG_COUNT
      else process.env.GIT_CONFIG_COUNT = previous
    }
  })

  it('resolves a CONNECT destination through the system proxy independently of the child', async () => {
    let requested = ''
    const upstreamPort = await listen(createServer((socket: Socket) => {
      let established = false
      socket.on('data', (chunk) => {
        const text = chunk.toString()
        if (!established) {
          expect(text).toContain('CONNECT remote.example:443 HTTP/1.1')
          established = true
          socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        } else if (text === 'ping') socket.write('pong')
      })
    }))
    await using route = await createChildNetworkRoute({ mode: 'system' }, async (url) => {
      requested = url.href
      return `PROXY 127.0.0.1:${upstreamPort}`
    })
    const relayPort = Number(new URL(route.env['HTTPS_PROXY'] as string).port)
    const first = await exchange(relayPort, 'CONNECT remote.example:443 HTTP/1.1\r\nHost: remote.example:443\r\n\r\n')
    expect(first).toContain('200 Connection Established')
    expect(requested).toBe('https://remote.example/')
  })

  it('routes an HTTP registry request through the resolved upstream', async () => {
    let upstreamRequest = ''
    const upstreamPort = await listen(createServer((socket) => {
      socket.once('data', (chunk) => {
        upstreamRequest = chunk.toString()
        socket.end('HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nOK')
      })
    }))
    await using route = await createChildNetworkRoute({ mode: 'system' }, async () => `PROXY 127.0.0.1:${upstreamPort}`)
    const relayPort = Number(new URL(route.env['HTTP_PROXY'] as string).port)
    const body = await new Promise<string>((resolve, reject) => {
      const outgoing = httpRequest({ hostname: '127.0.0.1', port: relayPort,
        path: 'http://registry.example/package', headers: { host: 'registry.example' } }, (response) => {
        let data = ''
        response.on('data', (chunk) => { data += String(chunk) })
        response.on('end', () => resolve(data))
      })
      outgoing.once('error', reject)
      outgoing.end()
    })
    expect(body).toBe('OK')
    expect(upstreamRequest).toContain('GET http://registry.example/package HTTP/1.1')
  })
})
