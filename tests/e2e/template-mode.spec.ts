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
