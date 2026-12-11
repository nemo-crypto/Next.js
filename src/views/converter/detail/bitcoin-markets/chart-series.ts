type HistoryPoint = {
    timestamp?: unknown;
    open?: unknown;
    close?: unknown;
    low?: unknown;
    high?: unknown;
};

function asNumber(value: unknown) {
    if (typeof value === 'number') return value;
    return typeof value === 'string' && value.trim() ? Number(value) : NaN;
}

export function buildHistorySeries(points: HistoryPoint[], isLine = true) {
    const timestamps: number[] = [];
    const values: (number | [number, number, number, number])[] = [];
    let min = Infinity;
    let max = -Infinity;

    for (const point of points) {
        if (!point) continue;
        const numericTimestamp = asNumber(point.timestamp);
        const timestamp = Number.isNaN(numericTimestamp) && typeof point.timestamp === 'string'
            ? Date.parse(point.timestamp)
            : numericTimestamp;
        const close = asNumber(point.close);
        if (!Number.isFinite(new Date(timestamp).getTime()) || !Number.isFinite(close)) continue;

        if (isLine) {
            values.push(close);
            min = Math.min(min, close);
            max = Math.max(max, close);
        } else {
            const open = asNumber(point.open);
            const low = asNumber(point.low);
            const high = asNumber(point.high);
            if (!Number.isFinite(open) || !Number.isFinite(low) || !Number.isFinite(high)
                || low > Math.min(open, close) || high < Math.max(open, close)) continue;
            values.push([open, close, low, high]);
            min = Math.min(min, low);
            max = Math.max(max, high);
        }
        timestamps.push(timestamp);
    }

    // Flat and empty series use the chart's automatic axis bounds.
    const bounds = min < max ? { min, max } : {};
    return { timestamps, values, bounds };
}

export const emptyHistorySeries = buildHistorySeries([]);
