import {
  Voyage,
  GOAL,
  BOOST,
  RACE_TIME,
  RACE_REWARD,
  MAGNET_TIME,
  EDDY_REWARD,
  clamp,
  commands as originalCommands,
  ranks,
  routes,
} from './game.js'
import { drawChart } from './chart.js'
import { Ocean } from './world.js'
import { icon, logo } from './art.js'
import { Chimes } from './sound.js'
import QR from 'qrcode-generator'

const $ = (id) => document.getElementById(id)
const chosenLanguage = new URLSearchParams(location.search).get('lang')
const en = chosenLanguage === 'en' || (chosenLanguage !== 'zh' && /^en\b/i.test(navigator.language))
const commands = en ? ['', 'Stars', 'Shark', 'Shield', 'Swirl'] : originalCommands
if (en) {
  document.documentElement.lang = 'en'
  document.title = 'Star Tug'
  $('start').lastChild.textContent = 'Set sail'
  document.querySelector('#home p').textContent = 'Tow stars to the lighthouse!'
  document.querySelector('.mission').textContent = '90 seconds · Goal: 30 stars'
  document.querySelector('.keys').innerHTML = '<kbd>WASD</kbd> or arrows to steer · <kbd>Space</kbd> to dash'
  document.querySelector('.touch').textContent = 'Drag to steer. Tap the bolt to dash.'
  document.querySelector('.pad-title').textContent = 'Crowd moves'
  document.querySelector('#dash b').textContent = 'Dash'
  document.querySelector('#dash small').textContent = 'Space'
  document.querySelector('#join span').textContent = 'Invite'
  document.querySelector('#docktag span').textContent = 'Dock'
  $('error').textContent = 'Could not load the sea. Enable hardware acceleration in Chrome or Edge and reopen.'
  const names = {
    sea: 'Drag to steer the boat', dash: 'Dash (Space)', pause: 'Pause (Esc)', sound: 'Mute',
    close: 'Close', join: 'Invite viewers', help: 'How to play',
    map: 'White arrow: boat, yellow: dock, pink: rings, red: sharks',
  }
  for (const [id, name] of Object.entries(names)) $(id).setAttribute('aria-label', name)
}
const show = (id, yes) => {
  $(id).hidden = !yes
}
const label = (id, value) => {
  if ($(id).textContent !== String(value)) $(id).textContent = value
}
const xy = (el, x, y) => {
  el.style.left = Math.round(x) + 'px'
  el.style.top = Math.round(y) + 'px'
}
const cmdIcons = ['', 'star', 'shark', 'shield', 'swirl']
const msg = en ? ['', 'Star shower!', 'Shark! Protect your chain.', 'Shield up for 6 seconds!', 'Whirlpool!']
  : ['', '星雨落下！', '鲨鱼出没！', '护盾开启', '小心漩涡！']
const audio = new Chimes()
const webPlay = location.protocol === 'https:'
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
let world,
  g,
  mode = 'menu',
  panel = '',
  room = null,
  stream = null,
  ready = false,
  best = 0,
  wasBest = false
let time = 0,
  prev = 0,
  slow = 0,
  tipUntil = 0,
  readyUntil = 0,
  flash = '',
  cargoKey = '',
  sendingState = false,
  lastState = null
let dragging = null,
  point = null,
  stick = { x: 0, z: 0 }
