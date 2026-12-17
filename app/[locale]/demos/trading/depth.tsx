import { memo, useMemo, useState } from 'react';
import { ladder, sweep } from '@src/lib/trading/execution';
import css from './depth.module.css';

type Props = { mid: number; pair: string; pick: (price: string) => void };

export default memo(function Depth({ mid, pair, pick }: Props) {
    const asset = pair.slice(0, -4);
    const unit = pair === 'BTCUSDT' ? 0.01 : pair === 'ETHUSDT' ? 0.1 : 1;
    const [buy, setBuy] = useState(true);
    const [amount, setAmount] = useState(String(unit * 5));
    const [fee, setFee] = useState('10');
    const [asks, bids] = useMemo(() => [ladder(mid, true, unit), ladder(mid, false, unit)], [mid, unit]);
    const result = sweep(buy ? asks : bids, amount, fee, buy);
    function rows(levels: typeof asks, ask: boolean) {
        const max = Number(levels.at(-1)?.total);
        return (ask ? levels.slice().reverse() : levels).map(({ price, size, total }) => (
            <button key={price} className={ask ? css.ask : css.bid} onClick={() => pick(price)}
                aria-label={'Set limit to ' + price + (ask ? ' from asks' : ' from bids')}>
                <i style={{ transform: 'scaleX(' + Number(total) / max + ')' }} />
                <span>{price}</span><span>{size}</span><span>{total}</span>
            </button>
        ));
    }
    return (
        <section className={css.panel} aria-label="Simulated liquidity">
            <div>
                <h2>Simulated depth</h2>
                <p>Artificial levels around the chart price. Tap a row to set the limit above.</p>
                <div className={css.columns}><span>USDT</span><span>Size · {asset}</span><span>Total</span></div>
                {rows(asks, true)}
                <p>Asks ↑ · Spread {((Number(asks[0].price) - Number(bids[0]?.price)) || 0).toFixed(2)} USDT · Bids ↓</p>
                {rows(bids, false)}
            </div>
            <div>
                <h2>Market fill simulator</h2>
                <button aria-pressed={buy} onClick={() => setBuy(true)}>Buy asks</button>{' '}
                <button aria-pressed={!buy} onClick={() => setBuy(false)}>Sell bids</button>
                <label>Market size · {asset}<input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></label>
                <label>Fee · bps (0–100)<input inputMode="numeric" value={fee} onChange={e => setFee(e.target.value)} /></label>
                {result ? <>
                    <p>Filled {result.filled} {asset} · {result.used} levels</p>
                    {result.remaining !== '0' && <p role="alert">Unfilled {result.remaining} {asset} · depth exhausted</p>}
                    <p>VWAP · {result.average} USDT</p>
                    <p>Impact vs best · {result.impact} bps</p>
                    <p>Fee · {result.fee} USDT</p>
                    <p>{buy ? 'Pay' : 'Receive'} · {result.net} USDT</p>
                </> : <p>Check size, fee and available depth.</p>}
                <p>Illustrative fills only. No orders are sent.</p>
            </div>
        </section>
    );
});
