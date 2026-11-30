import { createServer, type Server, type Socket } from 'node:net'
import { createServer as createHttpServer } from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
import { createSelectedFetch } from '../src/selected-fetch.ts'

const servers: Server[] = []
const sockets = new Set<Socket>()
afterEach(async () => {
  for (const socket of sockets) socket.destroy()
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => server.close(() => resolve()))))
})

describe('selected fetch', () => {
  it('uses the selected proxy for an HTTP model endpoint outside loopback', async () => {
    let tunnel = ''
    const proxy = createServer((socket) => {
      sockets.add(socket)
      socket.once('close', () => sockets.delete(socket))
      let connected = false
      socket.on('data', (chunk) => {
        const request = chunk.toString()
        if (!connected) {
          tunnel = request
          if (request.startsWith('GET ')) {
            socket.end('HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\n[]')
            return
          }
          connected = true
          socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        } else if (request.includes('GET /v1/models')) {
          socket.end('HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\n[]')
        }
      })
    })
    servers.push(proxy)
    await new Promise<void>(resolve => proxy.listen(0, '127.0.0.1', resolve))
    const address = proxy.address()
    if (address === null || typeof address === 'string') throw new Error('No test proxy port')

    await using transport = createSelectedFetch({ mode: 'proxy', url: `http://127.0.0.1:${address.port}` })
    const response = await transport.fetch(new Request('http://model.example/v1/models'))
    expect(await response.json()).toEqual([])
    expect(tunnel).toMatch(/(?:CONNECT model\.example:80|GET http:\/\/model\.example\/v1\/models) HTTP\/1\.1/)
  })

  it('connects directly to a local model even when this operation selects a proxy', async () => {
    const local = createHttpServer((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'application/json' })
      response.end('{"models":[]}')
    })
    servers.push(local)
    await new Promise<void>(resolve => local.listen(0, '127.0.0.1', resolve))
    const address = local.address()
    if (address === null || typeof address === 'string') throw new Error('No local model port')
    await using transport = createSelectedFetch({ mode: 'proxy', url: 'http://127.0.0.1:1' })
    const response = await transport.fetch(`http://127.0.0.1:${address.port}/v1/models`)
    expect(await response.json()).toEqual({ models: [] })
  })
})
