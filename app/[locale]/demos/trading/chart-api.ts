// 明确异步分包的导出边界，避免把整个库的命名空间交给调用方。
export { createChart, CandlestickSeries, HistogramSeries, LineSeries } from 'lightweight-charts';

import { LineSeries, type IChartApi, type UTCTimestamp } from 'lightweight-charts';
import { bandsAt, candleCsv } from '@src/lib/trading/analysis';
import type { Bar } from '@src/lib/trading/market';

export function createBands(chart: IChartApi) {
    const options = { lineWidth: 1, priceLineVisible: false, lastValueVisible: false } as const;
    const upper = chart.addSeries(LineSeries, { ...options, color: '#82b6ff' });
    const lower = chart.addSeries(LineSeries, { ...options, color: '#bca2ff' });
    return {
        update(bars: Bar[], reset: boolean) {
            if (reset) {
                const points = bars.slice(19).map((bar, i) => ({
                    time: bar.time as UTCTimestamp, ...bandsAt(bars, i + 19)!,
                }));
                upper.setData(points.map(({ time, upper: value }) => ({ time, value })));
                lower.setData(points.map(({ time, lower: value }) => ({ time, value })));
                return;
            }
            const band = bandsAt(bars, bars.length - 1);
            if (!band) return;
            const time = bars[bars.length - 1].time as UTCTimestamp;
            upper.update({ time, value: band.upper });
            lower.update({ time, value: band.lower });
        },
        remove() {
            chart.removeSeries(upper);
            chart.removeSeries(lower);
        },
    };
}

export function downloadCandles(bars: Bar[], name: string) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([candleCsv(bars)], { type: 'text/csv;charset=utf-8' }));
    link.download = name + '.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