const keys = new Set()
const playing = () => mode === 'play' && !panel
function readRecord() {
  try {
    const score = Number(localStorage.getItem('star-tug-record-1'))
    if (Number.isSafeInteger(score) && score > best) best = score
  } catch {}
}
readRecord()
function resetInput() {
  keys.clear()
  dragging = null
  point = null
  stick = { x: 0, z: 0 }
  show('stick', false)
}
function switchMode(m) {
  mode = m
  panel = ''
  document.body.dataset.mode = m
  show('home', m === 'menu')
  show('hints', m === 'menu')
  show('record', best > 0)
  label('record', en ? 'Best: ' + best + ' stars' : '最高纪录 ' + best + ' 星')
  show('hud', m === 'play')
  show('pause', m === 'play')
  show('veil', false)
  $('fx').replaceChildren()
  $('log').replaceChildren()
  $('game').querySelector('nav').hidden = m === 'end'
  resetInput()
  sync()
}
function start() {
  document.activeElement.blur()
  audio.init()
  g = new Voyage(Date.now(), onEvent)
  audio.step = audio.next = 0
  tipUntil = 0
  readyUntil = 0
  flash = ''
  cargoKey = ''
  prev = performance.now()
  world.parts.length = 0
  world.center = { x: 0, z: 2.6 }
  world.shake = 0
  switchMode('play')
  audio.signal('start')
}
function home() {
  switchMode('menu')
}
function menuButton(text, fn, primary = false) {
  const b = document.createElement('button')
  b.className = primary ? 'primary' : 'secondary'
  b.textContent = text
  b.onclick = fn
  $('actions').append(b)
}
function help() {
  if (en) return [
    ['star', 'Steer with WASD, arrows or a drag. Tow 30 stars into the lighthouse ring in 90 seconds.'],
    ['goal', 'Dock to score. Every four stars earn a bonus star. Double points in the final 15 seconds.'],
    ['ring', 'Start at a pink ring, then follow the arrow through two more in ' + RACE_TIME + ' seconds.'],
    ['shark', 'Sharks bite off your star chain. Dash into one with Space or the bolt to release 3 stars.'],
    ['shield', 'Shield protects you for 6 seconds. Try Stars, Shark, Shield and Swirl with keys 1–4.'],
  ].map(([k, v]) => '<p class="left">' + icon(k) + v + '</p>').join('')
  return [
    ['star', '驾驶小船靠近星星，把星链拖进灯塔前的光圈。90 秒内拿到 30 星就达标，再冲 60、100、150 星。'],
    ['goal', '每趟多拖 4 颗就奖励 1 星。最后 15 秒回港得分翻倍，时间到还在海上的星星不计分。'],
    [
      'ring',
      `从海图上的粉环出发，跟箭头在 ${RACE_TIME} 秒内再穿两环。每过一环刷新冲刺，每条航线限赢一次，超时可重试。`,
    ],
    [
      'magnet',
      `跑完航线，船尾多 ${RACE_REWARD} 颗星，接下来 ${MAGNET_TIME} 秒自动吸星。白箭头是你，黄点是港口，红点是鲨鱼。`,
    ],
    ['shark', `按空格或点闪电冲刺，撞飞鲨鱼掉 3 颗星，冲破漩涡中心掉 ${EDDY_REWARD} 颗星。`],
    [
      'shield',
      webPlay
        ? '方向键、WASD 或拖动驾驶。点击左下角按钮，或按 1 到 4 体验星雨、鲨鱼、护盾和漩涡。'
        : '方向键、WASD 或拖动驾驶。按 1 到 4 体验观众出招，也能邀请同一局域网的朋友。',
    ],
  ]
    .map(([k, v]) => '<p class="left">' + icon(k) + v + '</p>')
    .join('')
}
function qrCode(url) {
  const qr = QR(0, 'M')
  qr.addData(url)
  qr.make()
  return '<div id="qr">' + qr.createSvgTag({ cellSize: 5, scalable: true }) + '</div>'
}
function party() {
  if (webPlay) {
    // Both layouts run the same game. Share the wrapper for a 9:16 session.
    const portrait = window.frameElement?.hasAttribute('data-portrait')
    const url = new URL(portrait ? 'portrait.html' : './', location.href).href
    const release = 'v' + document.querySelector('meta[name="version"]').content
    const download = `https://github.com/wind127/star-tug/releases/download/${release}/star-tug-${release}.zip`
    if (en) return '<p>Scan to play on another phone. Tap Set sail. Scores are separate.</p>' + qrCode(url) +
      '<p>For shared play, run the local server from source on your computer. The earlier download is in Chinese.</p>'
    return (
      `<p>手机扫码打开${portrait ? '竖屏版' : '网页版'} ${release}，点「出发捞星」就能玩。</p>` +
      qrCode(url) +
      `<p>网页版各自计分。想让朋友在同一局里出招，可以在电脑上<a href="${download}" target="_blank" rel="noopener noreferrer">下载局域网版</a>。</p>`
    )
  }
  if (en && (!ready || !room))
    return '<p>Use Node.js 20+ to run <b>node party.cjs</b>. Open the captain URL on the same computer and select Invite. Viewers on the same Wi-Fi can scan the code.</p><p>Playing solo? Try keys 1–4.</p>'
  if (!ready || !room)
    return '<p>双击游戏目录里的 <b>联机试玩.cmd</b>，在电脑浏览器打开窗口里显示的船长网址。</p><p>再点「邀请观众」，同一 Wi-Fi 下的朋友就能扫码出招。需要电脑已安装 Node.js 20 或更高版本。</p><p>单机时也可以用数字键 1 到 4 体验全部互动。</p>'
  const local = room.url.startsWith('http://127.0.0.1:')
  if (en) return (local ? '<p>Local test only. Join Wi-Fi and restart the server to invite viewers.</p>' :
    '<p>Scan on the same Wi-Fi. Send one move every 3 seconds.</p>' + qrCode(room.url)) +
    '<span id="address"></span><p id="online"></p>'
  return (
    (local
      ? '<p>当前仅可本机测试，连接局域网后重启联机服务即可扫码。</p>'
      : '<p>同一 Wi-Fi 的观众用手机扫码加入。每 3 秒可以出招一次。</p>' + qrCode(room.url)) +
    '<span id="address"></span><p id="online"></p>'
  )
}
function summary() {
  const passed = g.score >= GOAL
  if (en) return '<strong>' + icon('star') + g.score + ' stars</strong><p>' +
    (passed ? (wasBest ? 'New personal best!' : 'Goal reached!') : 'Dock earlier to bank your stars.') +
    '</p><div class="stats"><span>Trips<b>' + g.trips + '</b></span><span>Longest chain<b>' + g.bestTow +
    '</b></span><span>Sharks hit<b>' + g.saves + '</b></span><span>Routes<b>' +
    g.cleared.size + '/' + routes.length + '</b></span></div><p>Best: ' + best + ' stars</p>'
  const text = passed
    ? ranks[g.rank] + '！' + (wasBest ? '刷新了这台设备的最高纪录。' : '再来一局，试试拖更长的星链。')
    : '还差 ' + (GOAL - g.score) + ' 星。' + (g.tow.length ? '下次记得提前返航！' : '冲刺可以撞开鲨鱼。')
  return (
    '<strong>' +
    icon('star') +
    g.score +
    ' 星</strong><p>' +
    text +
    '</p><div class="stats"><span>回港次数<b>' +
    g.trips +
    '</b></span><span>最长星链<b>' +
    g.bestTow +
    '</b></span><span>撞飞鲨鱼<b>' +
    g.saves +
    '</b></span><span>跑完航线<b>' +
    g.cleared.size +
    '/' +
    routes.length +
    '</b></span></div><p>最高纪录 ' +
    best +
    ' 星</p>'
  )
}
function pauseInfo() {
  if (en) return `<p>${g.score} stars banked, ${g.tow.length} in tow. Dock now for ${g.value} stars.</p><p>Routes: ${g.cleared.size} / ${routes.length}</p>`
  const next = g.race
    ? '跟着箭头穿过下一环！'
    : g.cleared.size < routes.length
      ? '驶入粉环开始挑战。'
      : '全部完成！'
  return (
    `<p>已入账 ${g.score} 星，船后还拖着 ${g.tow.length} 颗。<br>现在回港能拿 ${g.value} 星。</p>` +
    `<p>已跑完 ${g.cleared.size} / ${routes.length} 条航线。${next}</p>`
  )
}
function modal(kind) {
  resetInput()
  panel = kind
  show('veil', true)
  sync()
  const titles = en ? { help: 'How to play', pause: 'Paused', join: webPlay ? 'Share game' : 'Invite viewers',
    end: g.score >= GOAL ? 'Goal reached!' : 'Time’s up' } : {
    help: '怎么玩',
    pause: '靠岸歇一会',
    join: webPlay ? '分享游戏' : '邀请观众',
    end: g.score >= GOAL ? '满载而归！' : '航行结束',
  }
  label('caption', titles[kind])
  show('close', kind !== 'end')
  $('actions').replaceChildren()
  const content = { help, join: party, pause: pauseInfo, end: summary }
  $('content').innerHTML = content[kind]()
  if ($('address')) {
    label('address', room.url)
    label('online', en ? 'Viewers: ' + room.count : '已上船 ' + room.count + ' 人')
  }
  if (kind === 'end' || kind === 'pause') {
    menuButton(en ? 'Home' : '回到首页', home)
    if (kind === 'pause') menuButton(en ? 'Help' : '怎么玩', () => modal('help'))
    menuButton(kind === 'end' ? (en ? 'Again' : '再玩一局') : (en ? 'Resume' : '继续航行'), kind === 'end' ? start : close, true)
  } else menuButton(mode === 'play' ? (en ? 'Resume' : '继续航行') : (en ? 'Got it' : '知道了'), close, true)
  $('card').scrollTop = 0
  $('actions').lastChild.focus({ preventScroll: true })
}
function close() {
  if (mode === 'end') return
  panel = ''
  show('veil', false)
  document.activeElement.blur()
  prev = performance.now()
  sync()
}
async function sync() {
  const on = playing()
  if (!ready || sendingState || on === lastState) return
  sendingState = true
  lastState = on
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5000)
  try {
    const response = await fetch('/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playing: on }),
      signal: controller.signal,
    })
    if (!response.ok) throw Error()
  } catch {
    lastState = null
    if (ready) setTimeout(sync, 1200)
    return
  } finally {
    clearTimeout(timeout)
    sendingState = false
  }
  // Publish only the latest transition after the relay has applied this one.
  sync()
}
function connect() {
  if (location.protocol !== 'http:' || location.hostname !== '127.0.0.1') return
  stream = new EventSource('/events')
  stream.onmessage = (e) => {
    const data = JSON.parse(e.data)
    if (data.type === 'room') {
      if (!ready) lastState = null
      room = data
      ready = true
      sync()
      $('join').classList.add('linked')
      $('join').dataset.viewers = room.count
      $('join').querySelector('span').textContent = (en ? 'Crew ' : '观众 ') + room.count
      if (panel === 'join') {
        if (!$('address') || $('address').textContent !== room.url) modal('join')
        else {
          label('online', en ? 'Viewers: ' + room.count : '已上船 ' + room.count + ' 人')
          label('address', room.url)
        }
      }
    } else if (data.type === 'cast' && playing()) g.cast(data.cmd, data.name)
  }
  stream.onerror = () => {
    ready = false
    lastState = null
    $('join').classList.remove('linked')
    $('join').querySelector('span').textContent = en ? 'Invite' : '邀请观众'
    if (panel === 'join') modal('join')
  }
}
function announce(s, d = 2.1) {
  tipUntil = g.time + d
  flash = s
}
function recordCast(n, name) {
  const item = document.createElement('div')
  item.className = n % 2 ? '' : 'bad'
  item.innerHTML = icon(cmdIcons[n]) + '<span></span><b>' + commands[n] + '</b>'
  item.querySelector('span').textContent = name || (en ? 'At sea' : '海上事件')
  $('log').append(item)
  while ($('log').children.length > 3) $('log').firstChild.remove()
  item.dataset.time = g.time + 3.25
  const btn = $('buttons').children[n - 1]
  btn.classList.remove('hit')
  void btn.offsetWidth
  btn.classList.add('hit')
}
function pop(s, x, z, bad = false) {
  const pt = world.project(x, z, 2.4)
  const el = document.createElement('div')
  el.className = 'pop' + (bad ? ' bad' : '')
  el.textContent = s
  xy(el, clamp(pt.x, 75, innerWidth - 75), clamp(pt.y, 86, innerHeight - 80))
  $('fx').append(el)
  setTimeout(() => el.remove(), 1200)
}
function onEvent({ type, x, z, n, extra }) {
  audio.signal(type, n)
  switch (type) {
    case 'cast':
      recordCast(n, extra)
      announce(msg[n], 1.6)
      if (n === 3) world.burst(x, z, 24, 0x4cfffd)
      break
    case 'pickup':
      world.burst(x, z, 10, 0xffdf2a, 0.68)
      if (n % 4 === 0 && !g.magnet) pop('连拖奖励 +1', x, z)
      break
    case 'bank':
      world.burst(x, z, 58, 0xffe429, 1.23)
      pop('入港 +' + n + ' 星', x, z)
      if (extra >= 4) announce(extra + ' 颗连拖，入账 ' + n + ' 星！', 1.75)
      break
    case 'parry':
      world.burst(x, z, 35, 0x9deaff)
      pop('撞飞！掉落 3 星', x, z)
      break
    case 'breakEddy':
      world.burst(x, z, 44, 0xc597ff)
      pop('冲破漩涡！掉落 ' + n + ' 星', x, z)
      break
    case 'ring':
      world.burst(x, z, 27, 0xff5285)
      readyUntil = g.time + 1.2
      break
    case 'finish':
      world.burst(x, z, 62, 0xffcc31, 1.3)
      readyUntil = g.time + 1.2
      announce(`穿环成功！拖上 ${n} 颗星，吸星 ${MAGNET_TIME} 秒`, 2.6)
      break
    case 'timeout':
      announce('穿环超时，再进粉环就能重试')
      break
    case 'bite':
      if (!reduced) world.shake = 0.54
      world.burst(x, z, 20, 0xff834f)
      pop('散落 ' + n + ' 颗', x, z, true)
      break
    case 'miss':
      pop('差点咬到！', x, z, true)
      break
    case 'block':
      pop('挡住了！', x, z)
      break
    case 'dash':
      world.burst(x, z, 14, 0x7bf6ff, 0.75)
      break
    case 'goal':
      announce('晋级' + ranks[n] + '！' + (n < 4 ? '下个目标 ' + g.target + ' 星' : '冲击新纪录！'), 3)
      world.burst(x, z, 68, 0xff7745, 1.5)
      break
    case 'double':
      announce('最后 15 秒，进港翻倍！', 3)
      break
    case 'end':
      // Another tab may have finished a better run while this one was at sea.
      readRecord()
      wasBest = g.score > best
      best = Math.max(best, g.score)
      try {
        localStorage.setItem('star-tug-record-1', String(best))
      } catch {}
      switchMode('end')
      modal('end')
  }
}
function navigation() {
  drawChart($('map'), g)
  label('cleared', g.cleared.size + '/' + routes.length)
  const race = g.race
  show('race', !!race)
  show('tip', !race)
  if (!race) return
  const path = routes[race.route]
  const target = path[race.next]
  const angle = Math.atan2((target.z - g.boat.z) * Math.sin(world.angle), target.x - g.boat.x)
  $('bearing').style.transform = 'rotate(' + angle + 'rad)'
  label('leg', '穿环 ' + race.next + '/' + path.length)
  label('countdown', (Math.ceil(race.left * 10) / 10).toFixed(1) + 's')
  $('race').classList.toggle('urgent', race.left < 3)
}
function update() {
  navigation()
  const left = Math.ceil(g.left)
  $('progress').classList.toggle('long', g.target >= 100)
  label('score', g.score)
  label('target', ' / ' + g.target)
  $('fill').style.width = Math.min(100, (100 * g.score) / g.target) + '%'
  label('clock', Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'))
  $('timer').classList.toggle('hot', g.bonus === 2)
  $('dash').classList.toggle('cool', g.cool > 0)
  $('dash').classList.toggle('refreshed', g.cool === 0 && g.time < readyUntil)
  $('dash').style.setProperty('--power', (1 - g.cool / BOOST) * 100 + '%')
  $('dash').querySelector('b').textContent = g.cool > 0 ? Math.max(0.1, g.cool).toFixed(1) : '冲刺'
  const boat = world.project(g.boat.x, g.boat.z, 0)
  const port = world.project(0, 0, 0),
    w = innerWidth,
    h = innerHeight
  const margin = h < 500 ? 100 : Math.min(183, 136 + h * 0.044)
  const visible =
    port.x > 56 &&
    port.x < w - 56 &&
    port.y > margin &&
    port.y < h - 65 &&
    !(port.y > h - 116 && (port.x < 345 || port.x > w - 125))
  show('docktag', visible)
  const pointHome = !visible && (!g.race || (g.left <= 7 && g.tow.length > 0))
  show('direction', pointHome)
  if (visible) {
    const offset = clamp(h * 0.047, 18, 45)
    xy($('docktag'), port.x, port.y - offset)
    $('docktag').querySelector('span').textContent = (en ? 'Dock' : '回港') + (g.tow.length ? ' +' + g.value : '')
  } else if (pointHome) {
    const a = Math.atan2(port.y - boat.y, port.x - boat.x)
    const dx = Math.cos(a),
      dy = Math.sin(a)
    const r = Math.min(
      clamp(h * 0.26, 76, 205),
      (dx < 0 ? boat.x - 30 : w - boat.x - 30) / Math.abs(dx || 0.00001),
      Math.max(62, dy < 0 ? boat.y - (h < 500 ? 85 : 145) : h - boat.y - (w < 600 ? 100 : 103)) /
        Math.abs(dy || 0.00001),
    )
    xy($('direction'), boat.x + dx * r, boat.y + dy * r)
    $('direction').style.setProperty('--a', a + 'rad')
  }
  const cargo = g.tow.length + '-' + Math.ceil(g.shield) + '-' + Math.ceil(g.magnet)
  if (cargoKey !== cargo) {
    cargoKey = cargo
    const value =
      (g.tow.length ? icon('star') + ' × ' + g.tow.length : '') +
      (g.magnet > 0 ? icon('magnet') + Math.ceil(g.magnet) + 's' : '') +
      (g.shield > 0 ? icon('shield') + Math.ceil(g.shield) + 's' : '')
    show('cargo', !!value)
    $('cargo').innerHTML = value
  }
  xy($('cargo'), boat.x, boat.y + clamp((h / (world.cam.top * 2)) * 2.35, 31, 95))
  let tip = ''
  if (en) {
    if (g.left <= 7 && g.tow.length) tip = 'Dock now to score!'
    else if (g.time < tipUntil) tip = flash
    else if (g.bonus === 2) tip = 'Double points at the dock!'
    else if (g.magnet > 0) tip = 'Magnet on! Follow the arrow home.'
    else if (g.eddies.length) tip = 'Dash through the whirlpool!'
    else if (!g.trips && g.tow.length) tip = 'Dock at the lighthouse to score'
    else if (!g.trips && g.time < 4) tip = 'Steer toward the stars'
    else if (g.time > 11 && g.time < 16) tip = 'Dash at a shark for 3 stars!'
    else if (!g.tow.length && g.cleared.size < routes.length) tip = 'Try a pink ring on the map'
  } else if (g.left <= 7 && g.tow.length) tip = '快回港！船后的星星还没入账'
  else if (g.time < tipUntil) tip = flash
  else if (g.bonus === 2) tip = '进港得分 × 2'
  else if (g.magnet > 0) tip = '吸星中，跟着灯塔指针回港！'
  else if (g.eddies.length) tip = `冲刺撞进漩涡中心，捞 ${EDDY_REWARD} 颗星！`
  else if (g.time < 4 && !g.cleared.size && g.tow.length) tip = `穿过粉环，挑战赢 ${RACE_REWARD} 颗星！`
  else if (!g.trips && g.tow.length) tip = '拖进灯塔前的光圈，就能得分'
  else if (!g.trips && g.time < 4)
    tip = matchMedia('(pointer:coarse)').matches ? '拖动开船，靠近星星' : '方向键开船，靠近星星'
  else if (g.time > 11 && g.time < 16) tip = '迎着鲨鱼冲刺，撞出 3 颗星！'
  else if (g.time > 18 && g.time < 22) tip = '每趟多拖 4 颗，奖励 1 星'
  else if (g.cleared.size < routes.length && !g.tow.length) tip = '海图上找粉环，连穿三环赢星星'
  label('tip', tip)
  for (const el of [...$('log').children]) if (g.time >= Number(el.dataset.time)) el.remove()
}
function input() {
  const x =
    Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'))
  const z =
    Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'))
  if (x || z) return { x, z }
  if (point) {
    const at = world.project(g.boat.x, g.boat.z)
    const dx = point.x - at.x,
      dz = (point.y - at.y) / Math.sin(world.angle)
    const m = Math.max(45, Math.hypot(dx, dz))
    return { x: dx / m, z: dz / m }
  }
  return stick
}
function dash() {
  if (!playing() || g.cool > 0) return
  const v = input()
  if (Math.hypot(v.x, v.z) > 0.15) g.boat.a = Math.atan2(v.x, v.z)
  g.boost()
}
function fire(cmd) {
  if (playing()) g.cast(cmd, en ? 'Local' : '本机体验')
}
function controls() {
  if (webPlay) {
    $('join').setAttribute('aria-label', en ? 'Share game' : '分享游戏')
    $('join').querySelector('span').textContent = en ? 'Share' : '分享游戏'
  }
  $('logo').innerHTML = logo()
  for (const i of document.querySelectorAll('[data-icon]')) i.innerHTML = icon(i.dataset.icon)
  commands.forEach((text, i) => {
    if (!i) return
    const b = document.createElement('button')
    b.className = 'cast'
    b.innerHTML = '<small>' + i + '</small>' + icon(cmdIcons[i]) + text
    b.title = en ? ['', 'Drop 7 stars', 'Shark attacks the chain', 'Shield for 6 seconds', 'Make a whirlpool'][i]
      : ['', '撒下 7 颗星', '鲨鱼追击星链', '护盾保护 6 秒', '召唤漩涡'][i]
    b.onclick = () => fire(i)
    $('buttons').append(b)
  })
  $('sound').onclick = () => {
    audio.toggle()
    $('sound').innerHTML = icon(audio.enabled ? 'sound' : 'quiet')
    $('sound').setAttribute('aria-label', en ? (audio.enabled ? 'Mute' : 'Unmute') : audio.enabled ? '关闭声音' : '打开声音')
  }
  $('start').onclick = start
  $('close').onclick = close
  $('dash').onclick = dash
  for (const k of ['help', 'join', 'pause']) $(k).onclick = () => modal(k)
  const sea = $('sea')
  sea.addEventListener('pointerdown', (e) => {
    if (!playing() || dragging || e.button !== 0) return
    sea.setPointerCapture(e.pointerId)
    dragging = { id: e.pointerId, x: e.clientX, y: e.clientY }
    if (e.pointerType === 'mouse') point = { x: e.clientX, y: e.clientY }
    else {
      xy($('stick'), e.clientX, e.clientY)
      show('stick', true)
    }
  })
  sea.addEventListener('pointermove', (e) => {
    if (!dragging || dragging.id !== e.pointerId) return
    if (point) {
      point.x = e.clientX
      point.y = e.clientY
      return
    }
    const x = e.clientX - dragging.x,
      z = e.clientY - dragging.y,
      m = Math.max(34, Math.hypot(x, z))
    stick = { x: x / m, z: z / m }
    $('stick').firstElementChild.style.transform =
      'translate(' + stick.x * 34 + 'px,' + stick.z * 34 + 'px)'
  })
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'])
    sea.addEventListener(k, (e) => {
      if (e.pointerId === dragging?.id) {
        dragging = null
        point = null
        stick = { x: 0, z: 0 }
        show('stick', false)
        $('stick').firstElementChild.style.transform = ''
      }
    })
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return
      if (panel) close()
      else if (playing()) modal('pause')
      return
    }
    if (panel) {
      if (e.key === 'Tab') {
        const nodes = Array.from($('card').querySelectorAll('button:not([hidden]), a[href]'))
        const j = nodes.indexOf(document.activeElement)
        nodes[(j + (e.shiftKey ? -1 : 1) + nodes.length) % nodes.length].focus()
        e.preventDefault()
      }
      return
    }
    if (
      mode === 'menu' &&
      ['Space', 'Enter'].includes(e.code) &&
      document.activeElement === document.body
    ) {
      e.preventDefault()
      start()
      return
    }
    if (!playing()) return
    if (/^(Arrow|Space|Digit|Numpad|Key[WASD])/.test(e.code)) e.preventDefault()
    keys.add(e.code)
    if (e.repeat) return
    if (e.code === 'Space') dash()
    if (/^(Digit|Numpad)[1-4]$/.test(e.code)) fire(Number(e.code.at(-1)))
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', resetInput)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing()) modal('pause')
    prev = performance.now()
  })
  window.addEventListener('resize', () => {
    world.screen()
    world.draw(g, mode === 'menu', time, 0)
    if (playing()) update()
  })
}
function frame(now) {
  const elapsed = Math.min(0.5, Math.max(0, (now - prev) / 1000))
  prev = now
  if (!panel && !document.hidden) {
    if (playing()) {
      const v = input()
      for (let d = elapsed; d > 0 && !g.done; d -= 1 / 90) g.tick(Math.min(d, 1 / 90), v)
      if (playing()) audio.music(g.time, g.bonus > 1)
    }
    const dt = Math.min(0.08, elapsed)
    time += dt
    world.draw(g, mode === 'menu', time, dt)
    if (playing()) update()
    if (elapsed > 0.047 && world.quality > 0.76) {
      if (++slow > 34) {
        world.quality = Math.max(0.75, world.quality * 0.8)
        world.r.setPixelRatio(world.quality)
        slow = 0
      }
    } else slow = Math.max(0, slow - 1)
  }
  requestAnimationFrame(frame)
}
try {
  world = new Ocean($('sea'))
  g = new Voyage()
  controls()
  home()
  connect()
  world.draw(g, true, 0, 0)
  prev = performance.now()
  requestAnimationFrame(frame)
} catch (error) {
  show('error', true)
  console.error(error)
}
