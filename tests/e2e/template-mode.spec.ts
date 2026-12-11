import { expect, test } from '@playwright/test';

test('a fresh template previews the business pages without a backend', async ({ page, request }) => {
    const health = await request.get('/api/health');
    expect(await health.json()).toEqual({ status: 'ok' });
    const robots = await request.get('/robots.txt');
    expect(await robots.text()).toContain('Disallow: /');
    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).not.toContain('<url>');
    const market = await request.get('/api/template-demo/exchange-web-gateway/coin/list');
    expect((await market.json()).data.baseCoins.map((coin: { coinName: string }) => coin.coinName)).toEqual(['BTC', 'ETH']);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
        if (response.url().includes('/api/template-demo/') && !response.ok()) {
            errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
        }
    });

    for (const [path, visible] of [
        ['/', 'DemoExchange'],
        ['/ko', 'DemoExchange'],
        ['/ar', 'DemoExchange'],
        ['/price', 'Bitcoin Price'],
        ['/price/BTC', 'Bitcoin Price'],
        ['/price/ETH', 'Ethereum Price'],
        ['/converter/BTC-to-USD', '1 BTC to USD'],
        ['/converter/2-ETH-to-USD', '2 ETH to USD'],
        ['/flexible-staking', '1.5%'],
        ['/flexible-staking/btc', 'BTC Staking'],
        ['/btr-lockup-staking', '2%'],
        ['/btr-lockup-staking/btc', 'Stake BTR For Lockup Caps'],
        ['/btc-xrp-eth-trading-bot', 'Demo mode'],
        ['/land/sample', 'Sample campaign'],
    ]) {
        const response = await page.goto(path);
        expect(response?.status(), path).toBe(200);
        expect(response?.headers()['x-robots-tag'], path).toContain('noindex');
        await expect(page.locator('body')).toContainText(visible);
    }
    await page.goto('/price');
    await page.getByText('All', { exact: true }).click();
    await page.locator('li').getByText('ETH', { exact: true }).click();
    await expect(page).toHaveURL(/\/price\/ETH$/);
    await expect(page.getByRole('heading', { name: 'Ethereum Price', level: 1 })).toBeVisible();
    await page.goto('/');
    await page.locator('summary').filter({ hasText: 'Languages' }).click();
    await page.locator('a[hreflang="ar"]').click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    expect(errors).toEqual([]);
    expect((await request.post('/api/template-demo/arcade-web/current/ppJoin')).status()).toBe(405);
    expect((await request.get('/api/template-demo/unknown')).status()).toBe(404);
});

test('converter chart keeps the latest range and reuses its canvas on resize', async ({ page }) => {
    let releaseWeek: () => void = () => {};
    let finishWeek: () => void = () => {};
    const weekDelay = new Promise<void>(resolve => { releaseWeek = resolve; });
    const weekFinished = new Promise<void>(resolve => { finishWeek = resolve; });
    const chartErrors: string[] = [];
    page.on('pageerror', error => chartErrors.push(error.message));

    await page.route('**/converter/historyPrice?*', async route => {
        const range = new URL(route.request().url()).searchParams.get('scale');
        const isWeek = range === 'WEEK_1';
        if (isWeek) await weekDelay;
        try {
            await route.fulfill({
                json: { code: 0, data: { list: (isWeek ? [60, 15, 60] : range === 'DAY_1'
                    ? [10, 50, 25] : [5, 10, 15]).map((close, index) => ({
                    close,
                    timestamp: 1_700_000_000_000 + index * 60_000,
                })) } },
            });
        } finally {
            if (isWeek) finishWeek();
        }
    });

    await page.goto('/converter/BTC-to-USD');
    const canvas = page.locator('#chartId canvas');
    const hasPlottedLine = () => canvas.evaluate(element => {
        const surface = element as HTMLCanvasElement;
        const pixels = surface.getContext('2d')!.getImageData(0, 0, surface.width, surface.height).data;
        return pixels.some((value, i) => i % 4 === 0 && value === 230 && pixels[i + 1] === 170 && pixels[i + 2] === 30);
    });

    await expect(canvas).toBeVisible();
    await expect.poll(hasPlottedLine).toBe(true);
    await canvas.evaluate(element => { element.dataset.originalCanvas = 'true'; });

    const slowRequest = page.waitForRequest(request => request.url().includes('scale=WEEK_1'));
    await page.getByRole('button', { name: '1W', exact: true }).click();
    await slowRequest;
    try {
        const day = page.getByRole('button', { name: '24H', exact: true });
        await day.focus();
        await day.press('Enter');
        await expect(day).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('[aria-busy="false"]').filter({ has: canvas })).toBeVisible();
        await expect.poll(hasPlottedLine).toBe(true);
        const dayChart = await canvas.evaluate(element => (element as HTMLCanvasElement).toDataURL());
        releaseWeek();
        await weekFinished;
        await expect.poll(() => canvas.evaluate(element => (element as HTMLCanvasElement).toDataURL())).toBe(dayChart);

        const desktopWidth = await canvas.getAttribute('width');
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(canvas).not.toHaveAttribute('width', desktopWidth!);
        await expect(canvas).toHaveAttribute('data-original-canvas', 'true');
        expect(chartErrors).toEqual([]);
    } finally {
        releaseWeek();
    }
});
