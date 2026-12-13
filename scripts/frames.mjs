// A full frame can take seconds on software WebGL. When requested, let the
// playtest step the animation clock explicitly instead of queuing GPU work.
const manual = process.env.STEP_FRAMES === '1';
export async function prepare(page) {
  page.setDefaultTimeout(90000);
  if (manual) await page.addInitScript(() => {
    const queue = new Map();
    let id = 0;
    window.requestAnimationFrame = fn => { queue.set(++id, fn); return id; };
    window.cancelAnimationFrame = key => queue.delete(key);
    window.drawFrame = () => {
      const callbacks = [...queue.values()];
      queue.clear();
      const now = performance.now();
      for (const fn of callbacks) fn(now);
    };
  });
}
export async function render(page, ms) {
  if (manual) await page.evaluate(() => window.drawFrame());
  else await page.waitForTimeout(ms);
}
