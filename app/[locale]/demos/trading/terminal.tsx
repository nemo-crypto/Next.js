'use client';

import { useCallback, useMemo, useEffect, useRef, useState } from 'react';
import type { UTCTimestamp } from 'lightweight-charts';
import { isPrice } from '@src/lib/trading/preview';
import Ticket from './ticket';
import Snapshot from './snapshot';
import {
    average,
    unpack,
    historyFor,
    historyLimit,
    barAt,
    applyTick,
    prepend,
    reconcile,
    sample,
    type WireBar,
    type Bar,
    type Pair,
    type Interval,
} from '@src/lib/trading/market';
import { subscribe, type Status } from './feed';
import css from './trading.module.css';

// 仅在浏览器加载交易页模块时预取。失败时保留可读的 SSR 快照。
async function loadChart() {
    try {
        if (!document.createElement('canvas').getContext('2d')) return null;
        return await import('./chart-api');
    } catch {
        return null;
    }
}
const chartModule = typeof window === 'undefined' ? null : loadChart();

type Props = { snapshot: WireBar[] | number; pair: Pair; period: Interval };
const timeOf = (bar: Bar) => bar.time as UTCTimestamp;
const color = (b: Bar) => (b.close >= b.open ? '#33d2ab' : '#ff7888');
const candle = (b: Bar) => ({ ...b, time: timeOf(b) });
const volume = (b: Bar) => ({ time: timeOf(b), value: b.volume, color: color(b) + '72' });
const mean = (bars: Bar[], i: number) => ({ time: timeOf(bars[i]), value: average(bars, i) });

