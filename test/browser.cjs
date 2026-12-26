// Integration test never binds to a LAN adapter or uses an installed browser profile.
const { chromium } = require('playwright-core')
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
async function main() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: executable(),
    args: ['--enable-unsafe-swiftshader'],
  })
  let proc
  try {
    const desktop = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const errors = []
    desktop.on('pageerror', (err) => errors.push(err.message))
    const loadLocal = async (file) => desktop.goto(pathToFileURL(path.resolve(file)).href)
    const capture = async (name) => {
      await desktop.waitForTimeout(350)
      await desktop.screenshot({ path: path.join(temp, name + '.png') })
    }
    await loadLocal('index.html')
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
    await desktop.goto(url.origin + '/portrait', { waitUntil: 'domcontentloaded' })
    const host = desktop.frameLocator('iframe')
    await host.locator('#join.linked').waitFor()
    const phone = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    })
    phone.on('pageerror', (err) => errors.push(err.message))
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
