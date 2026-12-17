import { average, type Bar } from './market';

// 使用最近 20 个收盘价的总体标准差。差值平方避免高价格低波动时的消减误差。
export function bandsAt(bars: Bar[], index: number) {
    if (index < 19 || index >= bars.length) return null;
    const middle = average(bars, index);
    let sum = 0;
    for (let i = index - 19; i <= index; i++) sum += (bars[i].close - middle) ** 2;
    const width = 2 * Math.sqrt(sum / 20);
    return { middle, upper: middle + width, lower: middle - width };
}

export function candleCsv(bars: Bar[]) {
    const rows = ['open_time_utc,open,high,low,close,volume,ma20,upper_2sd,lower_2sd'];
    bars.forEach(({ time, open, high, low, close, volume }, i) => {
        const band = bandsAt(bars, i);
        rows.push([new Date(time * 1000).toISOString(), open, high, low, close, volume,
            band?.middle, band?.upper, band?.lower].join(','));
    });
    return rows.join('\r\n') + '\r\n';
}