export default function Terminal({ snapshot, pair, period }: Props) {
    const live = typeof snapshot !== 'number';
    const initial = useMemo(
        () => (typeof snapshot === 'number' ? sample(pair, period, snapshot * 1000) : snapshot.map(unpack)),
        [snapshot, pair, period]
    );
    const [count, setCount] = useState(initial.length);
    const [paging, setPaging] = useState<'idle' | 'loading' | 'error'>('idle');
    const host = useRef<HTMLDivElement>(null);
    const [last, setLast] = useState(initial[initial.length - 1]);
    const [price, setPrice] = useState(last.close.toFixed(2));
    const [cursor, setCursor] = useState<Bar>();
    const [status, setStatus] = useState<Status>('Snapshot');
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);
    const [replay, setReplay] = useState<'Start replay' | 'Pause' | 'Resume'>('Start replay');
    const [ma, setMa] = useState(true);
    const controls = useRef<{
        older: () => void;
        mark: (price: string, tp: string, sl: string) => void;
        play: () => void;
        reset: () => void;
        fit: () => void;
        toggle: (on: boolean) => void;
    } | null>(null);
    const levels = useRef<[string, string, string]>([price, '', '']);
    const mark = useCallback((entry: string, tp: string, sl: string) => {
        levels.current = [entry, tp, sl];
        controls.current?.mark(entry, tp, sl);
    }, []);
    useEffect(() => {
        let disposed = false;
        const session = new AbortController();
        setPaging('idle');
        let cleanup = () => {};
        let unsubscribe = () => {};
        setReady(false);
        setFailed(false);
        setMa(true);
        setReplay('Start replay');
        setStatus('Snapshot');
        chartModule
            ?.then((tv) => {
                if (disposed || !host.current) return;
                if (!tv) {
                    setFailed(true);
                    return;
                }
                const chart = tv.createChart(host.current, {
                    autoSize: true,
                    layout: { background: { color: '#101922' }, textColor: '#abbccd', attributionLogo: true },
                    grid: { vertLines: { color: '#1a2936' }, horzLines: { color: '#1a2936' } },
                    timeScale: { timeVisible: period !== '1d', secondsVisible: false },
                    rightPriceScale: { scaleMargins: { top: 0.08, bottom: 0.23 } },
                });
                cleanup = () => chart.remove();
                const sticks = chart.addSeries(tv.CandlestickSeries, {
                    upColor: '#33d2ab',
                    downColor: '#ff7888',
                    wickUpColor: '#33d2ab',
                    wickDownColor: '#ff7888',
                    borderVisible: false,
                });
                const hist = chart.addSeries(tv.HistogramSeries, {
                    priceScaleId: 'vol',
                    priceFormat: { type: 'volume' },
                    priceLineVisible: false,
                    lastValueVisible: false,
                });
                hist.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
                const line = chart.addSeries(tv.LineSeries, {
                    color: '#f9be65',
                    lineWidth: 2,
                    priceLineVisible: false,
                    lastValueVisible: false,
                });
                let current = initial;
                let replaySource = initial;
                const markers = ['Limit', 'TP', 'SL'].map((title, i) =>
                    sticks.createPriceLine({
                        price: initial[initial.length - 1].close,
                        title,
                        color: ['#86acff', '#33d2ab', '#ff7888'][i],
                        lineVisible: false,
                        axisLabelVisible: false,
                        lineWidth: 1,
                    })
                );
                function markLevels(...values: string[]) {
                    markers.forEach((marker, i) => {
                        const visible = isPrice(values[i]);
                        marker.applyOptions({
                            price: visible ? Number(values[i]) : 1,
                            lineVisible: visible,
                            axisLabelVisible: visible,
                        });
                    });
                }
                let cursorTime: number | undefined;
                const update = (bars: Bar[], reset: boolean) => {
                    current = bars;
                    const i = bars.length - 1;
                    if (reset) {
                        setCount(bars.length);
                        sticks.setData(bars.map(candle));
                        hist.setData(bars.map(volume));
                        line.setData(bars.slice(19).map((_, j) => mean(bars, j + 19)));
                        cursorTime = undefined;
                        setCursor(undefined);
                    } else {
                        sticks.update(candle(bars[i]));
                        hist.update(volume(bars[i]));
                        if (i >= 19) line.update(mean(bars, i));
                        if (cursorTime === bars[i].time) setCursor(bars[i]);
                    }
                    setLast(bars[i]);
                };
                update(initial.slice(), true);
                const fit = () => chart.timeScale().fitContent();
                fit();
                let pending = false;
                async function older() {
                    if (pending || current.length >= historyLimit || step) return;
                    pending = true;
                    setPaging('loading');
                    const first = current[0].time;
                    try {
                        const rows = live
                            ? await historyFor(
                                  pair,
                                  period,
                                  AbortSignal.any([session.signal, AbortSignal.timeout(6000)]),
                                  first
                              )
                            : sample(pair, period, first * 1000 - 1);
                        if (disposed) return;
                        const range = chart.timeScale().getVisibleLogicalRange();
                        const combined = prepend(rows, current, period);
                        const offset = combined.length - current.length;
                        update(combined, true);
                        if (range)
                            chart
                                .timeScale()
                                .setVisibleLogicalRange({ from: range.from + offset, to: range.to + offset });
                        setPaging('idle');
                    } catch {
                        if (!disposed) setPaging('error');
                    } finally {
                        pending = false;
                    }
                }
                function receiveSnapshot(bars: Bar[]) {
                    update(reconcile(current, bars, period), true);
                }
                function receiveTick(bar: Bar) {
                    const change = applyTick(current, bar, period);
                    if (change === 'skip') return false;
                    if (change === 'append') setCount(current.length);
                    update(current, change === 'trim');
                    return true;
                }
                let step = 0;
                let timer: number | undefined;
                function reset() {
                    window.clearInterval(timer);
                    timer = undefined;
                    step = 0;
                    update(replaySource, true);
                    fit();
                    setReplay('Start replay');
                }
                function play() {
                    if (timer !== undefined) {
                        window.clearInterval(timer);
                        timer = undefined;
                        setReplay('Resume');
                        return;
                    }
                    if (!step) replaySource = current;
                    const start = replaySource.length - 30;
                    if (!step) {
                        update(replaySource.slice(0, start), true);
                        fit();
                    }
                    setReplay('Pause');
                    timer = window.setInterval(() => {
                        const i = start + Math.floor(step / 4);
                        const target = replaySource[i];
                        const fraction = ((step % 4) + 1) / 4;
                        const close = target.open + fraction * (target.close - target.open);
                        const partial = {
                            ...target,
                            close,
                            high: Math.max(target.open, close),
                            low: Math.min(target.open, close),
                            volume: target.volume * fraction,
                        };
                        receiveTick(fraction === 1 ? target : partial);
                        if (++step === 120) reset();
                    }, 250);
                }
                markLevels(...levels.current);
                controls.current = {
                    older,
                    mark: markLevels,
                    fit,
                    play,
                    reset,
                    toggle: (visible) => line.applyOptions({ visible }),
                };
                if (!live) unsubscribe = () => window.clearInterval(timer);
                chart.subscribeCrosshairMove((event) => {
                    cursorTime = typeof event.time === 'number' ? event.time : undefined;
                    setCursor(barAt(current, cursorTime, period));
                });
                chart.subscribeClick(({ point }) => {
                    if (!point) return;
                    const value = sticks.coordinateToPrice(point.y);
                    if (value && value > 0) setPrice(value.toFixed(2));
                });
                if (live) unsubscribe = subscribe(pair, period, receiveSnapshot, receiveTick, setStatus);
                setReady(true);
            })
            .catch(() => {
                if (disposed) return;
                setFailed(true);
                controls.current = null;
                cleanup();
                cleanup = () => {};
            });
        return () => {
            disposed = true;
            session.abort();
            unsubscribe();
            cleanup();
            controls.current = null;
        };
    }, [initial, live, pair, period]);
    const bar = cursor ?? last;
    return (
        <>
            <div className={css.row}>
                <strong style={{ color: color(last) }}>{last.close.toFixed(2)} USDT</strong>
                <span>
                    {live ? status : replay === 'Start replay' ? 'Sample snapshot' : 'Sample replay'} ·{' '}
                    {new Date(last.time * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC
                </span>
            </div>
            <div className={css.grid}>
                <section>
                    <div className={css.row}>
                        <p>
                            O {bar.open.toFixed(2)}　H {bar.high.toFixed(2)}　L {bar.low.toFixed(2)}　C{' '}
                            {bar.close.toFixed(2)}　Vol {bar.volume.toFixed(2)}
                        </p>
                        <div className={css.actions}>
                            {!live && (
                                <>
                                    <button
                                        disabled={!ready || paging === 'loading'}
                                        onClick={() => controls.current?.play()}
                                    >
                                        {replay}
                                    </button>
                                    <button
                                        disabled={!ready || replay === 'Start replay'}
                                        onClick={() => controls.current?.reset()}
                                    >
                                        Reset
                                    </button>
                                </>
                            )}
                            <button
                                disabled={!ready}
                                aria-pressed={ma}
                                onClick={() => {
                                    controls.current?.toggle(!ma);
                                    setMa(!ma);
                                }}
                            >
                                MA20
                            </button>
                            <button disabled={!ready} onClick={() => controls.current?.fit()}>
                                Fit
                            </button>
                        </div>
                    </div>
                    <div className={css.plot}>
                        {!ready && <Snapshot bars={initial} title={pair + ' ' + period + ' candles and volume'} />}
                        <div ref={host} style={{ visibility: ready ? 'visible' : 'hidden' }} />
                    </div>
                    <div className={css.history}>
                        <button
                            disabled={
                                !ready ||
                                paging === 'loading' ||
                                replay !== 'Start replay' ||
                                count >= historyLimit
                            }
                            onClick={() => controls.current?.older()}
                        >
                            {paging === 'loading'
                                ? 'Loading…'
                                : paging === 'error'
                                  ? 'Retry history'
                                  : 'Load earlier'}
                        </button>
                        <span>{count} candles</span>
                        <time dateTime={new Date(bar.time * 1000).toISOString()}>
                            {cursor ? 'Cursor' : 'Latest'} ·{' '}
                            {new Date(bar.time * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC
                        </time>
                    </div>
                    {paging === 'error' && (
                        <p role="alert">Earlier candles unavailable. Current chart retained.</p>
                    )}
                    {failed && (
                        <p role="alert">
                            Interactive chart unavailable. <a href="">Reload chart</a>
                        </p>
                    )}
                    <noscript>Static chart. Enable JavaScript for zoom, indicators and order preview.</noscript>
                </section>
                <fieldset disabled={!ready}>
                    <Ticket mark={mark} price={price} setPrice={setPrice} pair={pair} />
                </fieldset>
            </div>
        </>
    );
}
