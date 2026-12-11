const assert = require('node:assert/strict');
const test = require('node:test');
const { load } = require('./helpers.cjs');

const { buildHistorySeries } = load('src/views/converter/detail/bitcoin-markets/chart-series.ts');
const serialize = value => JSON.parse(JSON.stringify(value));

test('history line keeps timestamps aligned while calculating both axis bounds', () => {
    const series = buildHistorySeries([
        { timestamp: 1_700_000_000_000, close: '12.5' },
        { timestamp: '', close: 1000 },
        { timestamp: '1700000060000', close: null },
        { timestamp: '2023-11-14T22:15:20Z', close: 0 },
        { timestamp: 1_700_000_180_000, close: 7 },
    ]);

    assert.deepEqual(serialize(series), {
        timestamps: [1_700_000_000_000, 1_700_000_120_000, 1_700_000_180_000],
        values: [12.5, 0, 7],
        bounds: { min: 0, max: 12.5 },
    });
});

test('history candlesticks use ECharts order and preserve full wick bounds', () => {
    const series = buildHistorySeries([
        { timestamp: 1, open: '20', close: 10, low: 8, high: 25 },
        { timestamp: 2, open: 15, close: '19', low: 14, high: 22 },
        { timestamp: 3, open: 20, close: 30, low: 21, high: 35 },
    ], false);

    assert.deepEqual(serialize(series), {
        timestamps: [1, 2],
        values: [[20, 10, 8, 25], [15, 19, 14, 22]],
        bounds: { min: 8, max: 25 },
    });
});

test('empty and constant series use automatic bounds', () => {
    assert.deepEqual(serialize(buildHistorySeries([null, { timestamp: 1, close: ' ' }])), {
        timestamps: [], values: [], bounds: {},
    });
    assert.deepEqual(serialize(buildHistorySeries([{ timestamp: 0, close: 7 }]).bounds), {});
});
