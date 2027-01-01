// Integration test never binds to a LAN adapter or uses an installed browser profile.
const { chromium } = require('playwright-core')
const QR = require('qrcode-generator')
const { version } = require('../package.json')
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { pathToFileURL } = require('node:url')
const temp = path.resolve('.work')
fs.mkdirSync(temp, { recursive: true })
process.env.TMP = process.env.TEMP = process.env.TMPDIR = temp
function executable() {
  if (process.env.HEADLESS_SHELL) return process.env.HEADLESS_SHELL
  const p = process.env.PLAYWRIGHT_BROWSERS_PATH
  if (p && fs.existsSync(p)) {
    for (const v of fs
      .readdirSync(p)
      .filter((f) => f.startsWith('chromium_headless_shell-'))
      .sort()
      .reverse()) {
      for (const inner of [
        'chrome-headless-shell-win64/chrome-headless-shell.exe',
        'chrome-headless-shell-linux64/chrome-headless-shell',
      ]) {
        const f = path.join(p, v, inner)
        if (fs.existsSync(f)) return f
      }
    }
  }
}
async function offshore(browser, errors) {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 390, height: 844 }, hasTouch: true })
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  // A fixed launch time seeds the same waves of stars on fast and slow GPUs.
  const start = 1700000000000
  await page.clock.install({ time: start - 1000 })
  await page.clock.pauseAt(start)
  const advance = async (ms) => {
    // The simulation caps a single frame at 500 ms.
    const steps = Math.ceil(ms / 400)
    for (let i = 0; i < steps; i++) await page.clock.fastForward(Math.round(ms / steps))
  }
  const shot = (name) => page.screenshot({ path: path.join(temp, name + '.png') })
  try {
    await page.goto(pathToFileURL(path.resolve('index.html')).href)
    await page.keyboard.press('Enter')
    await page.keyboard.down('ArrowDown')
    await advance(1250)
    assert.equal(await page.textContent('#leg'), '穿环 1/3')
    await shot('ring')
    await page.keyboard.press('Escape')
    const left = await page.textContent('#countdown')
    await advance(700)
    assert.equal(await page.textContent('#countdown'), left)
    await page.keyboard.press('Escape')
    await page.keyboard.down('ArrowDown')
    await advance(1030)
    assert.equal(await page.textContent('#leg'), '穿环 2/3')
    await page.keyboard.down('ArrowRight')
    await advance(1440)
    await page.keyboard.up('ArrowDown')
    await page.keyboard.up('ArrowRight')
    await advance(250)
    assert.equal(await page.textContent('#cleared'), '1/4')
    assert.equal(await page.textContent('#score'), '0')
    assert.match(await page.textContent('#cargo'), /[56]s/)
    await shot('magnet')
    await page.keyboard.down('ArrowUp')
    await page.keyboard.down('ArrowLeft')
    await advance(1660)
    await page.keyboard.up('ArrowLeft')
    await advance(3650)
    await page.keyboard.up('ArrowUp')
    assert.ok(Number(await page.textContent('#score')) >= 10)
    console.log('OK: three rings, frozen race timer, magnet and return to harbor')
  } finally {
    await page.close()
  }
}
async function webShare(browser, errors) {
  const base = 'https://wind127.github.io/star-tug/'
  const page = await browser.newPage({
    locale: 'zh-CN',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  page.on('pageerror', (err) => errors.push(err.message))
  // Serve the local build at the Pages subpath without making public requests.
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    url.search = ''
    if (url.href === base) return route.fulfill({ path: 'index.html' })
    if (url.href === base + 'portrait.html') return route.fulfill({ path: '竖屏模式.html' })
    return route.abort()
  })
  try {
    for (const entry of ['', 'portrait.html']) {
      const url = base + entry
      await page.goto(url + '?from=share#play')
      const game = entry ? page.frameLocator('iframe') : page
      await game.getByRole('button', { name: '分享游戏' }).tap()
      const expected = QR(0, 'M')
      expected.addData(url)
      expected.make()
      // Check the actual QR pattern, including the layout and absence of query data.
      const pattern = expected.createSvgTag(5).match(/<path d="([^"]+)"/)[1]
      assert.equal(await game.locator('#qr svg path').getAttribute('d'), pattern)
      assert.equal(
        await game.locator('#content a').getAttribute('href'),
        `https://github.com/wind127/star-tug/releases/download/v${version}/star-tug-v${version}.zip`,
      )
      await game.locator('#close').tap()
      await game.locator('#start').tap()
      await game.locator('#map').waitFor()
      await game.locator('#cleared').filter({ hasText: '0/4' }).waitFor()
    }
    console.log('OK: Pages QR codes, release links and touch start in both layouts')
  } finally {
    await page.close()
  }
}
async function main() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: executable(),
    args: ['--enable-unsafe-swiftshader'],
  })
  let proc
  try {
    const desktop = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1280, height: 720 } })
    const errors = []
    await offshore(browser, errors)
    await webShare(browser, errors)
    desktop.on('pageerror', (err) => errors.push(err.message))
    const loadLocal = async (file) => desktop.goto(pathToFileURL(path.resolve(file)).href)
    const capture = async (name) => {
      await desktop.waitForTimeout(350)
      await desktop.screenshot({ path: path.join(temp, name + '.png') })
    }
    await loadLocal('index.html')
    await desktop.evaluate(() => localStorage.setItem('star-tug-record-1', 'Infinity'))
    await desktop.reload()
    assert.equal(await desktop.locator('#record').isVisible(), false)
    await desktop.waitForSelector('h1 svg')
    await capture('cover')
    await desktop.click('#start')
    await desktop.waitForSelector('#hud:not([hidden])')
    await capture('game')
    await desktop.keyboard.down('ArrowDown')
    await desktop.waitForFunction(() => document.querySelector('#cargo').textContent.includes('×'))
    await desktop.keyboard.up('ArrowDown')
    await desktop.keyboard.down('ArrowUp')
    await desktop.waitForFunction(() => parseInt(document.querySelector('#score').textContent) > 0)
    await desktop.keyboard.up('ArrowUp')
    await desktop.keyboard.press('Space')
    await desktop.waitForSelector('#dash.cool', { timeout: 4000 })
    console.log('OK: file, collect, score, dash')
    await loadLocal('竖屏模式.html')
    const solo = desktop.frameLocator('iframe')
    await solo.locator('#start').click()
    await solo.locator('#pause').click()
    await solo.getByText('继续航行').click()
    console.log('OK: portrait, pause, resume')
    proc = spawn(process.execPath, ['party.cjs'], {
      env: { ...process.env, HOST: '127.0.0.1', PORT: '0' },
      windowsHide: true,
    })
    const url = await new Promise((ok, fail) => {
      let data = ''
      proc.stdout.on('data', (d) => {
        data += d
        const m = data.match(/http:\/\/127\.0\.0\.1:\d+\/join\/\d{6}/)
        if (m) ok(new URL(m[0]))
      })
      proc.on('error', fail)
      proc.on('exit', () => fail(Error('Relay stopped')))
    })
    await desktop.goto(url.origin + '/?lang=en', { waitUntil: 'domcontentloaded' })
    await desktop.getByRole('button', { name: 'Set sail' }).waitFor()
    await desktop.locator('#join.linked').waitFor()
    // Hold a start request while the captain pauses. A late start must never
    // overwrite the pause on the phone.
    await desktop.evaluate(() => {
      const request = window.fetch
      window.states = []
      window.fetch = (url, options) => {
        if (url !== '/state') return request(url, options)
        window.states.push(JSON.parse(options.body).playing)
        if (window.states.length === 1) {
          return new Promise((resolve) => {
            window.finishStart = () => resolve({ ok: true })
          })
        }
        return Promise.resolve({ ok: true })
      }
    })
    await desktop.click('#start')
    await desktop.waitForFunction(() => window.states.length === 1)
    await desktop.click('#pause')
    assert.deepEqual(await desktop.evaluate(() => window.states), [true])
    await desktop.evaluate(() => window.finishStart())
    await desktop.waitForFunction(() => window.states.length === 2)
    assert.deepEqual(await desktop.evaluate(() => window.states), [true, false])
    console.log('OK: delayed start followed by pause')
    await desktop.goto(url.origin + '/portrait?lang=en', { waitUntil: 'domcontentloaded' })
    await desktop.frameLocator('iframe').getByRole('button', { name: 'Set sail' }).waitFor()
    await desktop.goto(url.origin + '/portrait', { waitUntil: 'domcontentloaded' })
    const host = desktop.frameLocator('iframe')
    await host.locator('#join.linked').waitFor()
    const phone = await browser.newPage({
      locale: 'zh-CN',
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    })
    phone.on('pageerror', (err) => errors.push(err.message))
    await phone.goto(url.href + '?lang=en', { waitUntil: 'domcontentloaded' })
    assert.match(await phone.locator('.deck button').nth(1).innerText(), /Shark/)
    await phone.goto(url.href, { waitUntil: 'domcontentloaded' })
    await phone.fill('#name', '蓝莓船员')
    await host.getByText('观众 1', { exact: true }).waitFor()
    await host.locator('#join').click()
    assert.equal(await host.locator('#address').textContent(), url.href)
    await host.locator('#close').click()
    await host.locator('#start').click()
    for (const word of ['星雨', '鲨鱼', '护盾', '漩涡']) {
      await phone.tap('button:has-text("' + word + '")')
      await host
        .locator('#log div')
        .filter({ hasText: '蓝莓船员' + word })
        .first()
        .waitFor({ timeout: 5100 })
      if (word === '护盾') await host.locator('#cargo').filter({ hasText: 's' }).waitFor()
      console.log('OK: ' + word)
    }
    await host.locator('#pause').click()
    await phone.getByText('等待开船', { exact: true }).waitFor()
    const frozen = await host.locator('#clock').textContent()
    await desktop.waitForTimeout(1100)
    assert.equal(frozen, await host.locator('#clock').textContent())
    await host.getByText('继续航行').click()
    await phone.getByText('正在航行', { exact: true }).waitFor()
    await host.locator('#pause').click()
    await host.getByText('回到首页').click()
    await host.locator('#start').click()
    assert.equal(await host.locator('#score').textContent(), '0')
    assert.equal(await host.locator('#log div').count(), 0)
    await phone.close()
    await host.locator('#join[data-viewers="0"]').waitFor()
    console.log('OK: synchronized pause, restart and leave')
    assert.deepEqual(errors, [])
  } finally {
    if (proc) proc.kill()
    await browser.close()
  }
}
main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
