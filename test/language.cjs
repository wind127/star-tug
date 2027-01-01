const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const path = require('node:path')

async function test() {
  const browser = await chromium.launch({
    executablePath: process.env.HEADLESS_SHELL || undefined,
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--disable-background-networking'],
  })
  try {
    for (const locale of ['en-US', 'zh-CN']) {
      const english = locale === 'en-US'
      const page = await browser.newPage({ locale, offline: true, viewport: { width: 1024, height: 768 } })
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      const open = (file, search = '') =>
        page.goto(pathToFileURL(path.resolve(__dirname, '..', file)).href + search)
      await open('index.html')
      assert.equal(await page.locator('#start').innerText(), english ? 'Set sail' : '出发捞星')
      await page.click('#help')
      assert.match(await page.locator('#content').innerText(), english ? /Sharks/ : /鲨鱼/)
      await page.click('#close')
      await page.click('#start')
      await page.locator('#hud').waitFor()
      assert.match(await page.locator('#docktag span').textContent(), english ? /Dock/ : /回港/)
      assert.match(await page.locator('.cast').nth(2).getAttribute('title'), english ? /Shield/ : /护盾/)
      const override = english ? 'zh' : 'en'
      await open('竖屏模式.html', '?lang=' + override + '&from=test')
      assert.equal(await page.locator('iframe').getAttribute('src'), './index.html?lang=' + override)
      assert.equal(
        await page.frameLocator('iframe').locator('#start').innerText(),
        english ? '出发捞星' : 'Set sail',
      )
      await page.setViewportSize({ width: 360, height: 780 })
      await page.addInitScript(() => {
        window.EventSource = class {
          constructor() {
            setTimeout(() => this.onmessage({ data: JSON.stringify({connected: true, playing: true, cooldown: 3000}) }), 10)
          }
          close() {}
        }
        window.fetch = async (_, init) => {
          window.lastMove = JSON.parse(init.body)
          return { ok: true, json: async () => ({ cooldown: 3000 }) }
        }
      })
      await open('src/audience.html')
      const moves = page.locator('.deck button')
      assert.match(await moves.nth(1).innerText(), english ? /Shark/ : /鲨鱼/)
      assert.match(await moves.nth(2).innerText(), english ? /Shield/ : /护盾/)
      await moves.nth(2).click()
      assert.equal(await page.evaluate(() => window.lastMove.cmd), 3)
      assert.deepEqual(errors, [])
      await page.close()
      console.log(locale, 'captain and phone controls OK')
    }
  } finally {
    await browser.close()
  }
}
test().catch(error => { console.error(error); process.exitCode = 1 })
