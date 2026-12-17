import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

test('static candles, OHLC and deep links work without JavaScript', async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
    try {
        await page.goto('/ko/demos/trading?pair=ETHUSDT&interval=1h');
        await expect(page.getByRole('img', { name: 'ETHUSDT 1h candles and volume' })).toBeVisible();
        await expect(page.getByText(/^O .*Vol/)).toBeVisible();
        await expect(page.getByRole('button', { name: 'Preview only' })).toBeDisabled();
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
        await page.getByRole('link', { name: '4h', exact: true }).click();
        await expect(page).toHaveURL(/ko\/demos\/trading\?pair=ETHUSDT&interval=4h/);
        expect((await page.goto('/demos/trading?interval=invalid'))?.status()).toBe(404);
    } finally {
        await page.close();
    }
});

test('interactive chart, paper preview, replay and mobile navigation', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (msg) => {
        if (/hydration failed|did not match/i.test(msg.text())) errors.push(msg.text());
    });
    await page.goto('/demos/trading');
    const ma = page.getByRole('button', { name: 'MA20' });
    await expect(ma).toBeEnabled();
    await expect(page.locator('canvas').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Preview only' })).toHaveCSS('height', '46px');
    await page.getByLabel(/Limit price/).fill('12');
    const chart = page.locator('canvas').first();
    const box = await chart.boundingBox();
    if (!box) throw Error('Missing chart');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByLabel(/Limit price/)).not.toHaveValue('12');
    await ma.click();
    await expect(ma).toHaveAttribute('aria-pressed', 'false');
    await page.getByLabel(/Limit price/).fill('100.25');
    await page.getByLabel(/Quantity/).fill('2');
    await expect(page.getByText('Notional · 200.50 USDT')).toBeVisible();
    await page.getByRole('button', { name: 'Sell' }).click();
    await page.getByRole('button', { name: 'Preview only' }).click();
    await expect(page.getByText('Sell 2 BTC @ 100.25 USDT')).toBeVisible();
    await page.getByLabel(/Quantity/).fill('-1');
    await expect(page.getByRole('button', { name: 'Preview only' })).toBeDisabled();
    await page.getByRole('button', { name: 'Start replay' }).click();
    await expect(page.getByText(/Sample replay/)).toBeVisible();
    await page.getByRole('button', { name: 'Pause' }).click();
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByText(/Sample snapshot/)).toBeVisible();
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole('link', { name: 'SOL/USDT' }).click();
    await expect(page.getByRole('heading', { name: 'SOLUSDT' })).toBeVisible();
    await expect(ma).toBeEnabled();
    await expect(page.getByLabel(/Quantity/)).toHaveValue('0.01');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
});

test('history, replay, bracket orders and instrument isolation', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/demos/trading');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const older = button('Load earlier');
    await older.click();
    await expect(page.getByText('240 candles')).toBeVisible();
    await button('Start replay').click();
    await expect(older).toBeDisabled();
    await button('Pause').click();
    await button('Reset').click();
    await expect(page.getByText('240 candles')).toBeVisible();
    for (let i = 0; i < 3; i++) await older.click();
    await expect(page.getByText('600 candles')).toBeVisible();
    await expect(older).toBeDisabled();
    await button('Take profit / Stop loss').click();
    await page.getByLabel(/Limit price/).fill('100');
    await page.getByLabel(/Quantity/).fill('2');
    await page.getByLabel(/Take profit ·/).fill('110');
    await page.getByLabel(/Stop loss ·/).fill('95');
    await expect(page.getByText('Reward / risk · 2.00')).toBeVisible();
    await button('Preview only').click();
    await expect(page.getByText(/TP 110 · SL 95/)).toBeVisible();
    await button('Sell').click();
    await expect(button('Preview only')).toBeDisabled();
    await expect(page.getByText('Sell requires target < limit < stop.')).toBeVisible();
    await page.getByRole('link', { name: 'ETH/USDT' }).click();
    await expect(page.getByText('120 candles')).toBeVisible();
    await expect(button('Take profit / Stop loss')).toHaveAttribute('aria-expanded', 'false');
    expect(errors).toEqual([]);
});

