import BigNumber from 'bignumber.js';

type Level = { price: string; size: string; total: string };

// 模拟深度，最佳档在前。各档数量递增，累计量只用于展示。
export function ladder(mid: number, buy: boolean, unit: number) {
    const center = Math.round(mid * 100);
    const tick = Math.max(1, Math.round(center / 10000));
    const levels: Level[] = [];
    let total = new BigNumber(0);
    for (let i = 1; i <= 6; i++) {
        const cents = center + (buy ? i : -i) * tick;
        if (cents <= 0) break;
        const size = new BigNumber(unit).times(i);
        total = total.plus(size);
        levels.push({ price: (cents / 100).toFixed(2), size: size.toString(), total: total.toString() });
    }
    return levels;
}

export function sweep(levels: Level[], amount: string, feeBps: string, buy: boolean) {
    if (!/^\d{1,8}(\.\d{1,8})?$/.test(amount) || Number(amount) <= 0 ||
        !/^\d{1,3}$/.test(feeBps) || Number(feeBps) > 100) return null;
    let remaining = new BigNumber(amount);
    let value = new BigNumber(0);
    let used = 0;
    for (const level of levels) {
        if (remaining.isZero()) break;
        const fill = BigNumber.minimum(remaining, level.size);
        value = value.plus(fill.times(level.price));
        remaining = remaining.minus(fill);
        used++;
    }
    const filled = new BigNumber(amount).minus(remaining);
    if (filled.isZero()) return null;
    const average = value.div(filled);
    const best = levels[0].price;
    const fee = value.times(feeBps).div(10000);
    return {
        used, filled: filled.toString(), remaining: remaining.toString(),
        average: average.toFixed(4),
        impact: average.minus(best).abs().div(best).times(10000).toFixed(2),
        fee: fee.toFixed(8), net: value.plus(buy ? fee : fee.negated()).toFixed(8),
    };
}
