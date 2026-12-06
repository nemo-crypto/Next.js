// 仅用于本地验收；不包含真实账号、凭证或订单操作。
import http from 'node:http';

const rawPort = process.env.MOCK_PORT || '9099';
const port = Number(rawPort);
if (!/^\d+$/.test(rawPort) || port > 65535) {
    console.error('MOCK_PORT 必须是 0 到 65535 的十进制整数，0 表示自动选择可用端口。');
    process.exit(1);
}

const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let data = {};
    if (url.pathname.endsWith('/getCoinIntroduction')) {
        const coinName = url.searchParams.get('coinName') || 'BTC';
        data = { etf: false, commonCoinInfo: { coinName, coinFullName: coinName === 'BTC' ? 'Bitcoin' : coinName, description: 'Public market information for testing.<img src="/invalid-test-image" onerror="window.__xssExecuted=true"><a href="javascript:window.__xssExecuted=true">Unsafe link</a><script>window.__xssExecuted=true</script>', website: 'https://example.com', tokensIssued: '100' }, marketInfo: { currentPrice: '82000', increase: '0.01' } };
    } else if (url.pathname.endsWith('/coin/list')) data = { baseCoins: [] };
    else if (url.pathname.endsWith('/converter/mainInfo')) data = { baseCoin: { name: 'BTC', fullName: 'Bitcoin', amount: 1 }, quoteCoin: { name: 'USD', fullName: 'US Dollar', sign: '$' }, baseToQuoteRate: 82000, moreCryptocurrency: [], moreCryptocurrencyExchangeRate: [], moreFiat: [], moreAmount: [] };
    else if (url.pathname.includes('/activity_land/detail/')) data = { title: 'Test campaign', depict: 'Public campaign information', seoContent: { seoTitle: 'Test campaign', seoDes: 'Public campaign information' }, content: [], backPic: {} };
    // 仅允许受控的本地浏览器验收来源，不影响真实 API 的 CORS 策略。
    if (req.headers.origin === 'http://127.0.0.1:3100') res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ code: 0, data }));
});
server.on('error', error => {
    console.error(error.code === 'EADDRINUSE'
        ? `模拟 API 的端口 ${port} 已被占用。可通过 MOCK_PORT 指定其他端口，并同步修改测试使用的 API 地址。`
        : `模拟 API 启动失败：${error.message}`);
    process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
    console.log(`Mock backend ready at http://127.0.0.1:${server.address().port}`);
});
