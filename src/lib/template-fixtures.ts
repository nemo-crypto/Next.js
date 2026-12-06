// Fixed illustrative data for the local template. There is no account or write storage.
const coins = {
    BTC: { name: 'BTC', fullName: 'Bitcoin', usd: 82000 },
    ETH: { name: 'ETH', fullName: 'Ethereum', usd: 2400 },
    USD: { name: 'USD', fullName: 'US Dollar', usd: 1, fiat: true, sign: '$' },
};
type Coin = keyof typeof coins;
function findCoin(value: string) {
    const symbol = value.toUpperCase();
    return Object.hasOwn(coins, symbol) ? coins[symbol as Coin] : undefined;
}
const tokenList = [coins.BTC, coins.ETH];
const flexible = { coin: 'btc', baseCoin: 'btc', rate: 1.5, campaignType: 0, totalCap: 10, minAmount: 0.01 };
const fixed = { baseCoin: 'btc', lockCoin: 'btr', rate: 2, period: 30 };
const emptyPage = { data: [], totalCount: 0, total: 0 };

function conversion(key: string) {
    const match = /^(?:(\d+(?:\.\d+)?)-)?([a-z]+)-to-([a-z]+)$/i.exec(key);
    if (!match) return null;
    const baseCoin = findCoin(match[2]);
    const quoteCoin = findCoin(match[3]);
    const amount = Number(match[1] || 1);
    if (!baseCoin || !quoteCoin || !Number.isFinite(amount)) return null;
    const rate = baseCoin.usd / quoteCoin.usd;
    const converted = rate * amount;
    if (!Number.isFinite(converted)) return null;
    return { baseCoin: { ...baseCoin, amount, fiat: 'fiat' in baseCoin },
        quoteCoin: { ...quoteCoin, amount: converted, fiat: 'fiat' in quoteCoin },
        amount: converted, rate, baseToQuoteRate: rate,
        moreCryptocurrency: [], moreCryptocurrencyExchangeRate: [], moreFiat: [], moreAmount: [] };
}

export function templateFixture(path: string, query: URLSearchParams): { code: number; data: unknown } | undefined {
    const ok = (data: unknown, code = 0) => ({ code, data });
    switch (path) {
        case 'exchange-web-gateway/tokenInfo/getCoinIntroduction': {
            const coin = findCoin(query.get('coinName') ?? 'BTC');
            return ok(coin && !('fiat' in coin) ? {
                etf: false,
                commonCoinInfo: { coinName: coin.name, coinFullName: coin.fullName,
                    description: `${coin.fullName} market page using illustrative prices supplied with this template.` },
                marketInfo: { currentPrice: String(coin.usd), increase: '0.01' },
            } : null);
        }
        case 'exchange-web-gateway/coin/list':
            return ok({ baseCoins: tokenList.map(coin => ({ coinName: coin.name, isOn: true })) });
        case 'exchange-web-gateway/converter/mainInfo':
            return ok(conversion(query.get('key') ?? 'BTC-to-USD'));
        case 'exchange-web-gateway/converter/calculator':
            return ok(conversion(`${query.get('amount') ?? '1'}-${query.get('base') ?? 'BTC'}-to-${query.get('quote') ?? 'USD'}`));
        case 'exchange-web-gateway/converter/openCoinName':
        case 'exchange-web-gateway/converter/topCryptoAssets':
            return ok(tokenList);
        case 'exchange-web-gateway/converter/fiatName':
            return ok([coins.USD]);
        case 'exchange-web-gateway/converter/historyPrice':
            return ok({ list: [], rose: 0 });
        case 'exchange-web-gateway/how-to-buy/coin-info':
            return ok({ spotSymbol: [], futuresSymbol: [], etfSymbol: [] });
        case 'arcade-web/current/campaignList': {
            const coin = query.get('coin')?.toLowerCase();
            const data = coin && coin !== flexible.coin ? [] : [flexible];
            return ok({ data, totalCount: data.length });
        }
        case 'arcade-web/current/coinList':
        case 'arcade-web/increaseAct/increaseActCoins':
            return ok(['btc']);
        case 'arcade-web/current/campaignDetailName':
            return ok(flexible);
        case 'arcade-web/current/behaviorList':
        case 'arcade-web/current/currentVipInvestment':
        case 'arcade-web/increaseAct/fixFundRecordByUid':
        case 'arcade-web/increaseAct/lockFixFundRecord':
        case 'exchange-web-gateway/auto-invest/order-list':
        case 'exchange-web-gateway/auto-invest/running-order':
            return ok(emptyPage);
        case 'arcade-web/current/investOverview':
        case 'exchange-web-gateway/auto-invest/overview':
        case 'exchange-web-gateway/auto-invest/coin-colour':
            return ok({});
        case 'arcade-web/increaseAct/lockCoinInvestList':
            return ok({ fixRecords: [fixed] }, 200);
        case 'arcade-web/increaseAct/lockFixProductDetailId':
            return ok({ ...fixed, expectRate: fixed.rate, fixProducts: [] }, 200);
        case 'exchange-web-gateway/auto-invest/list':
            return ok({ data: [{ coin: 'btc', rate30: 0, rate90: 0, rate180: 0, ppRate: 0.015 }], totalCount: 1 });
        case 'exchange-web-gateway/auto-invest/order-rule':
            return ok({ coins: [], frequency: [], balance: 0, maxAmount: 0 });
        case 'exchange-web-gateway/auto-invest/default-invest':
            return ok({ coins: [], amount: '' });
        case 'exchange-web-gateway/auto-invest/recommend':
        case 'exchange-web-gateway/auto-invest/all-coin':
            return ok([]);
        case 'fe-co-api/general/activity_land/detail/sample':
            return ok({ title: 'Sample campaign', depict: 'An example campaign.',
                seoContent: { seoTitle: 'Sample campaign', seoDes: 'An example campaign.' },
                content: [], backPic: {} });
    }
    if (/^languse\/demo-content\/landingpage\/[a-z_]+\.json$/i.test(path)) return ok({});
    return undefined;
}
