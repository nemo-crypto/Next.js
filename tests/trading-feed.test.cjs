const test = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const vm = require('node:vm');
const fs = require('node:fs');

test('offline cancels backoff, online resubscribes once, hidden and disposed feeds stay silent', () => {
    const source = fs.readFileSync('app/[locale]/demos/trading/feed.ts', 'utf8');
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    const sockets = [];
    const timers = new Set();
    const window = Object.assign(new EventTarget(), {
        setTimeout(fn) { timers.add(fn); return fn; },
        clearTimeout(fn) { timers.delete(fn); },
    });
    const document = new EventTarget();
    const navigator = { onLine: true };
    const api = {};
    vm.runInNewContext(outputText, {
        exports: api, require: () => ({}), window, document, navigator, AbortController,
        WebSocket: class {
            constructor() { sockets.push(this); }
            close() { this.closed = true; }
        },
    });
    const states = [];
    const stop = api.subscribe('BTCUSDT', '15m', () => {}, () => true, state => states.push(state));
    sockets[0].onerror();
    assert.equal(states.at(-1), 'Reconnecting');
    assert.equal(timers.size, 1);
    navigator.onLine = false;
    window.dispatchEvent(new Event('offline'));
    assert.equal(states.at(-1), 'Offline');
    assert.equal(timers.size, 0);
    navigator.onLine = true;
    window.dispatchEvent(new Event('online'));
    assert.equal(sockets.length, 2);
    document.hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(sockets[1].closed, true);
    assert.equal(states.at(-1), 'Paused');
    stop();
    document.hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('online'));
    assert.equal(sockets.length, 2);
    assert.equal(timers.size, 0);
});
