import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { localizedPath } from '@src/lib/routing';
import { pageMetadata } from '@src/lib/seo';
import { pack, historyFor, market, pairs, intervals } from '@src/lib/trading/market';
import { sharePending } from '@src/lib/trading/inflight';
import Terminal from './terminal';
import css from './trading.module.css';

const loadPublic = sharePending((pair, period) => historyFor(pair, period, AbortSignal.timeout(3000)));

type Props = {
    params: Promise<{ locale: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props) {
    return pageMetadata({
        locale: (await params).locale,
        path: '/demos/trading',
        noindex: true,
        title: 'TradingView · Chart lab',
        description: 'Server-rendered candles and a local order preview.',
    });
}

export default async function Page({ params, searchParams }: Props) {
    await connection();
    if (process.env.SSR_DEMOS_ENABLED !== 'true') notFound();
    const [{ locale }, q] = await Promise.all([params, searchParams]);
    const selection = market(q.pair ?? 'BTCUSDT', q.interval ?? '15m');
    if (!selection) notFound();
    const { pair, interval } = selection;
    const live = process.env.TRADING_PUBLIC_DATA === 'true';
    const base = localizedPath('/demos/trading', locale);
    const href = (p: string, i: string) => base + '?pair=' + p + '&interval=' + i;
    // 样本用同一时间锚点在 SSR 与水合阶段重建，实时行情传真实数据。
    const snapshot = live
        ? await loadPublic(pair, interval)
              .then((rows) => rows.map(pack))
              .catch(() => null)
        : Math.floor(Date.now() / 1000 / intervals[interval]) * intervals[interval];
    return (
        <main className={css.shell} lang="en" dir="ltr">
            <div className={css.wrap}>
                <header>
                    <Link href={localizedPath('/demos/ssr', locale)} prefetch={false}>
                        ← SSR lab
                    </Link>
                    <span>{live ? 'Binance public data' : 'Simulated data'} · No real orders</span>
                </header>
                <nav aria-label="Markets">
                    {pairs.map((p) => (
                        <Link
                            key={p}
                            prefetch={false}
                            href={href(p, interval)}
                            aria-current={pair === p ? 'page' : undefined}
                        >
                            {p.slice(0, -4)}/USDT
                        </Link>
                    ))}
                </nav>
                <div className={css.row}>
                    <h1>{pair}</h1>
                    <nav aria-label="Intervals">
                        {Object.keys(intervals).map((i) => (
                            <Link
                                key={i}
                                prefetch={false}
                                href={href(pair, i)}
                                aria-current={interval === i ? 'page' : undefined}
                            >
                                {i}
                            </Link>
                        ))}
                    </nav>
                </div>
                {snapshot !== null ? (
                    <Terminal
                        key={
                            pair +
                            interval +
                            (typeof snapshot === 'number' ? snapshot : snapshot[snapshot.length - 1][0])
                        }
                        snapshot={snapshot}
                        pair={pair}
                        period={interval}
                    />
                ) : (
                    <section role="alert">
                        Public history unavailable. No simulated prices shown.{' '}
                        <a href={href(pair, interval)}>Retry</a>
                    </section>
                )}
                <footer>
                    TradingView Lightweight Charts™ © 2026 TradingView, Inc.{' '}
                    <a href="https://www.tradingview.com/">TradingView</a>
                </footer>
            </div>
        </main>
    );
}
