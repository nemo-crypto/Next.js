'use client';

import { memo, useEffect, useState } from 'react';
import { preview } from '@src/lib/trading/preview';
import css from './trading.module.css';

type Props = {
    price: string;
    setPrice: (v: string) => void;
    pair: string;
    mark: (price: string, tp: string, sl: string) => void;
};

export default memo(function Ticket({ price, setPrice, pair, mark }: Props) {
    const [qty, setQty] = useState('0.01');
    const [buy, setBuy] = useState(true);
    const [confirmed, setConfirmed] = useState('');
    const [tp, setTp] = useState('');
    const [sl, setSl] = useState('');
    const [enabled, setEnabled] = useState(false);
    const quote = preview(price, qty, buy, enabled ? tp : '', enabled ? sl : '');
    const validStops = enabled && !quote.error && !!quote.ratio;
    useEffect(() => mark(price, validStops ? tp : '', validStops ? sl : ''), [mark, price, validStops, tp, sl]);
    const text =
        (buy ? 'Buy ' : 'Sell ') +
        qty +
        ' ' +
        pair.slice(0, -4) +
        ' @ ' +
        price +
        ' USDT' +
        (enabled ? ' · TP ' + tp + ' · SL ' + sl : '');
    return (
        <aside>
            <h2>Limit preview</h2>
            <div className={css.actions}>
                {['Buy', 'Sell'].map((label, i) => (
                    <button key={label} aria-pressed={buy === (i === 0)} onClick={() => setBuy(i === 0)}>
                        {label}
                    </button>
                ))}
            </div>
            <label>
                Limit price · USDT
                <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
            </label>
            <label>
                Quantity · {pair.slice(0, -4)}
                <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
            </label>
            <p>Notional · {quote.notional ?? '—'} USDT</p>
            <button aria-expanded={enabled} onClick={() => setEnabled(!enabled)}>
                Take profit / Stop loss
            </button>
            {enabled && (
                <div>
                    <label>
                        Take profit · USDT
                        <input inputMode="decimal" value={tp} onChange={(e) => setTp(e.target.value)} />
                    </label>
                    <label>
                        Stop loss · USDT
                        <input inputMode="decimal" value={sl} onChange={(e) => setSl(e.target.value)} />
                    </label>
                    {validStops && (
                        <div className={css.outcome}>
                            <div>Target +{quote.reward} USDT</div>
                            <div>Stop −{quote.risk} USDT</div>
                            <div>Reward / risk · {quote.ratio}</div>
                            <small>Illustration only. Excludes fees and slippage.</small>
                        </div>
                    )}
                </div>
            )}
            <button
                className={css.primary}
                disabled={!!quote.error || (enabled && !validStops)}
                onClick={() => setConfirmed(text)}
            >
                Preview only
            </button>
            <p role="status">
                {quote.error ||
                    (enabled && !validStops
                        ? 'Enter both target and stop prices.'
                        : confirmed === text
                          ? text
                          : 'Click the chart to set a limit price.')}
            </p>
        </aside>
    );
});
