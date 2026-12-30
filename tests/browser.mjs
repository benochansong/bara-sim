import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { preview } from 'vite'
const server = await preview({ preview: { host: '127.0.0.1', port: 4175 } })
try {
  const b = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const tests = {
      fluid: async ({ p, click, title, wait }) => {
        p.on('dialog', (d) => d.accept())
        await title('FLUID')
        await p.waitForSelector('canvas')
        await click('Source')
        await click('Outlet')
        await p.locator('[aria-label=Start]').selectOption({ index: 1 })
        await p.locator('[aria-label=End]').selectOption({ index: 1 })
        await click('Connect pipe')
        assert.equal(await p.locator('.tree').count(), 3)
        await title('Run')
        await wait(500)
        await title('Stop')
        await p
          .locator('.library')
          .getByText(/Branch balance/)
          .click()
        await title('Run')
        await wait(600)
        await p.locator('[aria-label=View]').selectOption('Pressure')
        await p.locator('.inspector').getByText('Analysis', { exact: true }).click()
        await p.waitForSelector('.recharts-wrapper')
        assert.match(await p.locator('.inspector dl').innerText(), /Flow L\/s/)
        const csv = p.waitForEvent('download')
        await click('Export CSV')
        await csv
        await title('Save')
        await title('Stop')
        await title('HOME')
        await p.locator('.wide').first().click()
        await title('FLUID')
        assert.equal(await p.locator('.tree').count(), 7)
        await p.locator('header select').selectOption('ko')
        await p
          .locator('.library')
          .getByText(/펌프 성능/)
          .click()
        await title('실행')
        await wait(800)
      },
      home: async ({ p, click, title, wait }) => {
        await click('Create New Project')
        await p.locator('form input').fill('Bench A')
        await click('Create')
        await title('Run')
        await title('Pause')
        await title('Stop')
        await title('HOME')
        await click('Open Project')
        await p.locator('[role=dialog] .wide').click()
        await title('SETTINGS')
        await p.locator('header select').selectOption('ko')
        await title('홈')
        await click('유체역학')
        await title('홈')
        await p.locator('header select').selectOption('en')
        for (let width of [390, 768, 1440]) {
          await p.setViewportSize({ width, height: 940 })
          assert.deepEqual(
            await p.evaluate(() =>
              [...document.querySelectorAll('main,header,footer')].map(
                (e) => e.scrollWidth - e.clientWidth,
              ),
            ),
            [0, 0, 0],
          )
        }
        await p.reload()
        await p.waitForSelector('.wide')
        await p.setViewportSize({ width: 390, height: 844 })
        await title('WORKSPACE')
        await p.waitForSelector('canvas')
        await title('Library')
        await click('Box')
        await title('Inspector')
        await p.waitForSelector('.vector')
        assert.equal(await p.locator('.library').count(), 0)
        await p.setViewportSize({ width: 1440, height: 940 })
        await title('HOME')
      },
      ws: async ({ p, click, title, wait }) => {
        await title('WORKSPACE')
        await p.waitForSelector('canvas')
        for (let x of ['Box', 'Sphere', 'Cone', 'Plane', 'Torus', 'Capsule', 'Cylinder']) await click(x)
        await click('Box_001')
        for (let i = 0; i < 3; i++) {
          await p
            .locator('.vector')
            .nth(i)
            .locator('input')
            .first()
            .fill(String(i + 2))
        }
        await title('copy')
        await title('delete')
        await title('Undo')
        await title('Redo')
        assert.equal(await p.locator('.tree').count(), 7)
        for (let x of [
          'translate',
          'rotate',
          'scale',
          'select',
          'grid',
          'grid',
          'axis',
          'axis',
          'Frame (Home)',
        ])
          await title(x)
        for (let x of ['ortho', 'front', 'top', 'side', 'perspective']) {
          await p.selectOption('[aria-label=Camera]', x)
          await wait(130)
        }
        const m = p.mouse
        for (let button of ['middle', 'right']) {
          await m.move(650, 400)
          await m.down({ button })
          await m.move(730, 450, { steps: 5 })
          await m.up({ button })
        }
        await m.wheel(0, 120)
        let d = p.waitForEvent('download')
        await title('Export JSON')
        let path = await (await d).path()
        p.on('dialog', (d) => d.accept())
        await p.locator('[type=file]').setInputFiles(path)
        await wait(700)
        assert.equal(await p.locator('.tree').count(), 7)
        await click('Box_001')
        assert.equal(await p.locator('.vector input').first().inputValue(), '2')
        await title('translate')
        await title('Frame (Home)')
        await wait(1200)
      },
      drag: async ({ p, click, title, wait }) => {
        await title('WORKSPACE')
        await p.waitForSelector('canvas')
        await click('Box')
        const bb = await p.locator('canvas').boundingBox(),
          cx = bb.x + bb.width / 2,
          cy = bb.y + bb.height / 2
        await p.mouse.click(cx + 155, cy)
        assert.equal(await p.locator('.tree.active').count(), 0)
        await p.mouse.click(cx, cy)
        assert.equal(await p.locator('.tree.active').count(), 1)
        await title('translate')
        await p.selectOption('[aria-label=Camera]', 'front')
        await wait(900)
        await p.mouse.move(cx + 58, cy)
        await p.mouse.down()
        await p.mouse.move(cx + 135, cy, { steps: 10 })
        await p.mouse.up()
        await wait(150)
        console.log('drag X', await p.locator('.vector input').first().inputValue())
        assert.notEqual(await p.locator('.vector input').first().inputValue(), '0')
        await title('Undo')
        await title('Redo')
        await title('Save')
      },
      ph: async ({ p, click, title, wait }) => {
        await title('WORKSPACE')
        await p.waitForSelector('canvas')
        await click('Physics experiments')
        await click('Free fall')
        await click('Physics')
        await click('Step')
        await click('Analysis')
        await p.waitForSelector('.recharts-wrapper')
        await title('Run')
        await wait(1300)
        await title('Pause')
        await wait(200)
        assert.match(await p.locator('.inspector dl').innerText(), /First hit s/)
        let d = p.waitForEvent('download')
        await click('Export CSV')
        await d
        await title('Stop')
        await click('Torque')
        await click('Physics')
        await p.locator('fieldset').getByText('Torque', { exact: true }).click()
        await title('Run')
        await click('Analysis')
        await wait(600)
        await title('Pause')
        await click('Step')
        await wait(250)
      },
      me: async ({ p, click, title, wait }) => {
        await title('MECHANICAL')
        await p.waitForSelector('canvas')
        for (const k of ['Gear ratio', 'Pulley drive', 'Motor load', 'Crank', 'Bearing']) {
          await p.locator('.library').getByText(k, { exact: true }).first().click()
          await title('Run')
          await wait(410)
          await title('Pause')
          await click('Analysis')
          assert.match(await p.locator('.inspector').innerText(), /Torque Nm/)
          await title('Stop')
          await click('Motion')
        }
        await click('Cutaway')
        await click('Exploded')
        await click('Assembly')
        await click('Motion')
        await title('Save')
        await title('Run')
        await wait(500)
      },
      ind: async ({ p, click, title, wait }) => {
        await title('INDUSTRIAL')
        await p.waitForSelector('canvas')
        await p.selectOption('[aria-label=Speed]', '4')
        for (const k of ['Tank transfer', 'Failure at 8 s', 'Auto sorting']) {
          await click(k)
          await p.selectOption('[aria-label=Speed]', '4')
          await title('Run')
          await wait(k === 'Tank transfer' ? 450 : 2600)
          await title('Pause')
          await click('Analytics')
          assert.match(
            await p.locator('.inspector dl').innerText(),
            k === 'Tank transfer' ? /Tank L/ : k === 'Failure at 8 s' ? /Alarm\s+1/ : /Sorted\s+[1-9]/,
          )
          await click('Equipment')
          if (k !== 'Auto sorting') await title('Stop')
        }
        await click('E-stop')
        await click('Release E-stop')
        await click('Maintenance')
        await click('Repair & restart')
        await click('Production')
        await title('Save')
        await wait(350)
      },
      restore: async ({ p, title, click, wait }) => {
        await title('INDUSTRIAL')
        await click('Auto sorting')
        await title('Save')
        await title('HOME')
        await p.locator('.wide').first().click()
        await p.waitForSelector('canvas')
        assert.equal(await p.locator('.tree').count(), 8)
        await title('INDUSTRIAL')
        await click('Production')
        await title('Run')
        await wait(500)
        await title('Pause')
        await title('Stop')
        const alert = p.waitForEvent('dialog').then(async (d) => {
          assert.equal(d.message(), 'Invalid scene file')
          await d.accept()
        })
        await p.locator('[type=file]').setInputFiles({
          name: 'broken.json',
          mimeType: 'application/json',
          buffer: Buffer.from('{}'),
        })
        await alert
        assert.equal(await p.locator('.tree').count(), 8)
        await p.locator('header select').selectOption('ko')
        await click('설비')
        await title('기계공학')
        await click('기어비')
        await title('실행')
        await wait(300)
        await title('정지')
      },
    }
    for (const [name, test] of Object.entries(tests)) {
      const p = await b.newPage({ viewport: { width: 1440, height: 940 } }),
        errors = []
      p.on('pageerror', (e) => errors.push(e.message))
      p.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text())
      })
      p.setDefaultTimeout(10000)
      const click = (s) => p.getByText(s, { exact: true }).first().click(),
        title = (s) => p.getByTitle(s, { exact: true }).first().click(),
        wait = (n) => p.waitForTimeout(n)
      try {
        await p.goto(server.resolvedUrls.local[0])
        await p.waitForSelector('.hero')
        await test({ p, click, title, wait })
        assert.deepEqual(errors, [])
        console.log(name, 'PASS')
      } finally {
        await p.screenshot({ path: 'test-results/' + name + '.png' })
        await p.close()
      }
    }
  } finally {
    await b.close()
  }
} finally {
  await server.close()
}
