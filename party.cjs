'use strict'
// This relay never contacts an external service. Both screens talk to this process.
const http = require('node:http')
const { networkInterfaces } = require('node:os')
const { randomBytes, randomInt } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { isIPv4 } = require('node:net')

const bind = process.env.HOST === '127.0.0.1' ? '127.0.0.1' : '0.0.0.0'
const port = Number(process.env.PORT ?? 47321)
const room = String(randomInt(100000, 1000000))
const route = '/join/' + room
const cookie = 'sail_' + room
const page = readFileSync(join(__dirname, 'src', 'audience.html'))
const cooldown = 3000
const hosts = new Set()
const viewers = new Map()
const buckets = new Map()
let playing = false
let audienceURL = ''

function isPrivate(ip) {
  return isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)
}
function lanAddresses() {
  return Object.entries(networkInterfaces())
    .flatMap(([name, ips]) =>
      ips
        .filter((ip) => !ip.internal && isPrivate(ip.address))
        .map(({ address }) => ({
          address,
          virtual: /vEthernet|WSL|Virtual|VPN|Docker|VMware|Tailscale|tun/i.test(name),
        })),
    )
    .sort((a, b) => Number(a.virtual) - Number(b.virtual))
    .map((item) => item.address)
}
function allow(key, limit, ms) {
  const now = Date.now()
  let bucket = buckets.get(key)
  if (!bucket || now >= bucket.end) {
    bucket = { count: 0, end: now + ms }
    buckets.set(key, bucket)
  }
  return ++bucket.count <= limit
}
function reply(res, code, body = '', content = 'text/plain') {
  res.writeHead(code, { 'Content-Type': content + '; charset=utf-8' })
  res.end(body)
}
function json(res, status, msg) {
  reply(res, status, JSON.stringify(msg), 'application/json')
}
function emit(res, data) {
  if (res.writableLength > 65536) return res.destroy()
  res.write('data: ' + JSON.stringify(data) + '\n\n')
}
function updateHost() {
  const count = [...viewers.values()].filter((v) => v.feeds.size).length
  for (const host of hosts) emit(host, { type: 'room', url: audienceURL, count })
}
function state() {
  return { connected: hosts.size > 0, playing, cooldown }
}
function updateAudience() {
  const snapshot = state()
  for (const viewer of viewers.values()) for (const feed of viewer.feeds) emit(feed, snapshot)
}
function subscribe(res, feeds, onClose) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' })
  res.write('retry: 2000\n\n')
  feeds.add(res)
  res.once('close', () => {
    feeds.delete(res)
    onClose()
  })
}
function serveAudience(req, res, ip, viewer) {
  if (!viewer) {
    if (viewers.size >= 600 || !allow('join:' + ip, 20, 60000)) return reply(res, 429, '请稍后重试')
    const token = randomBytes(16).toString('hex')
    viewers.set(token, {
      ip,
      id: randomBytes(5).toString('hex'),
      feeds: new Set(),
      next: 0,
      idle: Date.now(),
    })
    res.setHeader('Set-Cookie', cookie + '=' + token + '; Path=' + route + '; HttpOnly; SameSite=Strict')
  }
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  )
  reply(res, 200, page, 'text/html')
}
async function handle(req, res) {
  const { method, url, headers, socket } = req
  const ip = socket.remoteAddress
  const local = socket.localAddress
  const loopback = ip === '127.0.0.1' && local === '127.0.0.1'
  const expectedHost = local + (socket.localPort === 80 ? '' : ':' + socket.localPort)
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('X-Frame-Options', 'DENY')
  if (!loopback && !(isPrivate(ip) && isPrivate(local))) return reply(res, 403)
  // Only literal interface addresses are valid. Never trust X-Forwarded-For.
  if (headers.host !== expectedHost) return reply(res, 403)
  if ((headers.origin || method === 'POST') && headers.origin !== 'http://' + expectedHost)
    return reply(res, 403)
  if (headers['sec-fetch-site'] && !['same-origin', 'none'].includes(headers['sec-fetch-site']))
    return reply(res, 403)
  if (!allow(ip, 120, 10000)) return reply(res, 429, '请稍后重试')
  // Only page requests accept the language override. Keep event and API URLs exact.
  const pagePath = url.replace(/\?lang=(?:en|zh)$/, '')
  if (loopback && method === 'GET' && pagePath === '/portrait') {
    return reply(res, 200, readFileSync(join(__dirname, '竖屏模式.html')), 'text/html')
  }
  if (loopback && method === 'GET' && pagePath === '/') {
    res.setHeader('X-Frame-Options', 'SAMEORIGIN')
    let game
    try {
      game = readFileSync(join(__dirname, 'index.html'))
    } catch {
      return reply(res, 503, '未找到游戏文件 index.html，请用完整游戏目录启动。')
    }
    return reply(res, 200, game, 'text/html')
  }
  if (loopback && method === 'GET' && url === '/events') {
    if (hosts.size >= 8) return reply(res, 429)
    subscribe(res, hosts, () => {
      if (!hosts.size) playing = false
      updateAudience()
    })
    updateHost()
    return updateAudience()
  }
  const item = (headers.cookie || '').split(/;\s*/).find((x) => x.startsWith(cookie + '='))
  let viewer = item && viewers.get(item.slice(cookie.length + 1))
  if (viewer && viewer.ip !== ip) viewer = undefined
  if (method === 'GET' && pagePath === route) return serveAudience(req, res, ip, viewer)
  if (method === 'GET' && url === route + '/watch' && viewer) {
    if (viewer.feeds.size >= 5) return reply(res, 429)
    subscribe(res, viewer.feeds, () => {
      viewer.idle = Date.now()
      updateHost()
    })
    emit(res, state())
    return updateHost()
  }
  const hostPost = loopback && url === '/state'
  const castPost = url === route + '/cast' && viewer && viewer.feeds.size
  if (method !== 'POST' || !(hostPost || castPost)) return reply(res, 404, '请使用本场完整的观众链接')
  if (!/^application\/json(?:;|$)/i.test(headers['content-type'] || '')) return reply(res, 415)
  const size = Number(headers['content-length'])
  if (!Number.isInteger(size) || size < 1 || size > 512) return reply(res, 413)
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  let data
  try {
    data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return reply(res, 400)
  }
  if (hostPost) {
    if (typeof data?.playing !== 'boolean') return reply(res, 400)
    playing = data.playing && hosts.size > 0
    updateAudience()
    return json(res, 200, state())
  }
  const cmd = data?.cmd
  const name = typeof data?.name === 'string' ? data.name.normalize('NFKC').trim() : ''
  if (!Number.isInteger(cmd) || cmd < 1 || cmd > 4 || !/^[\p{L}\p{N}_. -]{1,10}$/u.test(name)) {
    return json(res, 400, { error: '昵称限 1 到 10 个中英文、数字或简单符号' })
  }
  if (!playing || !hosts.size) return json(res, 409, { error: '等船长开船后再发吧' })
  const now = Date.now()
  if (viewer.next > now) return json(res, 429, { retry: viewer.next - now })
  if (!allow('cast:' + ip, 8, 3000) || !allow('all', 12, 1000)) return json(res, 429, { retry: 1000 })
  viewer.next = now + cooldown
  for (const host of hosts) emit(host, { type: 'cast', id: viewer.id, name, cmd })
  json(res, 200, { cooldown })
}
setInterval(() => {
  const now = Date.now()
  for (const [key, bucket] of buckets) if (bucket.end < now) buckets.delete(key)
  for (const [key, viewer] of viewers) {
    if (!viewer.feeds.size && viewer.idle < now - 7200000) viewers.delete(key)
    for (const feed of viewer.feeds) feed.write(': pulse\n\n')
  }
  for (const host of hosts) host.write(': pulse\n\n')
}, 15000).unref()

const server = http.createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
  handle(req, res).catch(() => {
    if (!res.headersSent) reply(res, 400)
    else res.destroy()
  })
})
server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE' ? '端口已占用，请先关闭上一个联机窗口。' : '联机启动失败，请检查网络设置。',
  )
  process.exitCode = 1
})
server.listen(port, bind, () => {
  const n = server.address().port
  const ips = bind === '127.0.0.1' ? [] : lanAddresses()
  const path = n === 80 ? '' : ':' + n
  const links = (ips.length ? ips : ['127.0.0.1']).map((ip) => 'http://' + ip + path + route)
  audienceURL = links[0]
  console.log('\n  喵喵捞星号  ·  联机试玩\n')
  console.log('  船长在本机浏览器打开  http://127.0.0.1' + path + '/')
  console.log('  船长竖屏模式（可选）    http://127.0.0.1' + path + '/portrait')
  if (!ips.length) console.log('  仅本机试玩可用。手机加入需要电脑连接局域网并重启服务。')
  for (const link of links) console.log('  观众加入  ' + link)
  console.log('\n  只在可信局域网中使用，请勿公开房间链接。按 Ctrl+C 结束本场。\n')
})
