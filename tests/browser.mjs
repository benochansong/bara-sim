import { readFile } from 'node:fs/promises'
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
    async function importTriangle(p, click) {
      await click('CAD · GLB / GLTF')
      const pos = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer)
      const gltf = {
        asset: { version: '2.0' },
        scenes: [{ nodes: [0] }],
        nodes: [{ mesh: 0 }],
        meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
        accessors: [
          {
            bufferView: 0,
            componentType: 5126,
            count: 3,
            type: 'VEC3',
            min: [0, 0, 0],
            max: [1, 1, 0],
          },
        ],
        bufferViews: [{ buffer: 0, byteLength: 36 }],
        buffers: [
          { uri: 'data:application/octet-stream;base64,' + pos.toString('base64'), byteLength: 36 },
        ],
      }
      await p.locator('[accept=".glb,.gltf"]').setInputFiles({
        name: 'triangle.gltf',
        mimeType: 'model/gltf+json',
        buffer: Buffer.from(JSON.stringify(gltf)),
      })
    }
    const tests = {
      wiring: async ({ p, click, title, wait }) => {
        await title('ELECTRICAL')
        await p.waitForSelector('canvas')
        const library = p.locator('.library')
        await library.getByText('Power', { exact: true }).click()
        for (const key of ['DC Power Supply', 'Ground Terminal', 'Passive', 'Resistor'])
          await library.getByText(key, { exact: true }).click()
        const pins = p.locator('[data-pin]')
        assert.equal(await pins.count(), 5)
        for (const i of [1, 2, 0, 3, 4, 2]) await pins.nth(i).click()
        assert.equal(await p.locator('[data-wire]').count(), 3)
        const resistor = p.locator('[data-device^=Resistor]')
        const box = await resistor.boundingBox()
        const x = box.x + box.width / 2,
          y = box.y + box.height / 2
        await p.mouse.move(x, y)
        await p.mouse.down()
        await p.mouse.move(x + 60, y + 100, { steps: 6 })
        await p.mouse.up()
        assert((await resistor.boundingBox()).y > box.y + 30)
        await click('Rotate')
        await title('Run')
        await wait(500)
        assert.match(await p.locator('.meter').innerText(), /1.20000 A/)
        await title('Stop')
        await title('Save')
        const file = p.waitForEvent('download')
        await title('Export JSON')
        const path = await (await file).path()
        await p.locator('[type=file]').setInputFiles(path)
        await p.waitForSelector('.tree')
        await title('ELECTRICAL')
        await p.waitForSelector('[data-wire]', { state: 'attached' })
        assert(
          await p
            .locator('[data-wire] path')
            .evaluateAll((paths) => paths.every((p) => p.getTotalLength() > 0)),
        )
        assert.equal(await p.locator('[data-wire]').count(), 3)
      },
      electrical: async ({ p, title, click, wait }) => {
        p.on('dialog', (d) => d.accept())
        await title('ELECTRICAL')
        await p.waitForSelector('canvas')
        const lab = (s) => p.locator('.library button').filter({ hasText: s }).first().click()
        await lab('Ohm')
        await title('Run')
        await p.waitForSelector('.meter')
        assert.match(await p.locator('.meter').innerText(), /2.00000 A/)
        await p.getByLabel('R Ω', { exact: true }).fill('12')
        await wait(350)
        assert.match(await p.locator('.meter').innerText(), /1.00000 A/)
        await title('Stop')
        const wire = p.locator('[data-wire]').first()
        await wire.locator('path').last().click({ force: true })
        if (await p.getByText('Delete wire', { exact: true }).count()) {
          await click('Delete wire')
          await title('Undo')
        }
        await lab('PID response')
        await title('Run')
        await click('PLC')
        await p.waitForSelector('.rung')
        await click('+ Rung')
        await title('Undo')
        await click('Automation')
        await p.waitForSelector('.hmi')
        await title('Run')
        await p.locator('.hmi button').first().click()
        await wait(250)
        await click('E-stop')
        await click('Release')
        await wait(200)
        assert.match(await p.locator('.electric').innerText(), /Stopped/)
        await click('PLC reset')
        await title('Stop')
        await lab('Parallel')
        await title('Run')
        await wait(600)
        await click('Circuit')
        await title('Save')
        await title('HOME')
        await p.locator('.wide').first().click()
        await title('ELECTRICAL')
        assert.equal(await p.locator('[data-device]').count(), 4)
        await p.locator('header select').selectOption('ko')
        await title('실행')
        await wait(500)
      },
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
      aviation: async ({ p, title, click, wait }) => {
        await title('AVIATION')
        await click('Lift and Cruise eVTOL')
        await click('Flight')
        await title('Run')
        await p
          .locator('.inspector')
          .getByRole('heading', { name: /Takeoff|Climb/ })
          .first()
          .waitFor()
        await wait(400)
        await title('Pause')
        await click('Analysis')
        for (const k of ['JSON', 'Export CSV']) {
          const ev = p.waitForEvent('download')
          await p.locator('.inspector').getByText(k, { exact: true }).click()
          await ev
        }
        await title('Stop')
        await importTriangle(p, click)
        await p.locator('.tree').filter({ hasText: 'triangle.gltf' }).first().waitFor()
        await click('Robotaxi and UAM Integration')
        await click('UAM')
        await title('Save')
        await title('Run')
        await wait(500)
        await p.locator('header select').selectOption('ko')
        await click('비행')
        await p.getByText('고흥 미래 모빌리티 가상망').waitFor()
      },
      energy: async ({ p, title, click, wait }) => {
        await title('ENERGY')
        await click('100kW Solar Farm')
        await click('Calculate period')
        await p.getByText('Batch result', { exact: true }).waitFor()
        await title('Run')
        await wait(900)
        await title('Pause')
        await click('Analysis')
        for (const k of ['JSON', 'Export CSV']) {
          const ev = p.waitForEvent('download')
          await p.locator('.inspector').getByText(k, { exact: true }).click()
          await ev
        }
        await title('Stop')
        await click('Goheung Green Energy Network')
        await title('Save')
        await click('Grid')
        await title('Run')
        await wait(800)
        await p.locator('header select').selectOption('ko')
        await click('태양광')
        await wait(300)
      },
      multiphysics: async ({ p, title, click, wait }) => {
        await title('MULTIPHYSICS')
        await click('Motor and pump')
        await title('Run')
        await wait(600)
        await title('Pause')
        await click('Validation')
        await p.locator('.inspector').getByText('Balance J', { exact: true }).waitFor()
        await click('Analysis')
        for (const k of ['JSON', 'Export CSV']) {
          const ev = p.waitForEvent('download')
          await p.locator('.inspector').getByText(k, { exact: true }).click()
          await ev
        }
        await title('Stop')
        await click('Closed loop')
        await title('Run')
        await click('Control')
        await click('Start recording')
        await wait(400)
        await click('End recording')
        await title('Pause')
        await click('Checkpoint')
        await title('Stop')
        await click('Smart Factory')
        await title('Save')
        await title('Run')
        await wait(900)
        await p.locator('header select').selectOption('ko')
        await click('솔버')
      },
      numerical: async ({ p, title, click, wait }) => {
        await title('NUMERICAL')
        await click('Calculate')
        await p.locator('.nresults button').waitFor()
        await p.locator('[aria-label=Preset]').selectOption('3')
        await click('Compare')
        await p.locator('.nresults button').nth(5).waitFor()
        assert.equal(await p.locator('.nresults button').filter({ hasText: 'CONVERGED' }).count(), 6)
        await title('Save')
        const ev = p.waitForEvent('download')
        await click('CSV')
        await ev
        await p.locator('[aria-label=Preset]').selectOption('21')
        await p.locator('input[aria-label=n]').fill('256')
        await title('Run')
        await title('Stop')
        await p.getByText('CANCELLED', { exact: true }).waitFor()
        await p.locator('[aria-label=Preset]').selectOption('8')
        await click('Calculate')
        await p.locator('.graphplot').waitFor()
        await p.locator('header select').selectOption('ko')
        await p.getByText('결과 상세').waitFor()
        await p.setViewportSize({ width: 390, height: 820 })
        assert.ok(await p.locator('.numerical').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      fem: async ({ p, title, click, wait }) => {
        await title('FEM')
        const select = (i) => p.locator('[aria-label="FEM preset"]').selectOption(String(i)),
          solve = async () => {
            await click('Solve')
            await p.getByText('100%', { exact: true }).waitFor()
          }
        await solve()
        await click('Max σ')
        await title('Save')
        for (const k of ['JSON', 'CSV', 'Print HTML']) {
          const download = p.waitForEvent('download')
          await click(k)
          await download
        }
        await select(4)
        await solve()
        await click('Max u')
        await select(10)
        await click('Mesh')
        await p.locator('input[aria-label=n]').fill('6')
        await title('Run')
        await title('Stop')
        await p.getByText('CANCELLED', { exact: true }).waitFor()
        await select(20)
        await solve()
        await p.getByText('Design study', { exact: true }).waitFor()
        await select(8)
        await solve()
        await p.locator('.fScene canvas').click()
        await p.locator('header select').selectOption('ko')
        await p.getByText('해석 결과').waitFor()
        await p.setViewportSize({ width: 390, height: 820 })
        await wait(300)
        assert.ok(await p.locator('.fem').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
        await wait(300)
      },
      cfd: async ({ p, title, click, wait }) => {
        await title('CFD')
        const preset = (i) => p.locator('[aria-label="CFD preset"]').selectOption(String(i)),
          solve = async () => {
            await click('Solve flow')
            await p.getByText('100%', { exact: true }).waitFor()
          }
        await solve()
        await p.locator('.cfd canvas').click()
        await p.locator('[aria-label=Field]').selectOption('pressure')
        await title('Save')
        for (const k of ['JSON', 'CSV', 'Print HTML']) {
          const ev = p.waitForEvent('download')
          await click(k)
          await ev
        }
        await preset(4)
        await title('Run')
        await title('Stop')
        await p.getByText('CANCELLED', { exact: true }).waitFor()
        await preset(18)
        await solve()
        await click('Top wall → FEM')
        await click('Solve')
        await p.getByText('100%', { exact: true }).waitFor()
        await title('CFD')
        await preset(5)
        await solve()
        await p.locator('header select').selectOption('ko')
        await p.getByText('유동 결과').waitFor()
        await p.setViewportSize({ width: 390, height: 820 })
        await wait(200)
        assert.ok(await p.locator('.cfd').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
        await wait(300)
      },
      thermal: async ({ p, title, click, wait }) => {
        await title('THERMAL')
        const run = async () => {
          await click('Solve heat')
          await p.getByText('100%', { exact: true }).waitFor()
        }
        await run()
        await title('Save')
        for (const k of ['CSV', 'JSON']) {
          const ev = p.waitForEvent('download')
          await click(k)
          await ev
        }
        for (const name of ['Layered wall', 'Cooling', 'Heat exchanger', 'Conduction']) {
          await click(name)
          await run()
        }
        await click('Mean ΔT → FEM')
        await click('Solve')
        await p.getByText('100%', { exact: true }).waitFor()
        await title('THERMAL')
        await click('Natural convection')
        await run()
        await p.locator('header select').selectOption('ko')
        await p.getByText('열수지').waitFor()
        await p.setViewportSize({ width: 390, height: 820 })
        await wait(200)
        assert.ok(await p.locator('.thermal').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
        await wait(200)
      },
      electrothermal: async ({ p, title, click }) => {
        const metric = p.getByTestId('value-maxT')
        async function temperature(n) {
          await metric.filter({ hasText: n }).waitFor()
        }
        await title('ELECTROTHERMAL')
        await temperature('57.82')
        await p.locator('[data-cell="0"]').click()
        assert.match(await p.getByTestId('probe').innerText(), /1.11/)
        await click('Find peak J')
        await click('Find hottest')
        await click('Convergence')
        await p.getByText(/log₁₀/).waitFor()
        await click('Pin reference')
        await p.getByTestId('diff-maxT').waitFor()
        await click('Neck')
        await temperature('88.39')
        assert.match(await p.getByTestId('diff-maxT').innerText(), /\+30.568/)
        await title('Undo')
        await temperature('57.82')
        await title('Redo')
        await temperature('88.39')
        await click('Strip')
        await temperature('49.35')
        const downloads = {}
        for (const format of ['CSV', 'JSON']) {
          const dl = p.waitForEvent('download')
          await click(format)
          downloads[format] = await (await dl).path()
        }
        await click('Hole')
        await temperature('57.82')
        await p.locator('.et input[type=file]').setInputFiles(downloads.JSON)
        await temperature('49.35')
        await title('Save')
        await title('HOME')
        await p.locator('.wide').first().click()
        await title('ELECTROTHERMAL')
        await temperature('49.35')
        await p.getByTestId('diff-maxT').waitFor()
        await p.evaluate(() => {
          document.querySelector('header [title=Run]').click()
          queueMicrotask(() => document.querySelector('header [title=Stop]').click())
        })
        await p.getByText('Stopped', { exact: true }).first().waitFor()
        await title('Run')
        await temperature('49.35')
        await click('Hole')
        await temperature('57.82')
        await p.getByLabel('Restraint').selectOption('fixed')
        p.once('dialog', (d) => d.accept())
        await click('Transfer to FEM')
        await p.getByText(/Element ΔT/).waitFor()
        await click('Solve')
        await p.getByText('100%', { exact: true }).waitFor()
        await title('ELECTROTHERMAL')
        await temperature('57.82')
        await click('Clear reference')
        await p.locator('header select').selectOption('ko')
        await p.getByText('전기·열 연성 해석').waitFor()
        await temperature('57.82')
        for (const width of [1024, 768, 390]) {
          await p.setViewportSize({ width, height: 844 })
          const main = p.locator('main.et')
          assert(await main.evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        }
        await p.screenshot({ path: 'test-results/et-mobile.png' })
        await p.setViewportSize({ width: 1440, height: 940 })
        await p.locator('main.et').evaluate((n) => (n.scrollTop = 0))
      },
      dynamics: async ({ p, title, click }) => {
        await title('DYNAMICS')
        await p.getByText('4.756 Hz', { exact: true }).first().waitFor()
        await click('Acceleration')
        await click('Building')
        await p.locator('.dy-eigen').nth(2).click()
        await click('Single')
        await p.getByText('5.033 Hz', { exact: true }).first().waitFor()
        await title('Save')
        await title('HOME')
        await p.locator('.wide').first().click()
        await title('DYNAMICS')
        await p.getByText('5.033 Hz', { exact: true }).first().waitFor()
        await click('Machine')
        await p.getByText('4.756 Hz', { exact: true }).first().waitFor()
        const dl = p.waitForEvent('download')
        await click('CSV')
        await dl
        await p.locator('header select').selectOption('ko')
        await p.getByText('구조 진동 해석').waitFor()
        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.dy').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      dynamics21: async ({ p, title, click }) => {
        await title('DYNAMICS')
        await click('Frequency response')
        await p.getByText('Compliance', { exact: true }).waitFor()
        await click('Base motion')
        await p.getByText('Transmissibility', { exact: true }).waitFor()
        const dl = p.waitForEvent('download')
        await click('CSV')
        await dl
        await click('Point force')
        await click('Use peak in time response')
        await p.locator('.dy-mode').waitFor()
        assert.equal(await p.getByLabel('Drive', { exact: true }).inputValue(), 'sine')
        await click('Frequency response')
        await p.locator('.dy-chart').first().waitFor()

        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.dy').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      dynamics22: async ({ p, title, click }) => {
        await title('DYNAMICS')
        await click('Signal analysis')
        const file = p.locator('.dy input[type=file]')
        await file.setInputFiles({
          name: 'test.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from(
            't_s,a_m_s2\n' +
              Array.from(
                { length: 256 },
                (_, i) => i / 256 + ',' + Math.sin((2 * Math.PI * i) / 16),
              ).join('\n'),
          ),
        })
        await p.getByText('16 Hz', { exact: true }).first().waitFor()
        await click('PSD')
        await title('Save')
        await title('HOME')
        await p.locator('.wide').first().click()
        await title('DYNAMICS')
        await click('Signal analysis')
        await p.getByText('16 Hz', { exact: true }).first().waitFor()
        await file.setInputFiles({
          name: 'invalid.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from('bad'),
        })
        await p.locator('.dy [role=alert]').waitFor()
        await click('Remove record')
        await p.locator('.dy-chart').waitFor()
        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.dy').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      dynamics23: async ({ p, title, click }) => {
        await title('DYNAMICS')
        await click('Fatigue')
        await p.locator('.dy tbody tr').first().waitFor()
        const dl = p.waitForEvent('download')
        await click('CSV')
        await dl
        const area = p.getByLabel('Area · mm²')
        await area.fill('0.01')
        await area.press('Enter')
        await p.locator('.dy [role=alert]').waitFor()
        await title('Undo')
        await p.locator('.dy tbody tr').first().waitFor()

        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.dy').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      dynamics24: async ({ p, title, click }) => {
        await title('DYNAMICS')
        await click('Design study')
        await click('Explore grid')
        await p.locator('.dy tbody tr').first().waitFor()
        assert.equal(await p.locator('.dy tbody tr').count(), 25)
        const dl = p.waitForEvent('download')
        await click('CSV')
        await dl
        await p.locator('.dy tbody button:enabled').first().click()
        await p.locator('.dy-mode').waitFor()
        await title('Undo')
        await p.getByText('4.756 Hz', { exact: true }).first().waitFor()
        await click('Design study')
        await click('Explore grid')
        await p.locator('.dy tbody tr').first().waitFor()
        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.dy').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      dynamics25: async ({ p, title, click }) => {
        await title('DYNAMICS')
        await click('Compare')
        await click('Pin simulation')
        await p.getByText('Within target', { exact: true }).waitFor()
        const mass = p.getByLabel('m2', { exact: true })
        await mass.fill('97')
        await mass.press('Enter')
        await p.getByText('Above target', { exact: true }).waitFor()
        await click('Estimate lag')
        await p.locator('.dy-chart').first().waitFor()
        for (const format of ['JSON', 'CSV', 'HTML']) {
          const dl = p.waitForEvent('download')
          await click(format)
          const result = await dl
          assert.ok(result.suggestedFilename().endsWith('.' + format.toLowerCase()))
          const data = await readFile(await result.path(), 'utf8')
          if (format === 'JSON') {
            const report = JSON.parse(data)
            assert.equal(report.model.stages[1].mass, 97)
            assert.equal(report.model.validation.baseline.stages[1].mass, 75)
            assert.equal(report.reference.samples.length, 1025)
          }
          if (format === 'HTML') {
            const doc = await b.newPage()
            await doc.setContent(data)
            assert.equal(await doc.locator('polyline').count(), 2)
            assert.equal(await doc.locator('script').count(), 0)
            await doc.getByText('Pinned simulation', { exact: true }).waitFor()
            await doc.close()
          }
          if (format === 'CSV') assert.match(data, /^model_s,reference_relative_s,/)
        }
        await click('Time response')
        const raw = p.waitForEvent('download')
        await click('CSV')
        const path = await (await raw).path()
        await click('Signal analysis')
        await p.locator('.dy input[type=file]').setInputFiles(path)
        await p.getByRole('button', { name: 'Remove record' }).waitFor()
        await click('Compare')
        await p.getByText('Within target', { exact: true }).waitFor()
        assert.equal(
          await p.getByText('Imported CSV', { exact: true }).getAttribute('aria-pressed'),
          'true',
        )
        await click('Pinned simulation')
        await p.getByText('Above target', { exact: true }).waitFor()
        await title('Save')
        await title('HOME')
        await p.locator('.wide').first().click()
        await title('DYNAMICS')
        await click('Compare')
        await p.locator('.dy-chart').first().waitFor()
        await p.locator('header select').selectOption('ko')
        await p.getByText('응답 비교', { exact: true }).first().waitFor()
        await p.locator('.dy-chart').first().waitFor()
        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.dy').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      dynamics26: async ({ p, title, click }) => {
        await title('DYNAMICS')
        await click('Signal analysis')
        const input = p.locator('.dy input[type=file]')
        const file = {
          name: 'axis.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from(
            ['Time;A;Y', ...Array.from({ length: 64 }, (_, i) => [i * 2, -5, i + 2].join(';'))].join(
              '\n',
            ),
          ),
        }
        await input.setInputFiles(file)
        await p.getByLabel('Time unit').selectOption('ms')
        await p.getByLabel('Channel', { exact: true }).selectOption('Y')
        await p.getByLabel('Input unit').selectOption('mg')
        await p.getByLabel('Zero in source units').fill('2')
        await p.getByLabel('Scale factor').fill('2')
        assert.match(await p.getByTestId('preview').innerText(), /500 Hz.*1.23564/)
        await click('Apply record')
        await click('Export SI')
        await title('Save')
        await title('HOME')
        await p.locator('.wide').first().click()
        await title('DYNAMICS')
        await click('Signal analysis')
        await p.getByText(/axis.csv/).waitFor()
        await input.setInputFiles(file)
        await click('Cancel import')
        await p.getByText(/axis.csv/).waitFor()
        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.dy').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      dynamics27: async ({ p, title, click }) => {
        await title('DYNAMICS')
        await click('Signal analysis')
        const f = p.locator('.dy input[type=file]')
        await f.setInputFiles({
          name: 'alias.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from(
            't_s,a_m_s2\n' +
              Array.from({ length: 2049 }, (_, i) => i / 1024 + ',' + Math.cos((i * Math.PI) / 8)).join(
                '\n',
              ),
          ),
        })
        await click('Resample')
        await p.getByLabel('Low pass · Hz').fill('300')
        assert.ok(await p.getByText('Apply filter').isDisabled())
        await p.getByLabel('Low pass · Hz').fill('180')
        await click('Apply filter')
        await click('Filtered CSV')
        await click('Compare')
        await p.getByText(/FIR · 180 Hz/).waitFor()
        await title('Save')
        await title('HOME')
        await p.locator('.wide').first().click()
        await title('DYNAMICS')
        await click('Signal analysis')
        await click('Use raw data')
        await p.getByText('Original samples', { exact: true }).waitFor()
        await title('Undo')
        await p.getByText('Filtered CSV', { exact: true }).waitFor()
        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.dy').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      dynamics28: async ({ p, title, click }) => {
        await title('DYNAMICS')
        await click('Damping estimate')
        await click('Single')
        await p.getByText('Consistent decay', { exact: true }).waitFor()
        const dl = p.waitForEvent('download')
        await click('CSV')
        await dl
        await click('Apply damping')
        await p.locator('.dy-mode').waitFor()
        await title('Undo')
        await click('Damping estimate')
        await p.getByText('Consistent decay', { exact: true }).waitFor()
        await click('Building')
        await p.getByText(/Sustained forcing/).waitFor()
        await click('Single')
        await p.getByText('Consistent decay', { exact: true }).waitFor()

        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.dy').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      dynamics29: async ({ p, title, click }) => {
        await title('DYNAMICS')
        await click('Calibrate')
        await click('Single')
        await click('Compare')
        await click('Pin simulation')
        await p.getByText('Within target', { exact: true }).waitFor()
        const k = p.getByLabel('k1', { exact: true })
        await k.fill('12500')
        await k.press('Enter')
        await click('Calibrate')
        await click('Fit model')
        await p.getByText('Both intervals improved', { exact: true }).waitFor()
        const dl = p.waitForEvent('download')
        await click('CSV')
        await dl
        await click('Apply fit')
        await p.getByText('Within target', { exact: true }).waitFor()
        assert.ok(Math.abs(10000 - Number(await k.inputValue())) < 0.01)
        await title('Undo')
        assert.equal(await k.inputValue(), '12500')
        await click('Calibrate')
        await click('Fit model')
        await p.getByText('Both intervals improved', { exact: true }).waitFor()
        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.dy').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      dynamics30: async ({ p, title, click }) => {
        await title('DYNAMICS')
        await click('3D replay')
        await p.locator('.dy-scene canvas').waitFor()
        const next = p.getByTitle('Next sample', { exact: true })
        await next.click()
        const seek = p.getByLabel('Replay time', { exact: true })
        assert.ok(+(await seek.inputValue()) > 0)
        await click('Play motion')
        await p.getByText('Pause motion', { exact: true }).waitFor()
        await click('Pause motion')
        await click('Mode shape')
        await p.getByLabel('Select mode').selectOption('1')
        await title('Reset camera')
        await p.getByText('m1', { exact: true }).last().click()
        for (const label of ['PNG', 'Motion CSV']) {
          const dl = p.waitForEvent('download')
          await click(label)
          assert.ok((await readFile(await (await dl).path())).length > 500)
        }
        await click('Response')
        await title('Next sample')
        await click('Save playback settings')
        await p.locator('.dy-scene canvas').waitFor()
        await p.locator('header select').selectOption('ko')
        await p.getByText('3D 재생', { exact: true }).waitFor()

        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.dy').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      lab: async ({ p, title, click }) => {
        await title('LAB')
        await p.getByTestId('lab-title').waitFor()
        await click('Pin result')
        const first = p.locator('.lab-input input').first()
        await first.fill('14')
        await first.press('Enter')
        await p.getByText(/Δ /).first().waitFor()
        await title('Undo')
        assert.equal(await first.inputValue(), '12')
        const dl = p.waitForEvent('download')
        await click('CSV')
        await dl
        await title('Save')
        await title('HOME')
        await p.locator('.wide').first().click()
        await title('LAB')
        await p.getByText('Unpin').waitFor()
        for (const group of await p.locator('.plant .dy-tabs button').all()) {
          await group.click()
          for (const b of await p.locator('[data-study]').all()) {
            await b.click()
            assert.equal(await b.getAttribute('aria-pressed'), 'true')
            await p.locator('.plant .dy-chart').first().waitFor()
            assert.equal(await p.locator('.plant [role=alert]').count(), 0)
          }
        }
        await p.locator('header select').selectOption('ko')
        await p.getByRole('heading', { name: '설비 해석실', exact: true }).waitFor()
        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.plant').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      pump51: async ({ p, title, click }) => {
        await title('LAB')
        await click('Pump bench')
        await click('Pin result')
        const file = p.locator('.plant input[type=file]')
        const send = (buffer) =>
          file.setInputFiles({ name: 'pump.csv', mimeType: 'text/csv', buffer: Buffer.from(buffer) })
        await send('broken')
        await p.locator('.plant [role=alert]').waitFor()
        await send('flow_Lps,head_m,efficiency_pct\n2,50,40\n10,42,77\n22,7,48')
        await p.getByText('Imported curve').waitFor()
        await p.getByText(/Δ /).first().waitFor()
        await title('Save')
        await title('HOME')
        await p.locator('.wide').first().click()
        await title('LAB')
        await p.getByText('Imported curve').waitFor()
        await click('Use example')
        await p.getByText('Example curve').waitFor()
        await title('Undo')
        await p.getByText('Imported curve').waitFor()
      },
      control60: async ({ p, title, click }) => {
        await title('LAB')
        await click('Level control')
        await p.getByLabel('Inspect second').fill('590')
        await p
          .getByText(/590 s ·/)
          .first()
          .waitFor()
        await p.locator('[data-study="60"]').click()
        await click('Inspect selected PI')
        await p.getByRole('heading', { name: 'Sensor fault' }).waitFor()
        await title('Undo')
        await p.getByRole('heading', { name: 'PI comparison' }).waitFor()
        await p.locator('header select').selectOption('ko')
        await click('선택 PI 검토')
        await p.getByRole('heading', { name: '수위 센서 이상' }).waitFor()
      },
      power65: async ({ p, click, title }) => {
        await title('LAB')
        await click('Site power')
        await p.locator('[data-study="65"]').click()
        assert.equal(await p.getByLabel('Night flow · %').count(), 1)
        const bars = p.locator('.bus-time button')
        assert.equal(await bars.count(), 24)
        await bars.nth(19).click()
        assert.equal(await bars.nth(19).getAttribute('aria-pressed'), 'true')
        await p.getByLabel('Import target · kW').fill('0')
        await p.getByLabel('Import target · kW').press('Enter')
        await p.locator('header select').selectOption('ko')
        await p.getByRole('heading', { name: '전력 수지' }).waitFor()
        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.plant').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      matrix70: async ({ p, title, click }) => {
        await title('LAB')
        await click('Resilience')
        await p.locator('[data-study="70"]').click()
        await p.locator('.matrix button').first().waitFor()
        assert.equal(await p.locator('.matrix button').count(), 154)
        await p.locator('.matrix button.pass').first().click()
        await p.getByRole('heading', { name: 'Outage sweep' }).waitFor()
        await click('Inspect worst window')
        await p.getByRole('heading', { name: 'Priority loads' }).waitFor()
        await title('Undo')
        await title('Undo')
        await p.locator('.matrix button').first().waitFor()
        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.plant').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      audit75: async ({ p, title, click }) => {
        await title('LAB')
        await click('Validation')
        const visit = async (n) => p.locator('[data-study="' + n + '"]').click()
        const getFile = async (name) => {
          const event = p.waitForEvent('download')
          await click(name)
          return await event
        }
        const send = async (f, ext, v) =>
          f.setInputFiles({
            name: 'audit.' + ext,
            mimeType: ext === 'csv' ? 'text/csv' : 'application/json',
            buffer: Buffer.from(v),
          })
        const meter = p.getByTestId('meter')
        const text = await readFile(await (await getFile('Meter CSV')).path(), 'utf8')
        await send(meter, 'csv', text.replace('load_kW', 'load_MW'))
        await p.locator('.plant [role=alert]').waitFor()
        await send(meter, 'csv', text.replace('16.2', '19.5'))
        await p.getByText('Imported meter data', { exact: true }).waitFor()
        await visit(72)
        await click('Apply fit to 71')
        await p.getByRole('heading', { name: 'Meter records' }).waitFor()
        await title('Undo')
        await p.getByRole('heading', { name: 'Load calibration' }).waitFor()
        await visit(75)
        await title('Save')
        await title('HOME')
        await p.locator('.wide').first().click()
        await title('LAB')
        await p.getByRole('heading', { name: 'Site audit' }).waitFor()
        const raw = JSON.parse(await readFile(await (await getFile('JSON')).path(), 'utf8'))
        assert.equal(raw.meter[0][1], 19.5)
        assert.equal(raw.result.rows.length, 24)
        await click('Use synthetic data')
        const load = p.locator('input[accept=".json"]')
        await send(load, 'json', JSON.stringify({ ...raw, version: 7 }))
        await p.locator('.plant [role=alert]').waitFor()
        await p.getByText('Synthetic meter data', { exact: true }).waitFor()
        raw.result.rows[0][1] = 4321
        await send(load, 'json', JSON.stringify(raw))
        await p.locator('.plant [role=status]').waitFor()
        await p.getByText('Imported meter data', { exact: true }).waitFor()
        const csv = await readFile(await (await getFile('CSV')).path(), 'utf8')
        assert.equal(Number(csv.split('\n')[1].split(',')[1]), 19.5)
        await title('Undo')
        await p.getByText('Synthetic meter data', { exact: true }).waitFor()
        assert.equal(await p.locator('.plant [role=status]').count(), 0)
        const exampleJSON = await getFile('JSON')
        await exampleJSON.saveAs('test-results/site-audit.json')
        for (const lang of ['en', 'ko']) {
          await p.locator('header select').selectOption(lang)
          const report = await getFile('HTML')
          const html = await readFile(await report.path(), 'utf8')
          const doc = await b.newPage()
          await doc.setContent(html)
          assert.equal(await doc.locator('.hour').count(), 24)
          assert.equal(await doc.locator('script').count(), 0)
          assert.equal(
            await doc.locator('h1').innerText(),
            lang === 'ko' ? '사업장 운전 검토' : 'Site audit',
          )
          await report.saveAs('test-results/site-audit.' + lang + '.html')
          await doc.close()
        }
        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.plant').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
        await p.locator('main.plant').evaluate((n) => (n.scrollTop = 0))
      },
      daily80: async ({ p, title, click }) => {
        await title('LAB')
        await click('Time series')
        const dl = p.waitForEvent('download')
        await click('Series CSV')
        const raw = await readFile(await (await dl).path(), 'utf8')
        const send = (v) =>
          p
            .getByTestId('intervals')
            .setInputFiles({ name: 'week.csv', mimeType: 'text/csv', buffer: Buffer.from(v) })
        await send('bad')
        await p.locator('.plant [role=alert]').waitFor()
        await send(raw.split('\n').slice(0, 289).join('\n'))
        await p.getByText('Imported series · 1 d').waitFor()
        await p.locator('[data-study="80"]').click()
        assert.equal(await p.getByTestId('summary').locator('tbody tr').count(), 1)
        await click('Restore demo')
        await title('Undo')
        await title('Save')
        await title('HOME')
        await p.locator('.wide').first().click()
        await title('LAB')
        await p.getByText('Imported series · 1 d').waitFor()
        const jump = p.getByLabel('Jump to study')
        await jump.selectOption('75')
        const audit = p.waitForEvent('download')
        await click('JSON')
        await p
          .locator('input[accept=".json"]')
          .setInputFiles({
            name: 'site.json',
            mimeType: 'application/json',
            buffer: await readFile(await (await audit).path()),
          })
        await p.locator('.plant [role=status]').waitFor()
        await jump.selectOption('80')
        await p.getByText('Imported series · 1 d').waitFor()
        await click('Restore demo')
        assert.equal(await p.getByTestId('summary').locator('tbody tr').count(), 3)
      },
      supply85: async ({ p, title, click }) => {
        await title('LAB')
        await click('Coupled supply')
        await p.locator('[data-study="85"]').click()
        await p.getByTestId('summary').waitFor()
        const input = p.getByLabel('Outage duration · min')
        await input.fill('51')
        await input.press('Enter')
        await p.locator('.plant [role=alert]').waitFor()
        await title('Undo')
        await p.getByTestId('summary').waitFor()
        await p.locator('header select').selectOption('ko')
        await p.getByRole('heading', { name: '공급 성능 비교' }).waitFor()
        assert.equal(await p.getByTestId('summary').locator('tbody tr').count(), 2)
      },
      choice90: async ({ p, title, click }) => {
        await title('LAB')
        await click('Scenario planning')
        await p.locator('[data-study="90"]').click()
        const row = p.getByTestId('plans').locator('button')
        await row.first().waitFor()
        assert.equal(await row.count(), 8)
        await row.nth(3).click()
        await p.getByRole('heading', { name: 'Service comparison' }).waitFor()
        assert.equal(await p.getByLabel('Preparation time · min').inputValue(), '0')
        await title('Undo')
        await row.first().waitFor()
        await p.locator('header select').selectOption('ko')
        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.plant').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
      },
      facility95: async ({ p, click, title }) => {
        await title('LAB')
        await click('3D facility')
        await p.locator('[data-study="95"]').click()
        await p.locator('[data-yard="95"] canvas').waitFor()
        const time = p.getByLabel('Facility time')
        await click('Jump to outage')
        assert.equal(await time.inputValue(), '204')
        await click('Next gap')
        assert.ok(+(await time.inputValue()) > 204)
        await time.fill('0')
        await click('Play records')
        await p.waitForFunction(
          () => document.querySelector('[aria-label="Facility time"]').valueAsNumber > 0,
        )
        await click('Pause replay')
        await click('PV array')
        await click('Reset view')
        await time.fill('120')
        const dl = p.waitForEvent('download')
        await click('PNG')
        const png = await dl
        assert.ok((await readFile(await png.path())).length > 6000)
        await png.saveAs('test-results/facility95-view.png')
        await p.locator('header select').selectOption('ko')
        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.plant').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
        await p.locator('main.plant').evaluate((n) => (n.scrollTop = 0))
      },
      final100: async ({ p, title, click }) => {
        await click('Facility report')
        const select = p.getByLabel('Jump to study')
        await p.locator('[data-yard="100"] canvas').waitFor()
        assert.equal(await select.locator('option').count(), 70)
        assert.equal(await p.getByTestId('targets').locator('tbody tr').count(), 4)
        const getFile = async (name) => {
          const dl = p.waitForEvent('download')
          await click(name)
          return await dl
        }
        const send = (data) =>
          p.getByTestId('bundle').setInputFiles({
            name: 'sample.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(data)),
          })
        const pack = await getFile('JSON')
        const raw = JSON.parse(await readFile(await pack.path(), 'utf8'))
        assert.equal(raw.step, 100)
        assert.equal(raw.series.length, 864)
        await pack.saveAs('test-results/facility100.json')
        const csv = await getFile('CSV')
        assert.equal((await readFile(await csv.path(), 'utf8')).split('\n').length, 865)
        await csv.saveAs('test-results/facility100.csv')
        await select.selectOption('99')
        const limit = p.getByLabel('Electricity gap · kWh')
        await send({ ...raw, version: 4 })
        await p.locator('.plant [role=alert]').waitFor()
        assert.equal(await limit.inputValue(), '1')
        await send({ ...raw, inputs: { ...raw.inputs, allowBase: 25 } })
        await p.locator('.plant [role=status]').waitFor()
        assert.equal(await limit.inputValue(), '25')
        const back = JSON.parse(await readFile(await (await getFile('JSON')).path(), 'utf8'))
        assert.equal(back.step, 99)
        await title('Undo')
        assert.equal(await limit.inputValue(), '1')
        await select.selectOption('100')
        await send(back)
        await p.locator('.plant [role=status]').waitFor()
        assert.equal(await limit.inputValue(), '25')
        await title('Undo')
        assert.equal(await limit.inputValue(), '1')
        await title('Save')
        await title('HOME')
        await p.locator('.wide').first().click()
        await title('LAB')
        await p.locator('[data-yard="100"] canvas').waitFor()
        for (const lang of ['en', 'ko']) {
          await p.locator('header select').selectOption(lang)
          const download = await getFile('HTML')
          const doc = await b.newPage()
          await doc.setContent(await readFile(await download.path(), 'utf8'))
          assert.equal(await doc.locator('script').count(), 0)
          assert.equal(await doc.locator('svg polyline').count(), 2)
          assert.equal(
            await doc.locator('h1').innerText(),
            lang === 'ko' ? '통합 설비 보고서' : 'Facility report',
          )
          assert.equal(await doc.locator('table').count(), 7)
          await doc.setViewportSize({ width: 390, height: 844 })
          assert(await doc.evaluate(() => document.documentElement.scrollWidth <= 390))
          await doc.setViewportSize({ width: 1100, height: 900 })
          if (lang === 'ko') await doc.screenshot({ path: 'test-results/report100.png' })
          await doc.close()
          await download.saveAs('test-results/facility100.' + lang + '.html')
        }
        await p.setViewportSize({ width: 390, height: 844 })
        assert(await p.locator('main.plant').evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
        await p.locator('main.plant').evaluate((n) => (n.scrollTop = 0))
      },
      labdetail: async ({ p, title }) => {
        await title('LAB')
        await p.getByTestId('lab-title').waitFor()
        await p.locator('.plant summary').first().click()
        await p.locator('.plant tbody tr').first().waitFor()
      },
      review50: async ({ p, title, click }) => {
        await title('LAB')
        await click('Plant operations')
        await p.locator('[data-study="50"]').click()
        await p.getByText('Nominal day', { exact: true }).waitFor()
        assert.equal(await p.locator('.plant-bars button').count(), 24)
        await p.getByLabel('Hour ending 8', { exact: true }).click()
        assert.equal(
          await p.getByLabel('Hour ending 8', { exact: true }).getAttribute('aria-pressed'),
          'true',
        )
        const file = p.locator('.plant input[type=file]')
        const dl = p.waitForEvent('download')
        await click('JSON')
        const archive = JSON.parse(await readFile(await (await dl).path(), 'utf8'))
        assert.equal(archive.trials.rows.length, 200)
        const send = (o) =>
          file.setInputFiles({
            name: 'study.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(o)),
          })
        const drop = p.getByLabel('Loop ΔT · K')
        await send({ ...archive, inputs: { ...archive.inputs, drop: -1 } })
        await p.locator('.plant [role=alert]').waitFor()
        assert.equal(await drop.inputValue(), '5')
        await send({ ...archive, inputs: { ...archive.inputs, drop: 4 } })
        await p.locator('.plant [role=status]').waitFor()
        assert.equal(await drop.inputValue(), '4')
        await title('Undo')
        assert.equal(await drop.inputValue(), '5')
        await p.locator('header select').selectOption('ko')
        const ev = p.waitForEvent('download')
        await click('HTML')
        const report = await ev
        const raw = await readFile(await report.path(), 'utf8')
        const doc = await b.newPage()
        await doc.setContent(raw)
        assert.ok((await doc.locator('h1').innerText()).includes('통합 설비 검토'))
        assert.equal(await doc.locator('script').count(), 0)
        assert.equal(await doc.locator('svg rect').count(), 48)
        await doc.close()
        await report.saveAs('test-results/plant-review.ko.html')
        await p.setViewportSize({ width: 390, height: 844 })
        const body = p.locator('main.plant')
        assert(await body.evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await p.setViewportSize({ width: 1440, height: 940 })
        await body.evaluate((n) => (n.scrollTop = 0))
      },
      transport: async ({ p, title, click, wait }) => {
        await title('TRANSPORT')
        await click('Virtual LiDAR Test Environment')
        await click('Sensor')
        await title('Run')
        await wait(950)
        await title('Pause')
        await p
          .locator('.inspector')
          .getByText(/Road Barrier/)
          .first()
          .waitFor()
        await click('Analysis')
        for (const k of ['JSON', 'Export CSV']) {
          const ev = p.waitForEvent('download')
          await p.locator('.inspector').getByText(k, { exact: true }).click()
          await ev
        }
        await title('Stop')
        await click('Basic Vehicle Physics')
        await click('Vehicle')
        await title('Run')
        await p.keyboard.down('ArrowRight')
        await wait(400)
        await p.keyboard.up('ArrowRight')
        await title('Stop')
        await click('Robotaxi Fleet Operation')
        await click('Mobility')
        await title('Run')
        await wait(500)
        await title('Pause')
        await title('Save')
        await p.locator('header select').selectOption('ko')
        await click('관제')
        await wait(200)
      },
      safety: async ({ p, title, click, wait }) => {
        await title('SAFETY')
        await click('Mechanical Workshop Safety')
        await click('Risk Assessment')
        await click('Identified')
        await p.getByLabel('After L', { exact: true }).fill('2')
        await p.getByText(/20 → 10/).waitFor()
        await p.locator('.inspector').getByText('+ Interlocked Guard', { exact: true }).click()
        await click('Open / triggered')
        await title('Run')
        await p.getByText(/■ Interlock/).waitFor()
        await click('Open / triggered')
        await wait(160)
        assert(await p.getByText(/■ Interlock/).isVisible())
        await click('Reset & restart')
        await click('E-STOP')
        await p.getByText(/■ E-STOP/).waitFor()
        await click('Release')
        await title('Stop')
        await click('PPE')
        await p
          .locator('.inspector')
          .getByRole('button', { name: /Factory Worker ·/ })
          .click()
        await p.locator('.inspector').getByText('Safety Helmet', { exact: true }).last().click()
        await click('Chemical')
        await p.locator('img[alt="Oxidizer"]').waitFor()
        await click('Electrical')
        await click('Identify sources')
        await click('Training')
        await click('JSA · Job steps')
        await click('+ JSA')
        await click('Exam')
        await click('20')
        await click('Next')
        await click('Analysis')
        for (const ext of ['HTML', 'JSON', 'CSV']) {
          const event = p.waitForEvent('download')
          await p.locator('.inspector').getByText(ext, { exact: true }).click()
          const file = await event
          assert(file.suggestedFilename().endsWith(ext.toLowerCase()))
        }
        await click('Fire Evacuation Training')
        await click('Fire')
        await title('Run')
        await wait(750)
        await title('Pause')
        await title('Save')
        await p.locator('header select').selectOption('ko')
        await click('위험성평가')
      },
      building: async ({ p, title, click, wait }) => {
        await title('BUILDING')
        await click('Small Data Center')
        await click('Split plan')
        assert((await p.locator('.canvases > svg').boundingBox()).width > 400)
        await click('Architecture')
        await click('Split X')
        await click('Merge adjacent')
        await click('Building')
        await click('Duplicate')
        await click('Cooling')
        await click('Ventilation')
        await click('Data Center')
        await title('Run')
        await wait(1250)
        await title('Pause')
        await p.getByText('PUE', { exact: true }).first().waitFor()
        await click('Analysis')
        const ev = p.waitForEvent('download')
        await click('Export CSV')
        await ev
        await title('Stop')
        await importTriangle(p, click)
        await p.locator('.tree').filter({ hasText: 'CAD Model' }).first().waitFor()
        await title('Save')
        await p.locator('header select').selectOption('ko')
        await click('에너지')
      },
      robotics: async ({ p, title, click, wait }) => {
        await title('ROBOTICS')
        await p.locator('[accept=".urdf"]').setInputFiles({
          name: 'arm.urdf',
          mimeType: 'application/xml',
          buffer: Buffer.from(
            '<robot name="arm"><link name="base"/><link name="arm"/><joint name="Axis1" type="revolute"><origin xyz="0 1 0" rpy="0 0 0"/><axis xyz="0 0 1"/><parent link="base"/><child link="arm"/><limit lower="-1" upper="1" velocity="1"/></joint></robot>',
          ),
        })
        await p.getByLabel('Axis1 °', { exact: true }).waitFor()
        await click('Cartesian Pick and Place')
        await click('Joint')
        await p.getByLabel('J1 m', { exact: true }).fill('0.1')
        await click('Program')
        await click('Check syntax')
        await click('OK')
        await title('Run')
        await wait(900)
        await title('Pause')
        await click('Analysis')
        const event = p.waitForEvent('download')
        await click('Export CSV')
        await event
        await title('Stop')
        await title('Save')
        await p.locator('header select').selectOption('ko')
        await click('기구학')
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
      if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue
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
