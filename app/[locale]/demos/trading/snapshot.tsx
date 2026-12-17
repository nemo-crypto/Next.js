import { memo } from 'react';
import type { Bar } from '@src/lib/trading/market';

export default memo(function Snapshot({ bars, title }: { bars: Bar[]; title: string }) {
    let low = Infinity;
    let high = -Infinity;
    let peak = 1;
    for (const bar of bars) {
        low = Math.min(low, bar.low);
        high = Math.max(high, bar.high);
        peak = Math.max(peak, bar.volume);
    }
    const y = (price: number) => Math.round(300 - ((price - low) * 280) / (high - low || 1));
    // 每个颜色只生成三条路径，控制首屏 HTML 和 Flight 数据的体积。
    const paths = ['#33d2ab', '#ff7888'].map((color) => ({ color, wick: '', body: '', volume: '' }));
    bars.forEach((bar, i) => {
        const x = Math.round(((i + 0.5) * 960) / bars.length);
        const path = paths[bar.close >= bar.open ? 0 : 1];
        const open = y(bar.open);
        const close = y(bar.close);
        path.wick += `M${x} ${y(bar.high)}V${y(bar.low)}`;
        path.body += `M${x} ${Math.min(open, close)}v${Math.max(2, Math.abs(open - close))}`;
        path.volume += `M${x} 387v-${Math.round((60 * bar.volume) / peak)}`;
    });
    return (
        <svg role="img" aria-label={title} viewBox="0 0 960 390" preserveAspectRatio="none">
            {paths.map((path) => (
                <g key={path.color} stroke={path.color} fill="none">
                    <path d={path.wick} strokeWidth="1.5" />
                    <path d={path.body} strokeWidth="6" />
                    <path d={path.volume} strokeWidth="6" opacity=".55" />
                </g>
            ))}
        </svg>
    );
});