test('desktop plot grows with expanded ticket without changing mobile chart height', async ({ page }) => {
    await page.goto('/demos/trading');
    const toggle = page.getByRole('button', { name: 'Take profit / Stop loss' });
    await expect(toggle).toBeEnabled();
    const plot = page.locator('canvas').first();
    const height = () => plot.evaluate((node) => node.getBoundingClientRect().height);
    const collapsed = await height();
    await toggle.click();
    await expect.poll(height).toBeGreaterThan(collapsed);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(height).toBeLessThan(351);
    const mobile = await height();
    await toggle.click();
    await expect.poll(height).toBe(mobile);
});

test('chart startup failure leaves the server chart and a way to reload', async ({ page }) => {
    await page.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = () => {
            throw new Error('Canvas unavailable');
        };
    });
    await page.goto('/demos/trading');
    await expect(page.getByRole('main').getByRole('alert')).toContainText('Interactive chart unavailable');
    await expect(page.getByRole('img', { name: /BTCUSDT 15m/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Preview only' })).toBeDisabled();
    await expect(page.getByRole('link', { name: 'Reload chart' })).toBeVisible();
});

test('mobile depth, price selection, partial fill and local alert isolation', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/demos/trading');
    const toggle = page.getByRole('button', { name: 'Simulated depth & fills' });
    await expect(page.getByLabel('Market size')).toHaveCount(0);
    await toggle.click();
    const ask = page.getByRole('button', { name: /from asks/ }).last();
    const price = await ask.locator('span').first().innerText();
    await ask.click();
    await expect(page.getByLabel(/Limit price/)).toHaveValue(price);
    await page.getByText('Alert at limit').click();
    await expect(page.getByText('Watching ' + price + ' USDT')).toBeVisible();
    await page.getByLabel('Market size').fill('1');
    await expect(page.getByText(/Unfilled 0.79 BTC/)).toBeVisible();
    await page.getByText('Sell bids').click();
    await expect(page.getByText(/^Receive ·/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await page.getByRole('link', { name: 'ETH/USDT' }).click();
    await expect(page.getByRole('heading', { name: 'ETHUSDT' })).toBeVisible();
    await expect(page.getByText(/Watching/)).toHaveCount(0);
    await expect(page.getByLabel('Market size')).toHaveCount(0);
});

test('immediate pause preserves the replay source across resume and step', async ({ page }) => {
    await page.goto('/demos/trading');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await expect(button('Start replay')).toBeEnabled();
    await page.evaluate(async () => {
        for (const name of ['Start replay', 'Pause', 'Resume', 'Pause']) {
            Array.from(document.querySelectorAll('main button')).find(b => b.textContent === name)?.dispatchEvent(
                new MouseEvent('click', { bubbles: true })
            );
            await Promise.resolve();
        }
    });
    await expect(page.getByText('90 candles')).toBeVisible();
    await button('Step').click();
    await expect(page.getByText('91 candles')).toBeVisible();
    await page.getByLabel('Replay speed').selectOption('4');
    await button('Resume').click();
    await expect(page.getByText('120 candles')).toBeVisible({ timeout: 15000 });
    await expect(button('Start replay')).toBeEnabled();
});

test('bands follow replay, export excludes future bars and includes paginated history after reset', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/demos/trading');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    async function exportRows(mode: string) {
        const pending = page.waitForEvent('download');
        await button('Export CSV').click();
        const file = await pending;
        expect(file.suggestedFilename()).toMatch(new RegExp('^BTCUSDT-15m-' + mode + '-[0-9]+[.]csv$'));
        return (await readFile(await file.path(), 'utf8')).trim().split('\r\n').slice(1);
    }
    await button('BB20').click();
    await expect(button('BB20')).toHaveAttribute('aria-pressed', 'true');
    await button('Load earlier').click();
    await expect(page.getByText('240 candles')).toBeVisible();
    await button('Step').click();
    const replay = await exportRows('replay');
    expect(replay).toHaveLength(211);
    await button('Reset').click();
    const all = await exportRows('sample');
    expect(all).toHaveLength(240);
    expect(replay.slice(0, 210)).toEqual(all.slice(0, 210));
    expect(replay[210].split(',')[0]).toBe(all[210].split(',')[0]);
    expect(Number(replay[210].split(',')[5])).toBe(Number(all[210].split(',')[5]) / 4);
    await button('BB20').click();
    await expect(button('BB20')).toHaveAttribute('aria-pressed', 'false');
    expect(errors).toEqual([]);
});
