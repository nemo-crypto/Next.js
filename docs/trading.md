# TradingView K 线实验

## 启动与模式

需要仓库指定的 Node 和 pnpm 版本。安装依赖后任选一种模式启动，切换模式时重启进程。

```bash
pnpm install --frozen-lockfile
pnpm dev:demo
# 使用公开数据，macOS / Linux
TRADING_PUBLIC_DATA=true pnpm dev:demo
```

PowerShell 可先执行 `$env:TRADING_PUBLIC_DATA="true"` 再运行 `pnpm dev:demo`。默认不开启外部行情。独立生产进程需要显式设置 `SSR_DEMOS_ENABLED=true`。开启后所有可访问该站点的用户都能打开示例，noindex 不提供访问控制。

| 场景 | 操作 | 预期 |
| --- | --- | --- |
| 首屏 | 禁用 JS 打开 [BTC 15m](http://localhost:9000/demos/trading?pair=BTCUSDT&interval=15m) | 最新一根的开高低收、成交量、开盘时间和 SVG 直接可见。切换链接仍可用 |
| 深链接 | 打开 [ETH 1h](http://localhost:9000/ko/demos/trading?pair=ETHUSDT&interval=1h)，切换到 SOL | 保留语言路径和周期。实验页和既有 SSR lab 一样用英文，表单随币对重建 |
| 历史回放 | 本地模式点击 Start replay，再 Pause、Resume、Reset | 从已加载区间中保留最后 30 根用于回放，默认从前 90 根开始，后 30 根每根按四步演示，最后一步恢复该根 OHLCV，结束回到完整样本。步进只模拟形成过程，不代表真实逐笔成交 |
| 分页 | 点击 Load earlier，再向左拖动或点 Fit | 每次向前补最多 120 根，保留当前视窗，最多 600 根。回放期间暂停翻页，Reset 后仍保留已加载的历史 |
| 十字线 | 将鼠标移到早期的蜡烛 | Cursor 显示选中蜡烛的 UTC 开盘时间，OHLCV 同步切换，顶部价格仍指向最后一根 |
| 止盈止损 | Buy 填限价 100、数量 2，展开 Take profit / Stop loss，分别输入 110 和 95 | 模拟目标收益 20 USDT、止损损失 10 USDT、收益风险比 2。改成 Sell 需要反向设置。图上显示可见价格范围内的 Limit、TP 和 SL 线。未计手续费、滑点或跳空 |
| 看盘 | 缩放、拖动、移动十字线，再点击 MA20 和 Fit | 悬停查看对应 OHLCV。MA20 是最近 20 根的收盘价算术平均，黄色线可隐藏。Fit 恢复可视范围 |
| 预览 | 点图取价或手输 100.25，数量 2，切换 Buy / Sell，点 Preview only | 显示 200.50 USDT 名义金额。限价不会随最新价变化。只做本地十进制计算，无余额、撮合、手续费和真实下单 |
| 断网 | 公开模式等到 Live 后离线，随后恢复网络 | 显示 Reconnecting，保留最后一次数据。恢复后重新取得快照再更新。后台标签暂停订阅 |
| 故障 | 阻止图表代码块加载，或让服务端无法访问上游 | 前者保留 SVG，后者明确提示不可用并提供重试。不会把样本标成真实价格 |

## 从看盘到模拟成交

1. 在本地样本页点 **Step**，从保留的最后 30 根中推进四分之一根。暂停时可以连续单步，或选 1×、2×、4× 后点 Resume。播放时也可变速。Reset 恢复包含已翻页数据的原始区间。
2. 展开 **Simulated depth & fills**，点击买卖档位把价格填入上方限价框。即使开启公开 K 线，六档深度仍然是围绕最新收盘价生成的模拟数据。累计量用于深度条，逐档成交只扣单档数量。
3. BTC 样本选择 Buy asks，输入 1 BTC，六档共 0.21 BTC，剩余 0.79 BTC 会单独显示。切换 Sell bids 可观察反向吃单。市价模拟数量独立于限价单。VWAP 为已成交金额除以已成交数量，冲击按均价相对最优档的绝对偏离计算。手续费输入整数 0 到 100 bps，买入加费、卖出减费，统一用 USDT 估算。没有撮合、实际资产或订单提交。
4. 设置与现价不同的限价并点 **Alert at limit**。提醒固定为点击时的价格，到达或跨过时触发一次。仅检查当前页面收到的相邻有效更新，断线期间、重新拉取快照、跳转回放起点及 Reset 不补发。切换交易对、周期或刷新会清空，不会发送系统通知。

[深度面板](../app/%5Blocale%5D/demos/trading/depth.tsx) 在首次点击后加载，复用当前行情，无额外网络行情请求。加载失败可点 Retry depth。关闭面板会重置市价模拟参数。计算与展示分离，见 [计算逻辑](../src/lib/trading/execution.ts) 和 [回归用例](../tests/trading.test.cjs)。

## 布林带与复盘导出

- 点 **BB20** 显示上下轨，蓝色为上轨，紫色为下轨。中轨沿用可独立开关的黄色 MA20。以当前根在内的 20 个收盘价计算均值及总体标准差，上下轨为均值正负两个标准差。未收盘时指标随价格变化，前 19 根留空。关闭 BB20 后删除对应序列，停止更新上下轨。
- **Export CSV** 下载整个已加载窗口，缩放图表不改变导出范围。文件名包含交易对、周期、数据模式及最后一根的 UTC 开盘秒数。文件中时间为 UTC ISO 8601，依次列出开高低收、基础币成交量、MA20、上轨和下轨。即使隐藏指标也会在导出时计算。最后一根可能尚未收盘。
- 试验步骤为 Load earlier → Step → Export CSV。240 根中最后 30 根留给回放，首次单步导出 210 根完整数据和 1 根模拟中的数据。Reset 后导出恢复到 240 根。生成文件只使用页面内存，无上传和额外行情请求。
- 公开模式下断网显示 Offline 并取消重试计时器，回到前台且联网后立即重新订阅。若浏览器未报告离线，仍由超时重试处理。重连快照比本地时间更早或同根累计量更低时保留原窗口。

## 数据与渲染

- [页面](../app/%5Blocale%5D/demos/trading/page.tsx) 使用 App Router 动态 SSR。仅接受 BTCUSDT、ETHUSDT、SOLUSDT 和 1m、15m、1h、4h、1d。首屏只取 120 根，后续分页由浏览器按需加载。本地模式按固定时间锚点生成相同样本。公开模式传递实际 OHLCV 数值元组。同一进程中，同币对、同周期的并发首屏请求只等待一次上游调用，完成或失败后立即清除。不存在跨请求复用已完成报价的缓存。上游超时为 3 秒。为保证无脚本正文完整，首屏等一次行情快照，慢源会增加首字节时间。
- [数据模型](../src/lib/trading/market.ts) 将毫秒转换为 UTC 秒，校验时间对齐、正价格、高低点及非负成交量。页面时间为最新一根开盘时间。样本按周期独立生成，各周期没有跨周期聚合关系。
- [交互层](../app/%5Blocale%5D/demos/trading/terminal.tsx) 在浏览器执行交易页模块时检查 Canvas 2D 能力，按需并行加载 [TradingView Lightweight Charts](https://tradingview.github.io/lightweight-charts/)，保留署名和链接。使用开源图表库，不附带 Advanced Charts 授权资源。SSR 和交互图占用相同容器。服务端预渲染 SVG，图表初始化完成后接管。切换币对、周期或卸载会释放图表和定时器。
- [订阅层](../app/%5Blocale%5D/demos/trading/feed.ts) 连接后再次请求 REST，用于填补 SSR 到浏览器接管之间的间隙。期间最多缓冲 32 条。重连时保留时间连续的旧数据，以新快照替换重叠区间；出现无法补齐的断档则只保留新快照。相同时间只更新私有图表窗口末根和最新指标，不复制历史数组。十字线根据等间隔时间定位。旧根忽略，漏根重连。12 秒无有效更新时重试，退避从 1 秒增加到 30 秒。
- 公开模式的服务端和浏览器需要能访问 `https://data-api.binance.vision`，浏览器还需允许 `wss://data-stream.binance.vision`。访问受网络及地区限制。无需密钥，勿向浏览器传交易凭据。若更换数据源，同时替换 REST 和 WebSocket 映射，确保使用相同市场、时间边界和成交量单位。

## 回归

`pnpm check` 覆盖静态检查、类型和数据规则。`pnpm verify:e2e` 运行生产构建、Chromium 回归及关闭开关后的 404 验证。自动化回归使用本地样本，真实源需单独验证。可用 `curl -s http://localhost:9000/demos/trading` 检查响应正文中的图表和报价。

## 本机生产构建性能复测

使用固定的本地样本模式。先运行下列两条命令，再在同一仓库的另一个终端运行 `node scripts/measure-trading.mjs`。端口不同可在测量命令前设置 `BENCH_PORT`。

```bash
pnpm build:e2e
SSR_DEMOS_ENABLED=true TRADING_PUBLIC_DATA=false pnpm exec next start -H 127.0.0.1 -p 3296
```

脚本使用 Playwright Chromium，预热一次，再用 7 个独立浏览器上下文访问默认 BTCUSDT 15m 页面并报告中位数。HTML 体积为解压后的响应正文，gzip 为本机重新压缩结果。脚本体积统计截至图表就绪的 JS 解码字节。图表就绪指 Canvas 存在、Fit 按钮可用后再经过两次动画帧回调，不代表所有交互均已完成测试。该脚本不访问真实交易接口，不衡量公网延迟、CDN 命中率或真实用户的 Core Web Vitals。

对比时使用同一台机器、相同构建参数及浏览器版本。避免构建、并发测试等负载干扰。单独测试公开模式时，需区分行情源响应耗时与 Next.js 渲染耗时。
