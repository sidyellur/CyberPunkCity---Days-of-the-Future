// Run the opening call, a real approach to the relay, a deduction and a saved continuation.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { prepare, render } from './frames.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const out = process.argv[2] ?? '.';
const url = process.argv[3] ?? 'http://localhost:4179/index.html';
const errors = [];

async function play(phone) {
  const name = phone ? 'touch' : 'desktop';
  const viewport = phone ? { width: 390, height: 844 } : { width: 1280, height: 800 };
  const page = await browser.newPage({ viewport, hasTouch: phone, isMobile: phone });
  await prepare(page);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const hit = sel => phone ? page.tap(sel) : page.click(sel);
  const press = (act, option) => hit('[data-act="' + act + '"]' + (option === undefined ? '' : '[data-o="' + option + '"]'));
  const ready = () => page.waitForFunction(() => window.__city, null, { polling: 100 });
  const shot = async scene => {
    await render(page, 500);
    await page.screenshot({ path: out + '/' + name + '-' + scene + '.png' });
  };
  await page.goto(url);
  await ready();
  await press('new');
  await shot('contact');
  assert(await page.evaluate(() => window.__city.stage.portrait && window.__city.stage.walking));
  await press('answer', 0);
  await page.evaluate(() => window.__city.run(16));
  await hit('#radio');
  await shot('inbox');
  assert.equal(await page.locator('[data-act=answer]').count(), 2);
  await press('field');
  await shot('field');
  assert(await page.isDisabled('[data-act=read]'));

  // Use the physical input paths. In stepped mode advance the normal frame
  // callbacks in 120 ms increments until Elias has covered about 20 metres.
  let touch;
  if (phone) {
    const r = await page.locator('#walk-hold').boundingBox();
    touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x+12, y: r.y+12 }] });
  } else {
    await page.keyboard.down('Shift');
    await page.keyboard.down('w');
  }
  if (process.env.STEP_FRAMES === '1') {
    await page.evaluate(steps => {
      for (let i = 0; i < steps; i++) window.drawFrame(120);
      window.__city.run(0); // refresh the throttled HUD
    }, phone ? 47 : 30);
  } else await page.waitForSelector('[data-act=read]:enabled');
  if (phone) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  else {
    await page.keyboard.up('w');
    await page.keyboard.up('Shift');
  }
  assert(await page.isEnabled('[data-act=read]'));
  await press('read');
  await shot('records');
  await press('deduce', 1);
  await shot('evidence');
  assert.equal(await page.locator('[data-act=answer]').count(), 3);
  await press('answer', 2);
  await hit('[data-act=page][data-k=ask]');
  await hit('[data-act=topic][data-k=secret]');
  await shot('ask');
  await press('hangup');
  await page.reload();
  await ready();
  await press('continue');
  const channel = await page.evaluate(() => window.__city.state.channel);
  assert.deepEqual(channel.history.map(e => e.choice), [0,2]);
  assert.equal(channel.bond, 66);
  assert.equal(channel.heat, 1);
  console.log(name, 'relay, investigation, answer and reload passed');
  await page.close();
}
try {
  await play(false);
  await play(true);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
