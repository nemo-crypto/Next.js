import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { LineChart as EChartsLine, CandlestickChart } from 'echarts/charts';
import { GridComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([EChartsLine, CandlestickChart, GridComponent, CanvasRenderer]);

const axisLine = { show: true, lineStyle: { color: '#EBEDEF', width: 1 } };
const axisLabel = { color: '#828C9B', fontSize: 12, fontWeight: 400 };
const tickFormat = {
    HOUR_1: { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
    DAY_1: { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
    YEAR_3: { month: 'short', year: 'numeric' },
};
const dayFormat = { day: 'numeric', month: 'short' };

export default function LineChart({ series, range, locale, isLine = true }) {
    const container = useRef(null);
    const chart = useRef(null);

    useEffect(() => {
        const element = container.current;
        const instance = echarts.init(element);
        chart.current = instance;
        let resizeFrame;
        const resize = () => {
            cancelAnimationFrame(resizeFrame);
            resizeFrame = requestAnimationFrame(() => instance.resize());
        };
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
        if (observer) observer.observe(element);
        else window.addEventListener('resize', resize);

        return () => {
            if (observer) observer.disconnect();
            else window.removeEventListener('resize', resize);
            cancelAnimationFrame(resizeFrame);
            instance.dispose();
            chart.current = null;
        };
    }, []);

    useEffect(() => {
        const labels = new Intl.DateTimeFormat(locale, tickFormat[range] || dayFormat);
        chart.current.setOption({
            animation: false,
            grid: { left: 0, right: 0, bottom: '5%', top: '5%', outerBoundsMode: 'same' },
            xAxis: {
                type: 'category',
                boundaryGap: true,
                axisTick: { show: false },
                axisLine,
                axisLabel: {
                    ...axisLabel,
                    margin: 13,
                    hideOverlap: true,
                    formatter: value => labels.format(Number(value)),
                },
                data: series.timestamps,
            },
            yAxis: {
                type: 'value',
                position: 'right',
                scale: true,
                ...series.bounds,
                axisLine,
                axisTick: { show: false },
                splitLine: axisLine,
                axisLabel,
            },
            series: [isLine ? {
                type: 'line',
                data: series.values,
                symbol: series.values.length === 1 ? 'circle' : 'none',
                sampling: 'lttb',
                itemStyle: { color: '#E6AA1E' },
                lineStyle: { width: 2 },
            } : {
                type: 'candlestick',
                data: series.values,
            }],
        }, { notMerge: true });
    }, [series, range, locale, isLine]);

    return <div ref={container} id="chartId" style={{ width: '100%', height: '100%' }} />;
}
