const assert = require('node:assert/strict');
const { test } = require('node:test');
const { load } = require('./helpers.cjs');
const { templateFixture } = load('src/lib/template-fixtures.ts');

test('template conversion follows the supplied pair and amount', () => {
    const query = new URLSearchParams({ base: 'eth', quote: 'usd', amount: '2' });
    const result = templateFixture('exchange-web-gateway/converter/calculator', query);
    assert.equal(result.data.amount, 4800);
    assert.equal(result.data.rate, 2400);
    query.set('quote', 'unknown');
    assert.equal(templateFixture('exchange-web-gateway/converter/calculator', query).data, null);
});

test('template data has no session, order, funding or arbitrary proxy endpoint', () => {
    for (const route of [
        'arcade-web/current/ppJoin',
        'exchange-web-gateway/auto-invest/order',
        'exchange-web-gateway/auto-invest/update-order',
        'fe-co-api/activity_land/sign',
        'https://example.com',
    ]) assert.equal(templateFixture(route, new URLSearchParams()), undefined);
});
