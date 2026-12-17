# Demo 操作手册

运行 `pnpm dev` 后打开 [http://localhost:9000](http://localhost:9000)。首页有 **Demo mode** 标记时，下面的页面使用固定样例。

| 场景 | 操作 | 预期结果 |
| --- | --- | --- |
| 币种行情 | 打开 `/price`，在币种选择器切换 BTC 与 ETH | 页面进入对应币种，标题、价格和 URL 随币种更新 |
| 币种换算 | 打开 `/converter/2-ETH-to-USD` | 按样例汇率计算 2 ETH 为 4,800 USD。可通过表单更改金额和币种 |
| 活期质押 | 从 `/flexible-staking` 进入 BTC 详情 | 列表及详情显示 BTC 样例与年化字段 |
| 锁仓 | 打开 `/btr-lockup-staking/btc` | 查看 BTC 锁仓产品及期限 |
| 定投 | 打开 `/btc-xrp-eth-trading-bot` | 查看示例资产和定投入口提示 |
| 活动 | 打开 `/land/sample` | 显示样例活动标题与简介 |
| 多语言 | 在首页展开 **Languages**，选择韩语或阿拉伯语 | URL 带对应语言前缀，阿拉伯语页面从右向左排版 |
| SEO | 打开 `/robots.txt` 和 `/sitemap.xml` | 样例站禁止索引，sitemap 无业务 URL |

表单展示与固定样例适合课堂演示。真实订单、报名、账户余额和实时价格需要对应业务 API。

## TradingView 交易实验

使用 `pnpm dev:demo` 打开 [/demos/trading](http://localhost:9000/demos/trading)。[操作步骤及公开行情接入](trading.md)

## 服务端渲染实验

停止原开发服务，再运行 `pnpm dev:demo`。打开 [SSR 实验](http://localhost:9000/demos/ssr)。选择正常、慢响应或失败场景，观察服务端内容、错误反馈和重试。切换到手机宽度测试布局、键盘操作和明暗主题。实验页通过 `SSR_DEMOS_ENABLED` 单独开启。 [SSR 实验说明](ssr-seo-security-ux.md)

用 Chromium 自动验收生产样例站时，先运行 `pnpm exec playwright install chromium`，再执行下方命令。Playwright 会启动自己的构建和服务。

```bash
E2E_TEMPLATE_MODE=true pnpm test:e2e
```

PowerShell 使用 `$env:E2E_TEMPLATE_MODE="true"` 后运行 `pnpm test:e2e`，验证结束可通过 `Remove-Item Env:E2E_TEMPLATE_MODE` 清理变量。
