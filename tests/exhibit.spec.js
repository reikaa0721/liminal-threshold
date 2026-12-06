import { expect, test, devices } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const stage = page => page.locator('.stage');

async function capture(page) {
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 PNG' }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toMatch(/^liminal-.+-\d+\.png$/);
  const png = await readFile(await download.path());
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(png.readUInt32BE(16)).toBeGreaterThan(200);
  expect(png.readUInt32BE(20)).toBeGreaterThan(200);
  return png;
}

async function assertArtwork(page, png, minLit = 140) {
  const stats = await page.evaluate(async data => {
    const file = await fetch('data:image/png;base64,' + data);
    const bitmap = await createImageBitmap(await file.blob());
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 100;
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0, 160, 100);
    const pixels = context.getImageData(0, 0, 160, 100).data;
    let lit = 0, dark = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (Math.max(...pixels.subarray(i, i + 3)) > 75) lit++;
      if (Math.max(...pixels.subarray(i, i + 3)) < 30) dark++;
    }
    return { lit, dark };
  }, png.toString('base64'));
  expect(stats.lit).toBeGreaterThan(minLit);
  expect(stats.dark).toBeGreaterThan(1000);
}

test('WebGL renders the exhibit and three previews without runtime errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' || /WebGL initialisation failed|INVALID_OPERATION/.test(message.text())) errors.push(message.text());
  });
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-renderer', 'GPU / WEBGL 2');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/FLOW\s*STATE/);
  for (const image of await page.locator('.scene-card img').all()) {
    await expect.poll(() => image.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  }
  await assertArtwork(page, await capture(page));
  expect(errors).toEqual([]);
});

test('scene index, pagination, keyboard and about dialog work', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Event Horizon/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/EVENT\s*HORIZON/);
  await page.getByRole('button', { name: '下一个场景' }).click();
  await expect(page.getByRole('button', { name: /After Bloom/ })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('body')).toHaveAttribute('data-scene', 'flow-state');
  await page.getByRole('button', { name: '上一个场景' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-scene', 'after-bloom');
  await page.getByRole('button', { name: '关于' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('parameters, reset, panel toggle, drag and PNG export affect the rendered frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('console', message => {
    if (/INVALID_OPERATION|feedback loop/.test(message.text())) errors.push(message.text());
  });
  await page.goto('/');
  await page.getByRole('button', { name: '收起参数' }).click();
  await expect(page.getByRole('complementary')).toBeHidden();
  await page.getByRole('button', { name: '调节' }).click();
  const before = await capture(page);
  await page.locator('#density').fill('.21');
  await expect(page.locator('#density-value')).toHaveText('21%');
  const changed = await capture(page);
  expect(changed.equals(before)).toBe(false);
  await page.getByRole('button', { name: '重置' }).click();
  await expect(page.locator('#density-value')).toHaveText('76%');
  const bounds = await page.locator('#art').boundingBox();
  const x = bounds.x + bounds.width * .58, y = bounds.y + bounds.height * .42;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 150, y + 29, { steps: 4 });
  await page.mouse.up();
  const disturbed = await capture(page);
  expect(disturbed.equals(before)).toBe(false);
  await assertArtwork(page, disturbed);
  expect(errors).toEqual([]);
});

test('immersive mode enters and exits with visible controls', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '全屏', exact: true }).click();
  await expect(page.getByRole('button', { name: '退出全屏' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /场景索引/ })).toBeHidden();
  await page.getByRole('button', { name: '退出全屏' }).click();
  await expect(page.getByRole('heading', { name: /场景索引/ })).toBeVisible();
});

test.describe('small touchscreen', () => {
  const { viewport, deviceScaleFactor, isMobile, hasTouch, userAgent } = devices['Pixel 7'];
  test.use({ viewport, deviceScaleFactor, isMobile, hasTouch, userAgent, reducedMotion: 'reduce' });
  test('touch drag, responsive controls, and scene selection', async ({ page, context }) => {
    await page.goto('/');
    await expect(stage(page)).toHaveAttribute('data-renderer', 'GPU / WEBGL 2');
    await expect(page.getByRole('complementary')).toBeHidden();
    const { width, viewportWidth, canvasWidth } = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
      canvasWidth: document.querySelector('canvas').width,
    }));
    expect(width).toBe(viewportWidth);
    expect(canvasWidth).toBeLessThan(viewportWidth * 1.36);
    await page.getByRole('button', { name: '调节' }).tap();
    await expect(page.getByRole('complementary')).toBeVisible();
    await page.getByRole('button', { name: '收起参数' }).tap();
    await expect(page.getByRole('complementary')).toBeHidden();
    await page.getByRole('button', { name: '调节' }).tap();
    const before = await capture(page);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 104, y: 260 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 225, y: 265 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    expect((await capture(page)).equals(before)).toBe(false);
    const bloom = page.getByRole('button', { name: /After Bloom/ });
    await bloom.scrollIntoViewIfNeeded();
    await bloom.tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/AFTER\s*BLOOM/);
  });
});

test('falls back to an interactive 2D canvas without WebGL', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : get.call(this, type, ...args);
    };
  });
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-renderer', 'CANVAS 2D');
  await page.getByRole('button', { name: /After Bloom/ }).click();
  await expect(page.locator('body')).toHaveAttribute('data-scene', 'after-bloom');
  await assertArtwork(page, await capture(page), 60);
});

test('pausing holds the composition and immersive navigation remains available', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '暂停动画' }).click();
  await expect(page.locator('#fps')).toHaveText('已暂停');
  const first = await capture(page);
  const held = await capture(page);
  expect(held.equals(first)).toBe(true);
  await page.getByRole('button', { name: '全屏', exact: true }).click();
  const nav = page.getByRole('group', { name: '沉浸模式场景导航' });
  await nav.getByRole('button', { name: '下一个场景' }).click();
  await expect(nav).toContainText('Event Horizon');
  await nav.getByRole('button', { name: '继续动画' }).click();
  await expect(nav.getByRole('button', { name: '暂停动画' })).toBeVisible();
});

test('rapid scene changes settle on the last selection and export that work', async ({ page }) => {
  await page.goto('/');
  await page.locator('.scene-card').evaluateAll(async cards => {
    cards[1].click();
    await new Promise(resolve => requestAnimationFrame(resolve));
    await new Promise(resolve => requestAnimationFrame(resolve));
    cards[0].click();
    cards[2].click();
  });
  await expect(page.locator('#art')).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/AFTER\s*BLOOM/);
  await expect(page.locator('#art')).not.toHaveAttribute('aria-busy');
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 PNG' }).click();
  expect((await downloadEvent).suggestedFilename()).toMatch(/^liminal-after-bloom-/);
});
