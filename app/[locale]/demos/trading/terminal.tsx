'use client';

import { useCallback, useMemo, useEffect, useRef, useState } from 'react';
import type { UTCTimestamp } from 'lightweight-charts';
import { isPrice, crosses } from '@src/lib/trading/preview';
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
    const [Depth, setDepth] = useState<typeof import('./depth').default>();
    const [depthState, setDepthState] = useState<'closed' | 'open' | 'loading' | 'error'>('closed');
    async function toggleDepth() {
        if (!Depth) {
            setDepthState('loading');
            try {
                const depthModule = await import('./depth');
                setDepth(() => depthModule.default);
            } catch {
                setDepthState('error');
                return;
            }
        }
        setDepthState(depthState === 'open' ? 'closed' : 'open');
    }
    const threshold = useRef<number | null>(null);
    const [notice, setNotice] = useState('');
    const [cursor, setCursor] = useState<Bar>();
    const [status, setStatus] = useState<Status>('Snapshot');
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);
    const [replay, setReplay] = useState<'Start replay' | 'Pause' | 'Resume'>('Start replay');
    const [bands, setBands] = useState(false);
    const [ma, setMa] = useState(true);
    const controls = useRef<{
        older: () => void;
        mark: (price: string, tp: string, sl: string) => void;
        play: (single?: boolean) => void;
        speed: (factor: number) => void;
        reset: () => void;
        fit: () => void;
        bands: (on: boolean) => void;
        download: () => void;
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
        setBands(false);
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
                let overlay: ReturnType<typeof tv.createBands> | undefined;
                let current = initial;
                let replaySource: Bar[] | undefined;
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
                    overlay?.update(bars, reset);
                    setLast(bars[i]);
                };
                update(initial.slice(), true);
                const fit = () => chart.timeScale().fitContent();
                fit();
                let pending = false;
                async function older() {
                    if (pending || current.length >= historyLimit || replaySource) return;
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
                    const previous = current[current.length - 1].close;
                    const change = applyTick(current, bar, period);
                    if (change === 'skip') return false;
                    const target = threshold.current;
                    if (target !== null && crosses(previous, bar.close, target)) {
                        threshold.current = null;
                        setNotice('Crossed ' + target.toFixed(2) + ' USDT');
                    }
                    if (change === 'append') setCount(current.length);
                    update(current, change === 'trim');
                    return true;
                }
                let step = 0;
                let timer: number | undefined;
                let speed = 1;
                function pause() {
                    window.clearInterval(timer);
                    timer = undefined;
                    setReplay('Resume');
                }
                function reset() {
                    pause();
                    step = 0;
                    if (replaySource) update(replaySource, true);
                    replaySource = undefined;
                    fit();
                    setReplay('Start replay');
                }
                function advance() {
                    if (!replaySource) return;
                    const target = replaySource[replaySource.length - 30 + Math.floor(step / 4)];
                    const fraction = ((step % 4) + 1) / 4;
                    const close = target.open + fraction * (target.close - target.open);
                    receiveTick(fraction === 1 ? target : {
                        ...target, close,
                        high: Math.max(target.open, close),
                        low: Math.min(target.open, close),
                        volume: target.volume * fraction,
                    });
                    if (++step === 120) reset();
                }
                function play(single = false) {
                    if (timer !== undefined) return pause();
                    if (!replaySource) {
                        replaySource = current;
                        update(current.slice(0, -30), true);
                        fit();
                    }
                    if (single) {
                        setReplay('Resume');
                        advance();
                        return;
                    }
                    setReplay('Pause');
                    timer = window.setInterval(advance, 250 / speed);
                }
                markLevels(...levels.current);
                controls.current = {
                    older,
                    mark: markLevels,
                    fit,
                    play,
                    speed(factor) {
                        speed = factor;
                        if (timer !== undefined) {
                            window.clearInterval(timer);
                            timer = window.setInterval(advance, 250 / speed);
                        }
                    },
                    reset,
                    bands(on) {
                        overlay?.remove();
                        overlay = on ? tv.createBands(chart) : undefined;
                        overlay?.update(current, true);
                    },
                    download() {
                        const mode = live ? 'public' : replaySource ? 'replay' : 'sample';
                        tv.downloadCandles(current, [pair, period, mode, current[current.length - 1].time].join('-'));
                    },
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
                                    <button disabled={!ready || paging === 'loading' || replay === 'Pause'}
                                        onClick={() => controls.current?.play(true)}>Step</button>
                                    <select aria-label="Replay speed" disabled={!ready}
                                        onChange={e => controls.current?.speed(Number(e.target.value))}>
                                        {[1, 2, 4].map(n => <option key={n} value={n}>{n}×</option>)}
                                    </select>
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
                            <button disabled={!ready} aria-pressed={bands} title="20 closes · ±2 standard deviations"
                                onClick={() => {
                                    controls.current?.bands(!bands);
                                    setBands(!bands);
                                }}>
                                BB20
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
                        <button disabled={!ready || paging === 'loading'} onClick={() => controls.current?.download()}>
                            Export CSV
                        </button>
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
            <div className={css.tools}>
                <button disabled={!ready || depthState === 'loading'} aria-pressed={depthState === 'open'}
                    onClick={toggleDepth}>
                    {depthState === 'loading' ? 'Loading depth…' : depthState === 'error' ? 'Retry depth' : 'Simulated depth & fills'}
                </button>
                <button disabled={!ready || !isPrice(price) || Number(price) === last.close}
                    onClick={() => {
                        threshold.current = Number(price);
                        setNotice('Watching ' + Number(price).toFixed(2) + ' USDT');
                    }}>Alert at limit</button>
                {notice && <button onClick={() => {
                    threshold.current = null;
                    setNotice('');
                }}>Clear alert</button>}
                <span aria-live="polite">{notice}</span>
            </div>
            {Depth && depthState === 'open' && <Depth mid={last.close} pair={pair} pick={setPrice} />}
        </>
    );
}
