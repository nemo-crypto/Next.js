# Next.js App Router 多语言业务前端

基于 **Next.js 16.5.0、React 19.3.1、TypeScript 6、App Router** 的多语言行情、兑换、质押、定投和活动前端。保留现有业务接口和页面 URL，服务端负责路由、语言资源、SEO 元数据及公开详情数据，客户端负责交互和登录后的业务操作。

框架版本按 npm 稳定发行版更新。实际安装版本见 `package.json` 和 `pnpm-lock.yaml`。历史 Next.js 13 学习材料保存在 [docs/nextjs-notes.md](docs/nextjs-notes.md)，不再作为当前工程运行指南。

## 第一次动手

1. 先运行 `pnpm dev`，在一个语言版本打开行情，然后切换语言并复制新地址。用新标签页直接打开该地址，验证深链接和导航都能解析语言。
2. 如果普通页面能开但 `/demos/ssr` 返回 404，停止当前进程后运行 `pnpm dev:demo` 再访问同一路径。若只有行情数据失败，核对 `API_URL` 和 `API_FUTURES` 所在环境。

### TradingView K 线与 SSR

执行 `pnpm dev:demo`，打开 [BTCUSDT · 15 分钟](http://localhost:9000/demos/trading?pair=BTCUSDT&interval=15m)。禁用 JavaScript 仍有 K 线、成交量和 OHLC。启用 JavaScript 可缩放、查看 MA20、点图取价、向前分页至 600 根、回放或预览带止盈止损的限价单。默认使用本地样本，不发送订单。

如需公开实时行情，运行 `TRADING_PUBLIC_DATA=true pnpm dev:demo`。查看 [接入、回放与故障演练](docs/trading.md)。

[Demo 操作手册](docs/demos.md)

### 验证一条多语言深链接

从任意语言的行情页切换到另一个语言，复制切换后的完整 URL，在新标签页直接打开。对比页面首屏、地址栏语言段和当前导航项。

直接访问和站内跳转应落在同一个语言版本。接着用模板模式用例对照无业务 API 时的行为。 [查看相关代码或说明](tests/e2e/template-mode.spec.ts)

## 开箱运行

先安装 [Git](https://git-scm.com/downloads) 和 [Node.js 24 LTS](https://nodejs.org/en/download)。在终端或 PowerShell 执行以下命令。Node.js 需要 24.14.0 或以上。

```bash
npm install -g pnpm@10.32.0
git clone https://github.com/nemo-crypto/Next.js.git
cd Next.js
pnpm install --frozen-lockfile
pnpm dev
```

打开 [http://localhost:9000](http://localhost:9000)。全新克隆在未配置业务 API 时会显示 **Demo mode**。从首页进入行情，切换 BTC 和 ETH，再打开兑换、质押、定投或活动。按 Ctrl+C 停止服务。

| 目标 | 文档 |
| --- | --- |
| 部署能分享的样例站，或接入业务 API 后上线 | [从零部署到 Vercel](docs/deploy.md) |
| 逐项体验行情、兑换、质押、定投、多语言与 SSR | [Demo 操作手册](docs/demos.md) |
| 理解服务端数据、路由与渲染结构 | [架构说明](docs/architecture-upgrade.md) |

### 生产启动与部署

```bash
pnpm lint
pnpm type-check
pnpm test
pnpm build:prod
pnpm start
```

生产启动端口为 `5000`（macOS AirPlay 可能占用此端口，本地可用 `pnpm exec next start -p 3100`）。CI 使用 Node.js 24 与冻结 pnpm 锁文件执行检查、构建和 Chromium 回归。`pnpm build:qa` 使用 `APP_ENV=qa`，不会错误地将 `NODE_ENV` 设置为 `test`。生产构建输出为 `dist/`，开发输出为 `.next/`。开发和构建使用 Next.js 16 默认 Turbopack；已移除旧 Webpack DefinePlugin 和手工 alias，改用公开环境变量白名单与 tsconfig paths。

Vercel 使用 Next.js 预设和仓库根目录，在构建前配置环境变量。自托管可用 Node.js 运行上述生产命令，也可使用 Next.js standalone 输出。反向代理或部署平台可使用 `GET /api/health` 检查进程是否可响应。

```bash
NEXT_STANDALONE=true pnpm build:prod
cp -R public dist/standalone/public
mkdir -p dist/standalone/dist
cp -R dist/static dist/standalone/dist/static
HOSTNAME=0.0.0.0 PORT=5000 node dist/standalone/server.js
```

本项目需要 Next.js 服务端，不支持 `next export`。`pm2:start` 会重新安装依赖、删除并重建指定 PM2 进程，仅用于明确的部署操作，不用于本地验收。

## 架构

| 路径 | 职责 |
| --- | --- |
| `app/[locale]/layout.tsx` | Server Component 根布局、HTML 语言/方向、公共语言包、结构化数据 |
| `app/[locale]/**/page.tsx` | 路由入参、服务端数据、`generateMetadata`、视图边界 |
| `app/[locale]/**/layout.tsx` | 按业务模块加载语言 namespace |
| `app/[locale]/providers.jsx` | 客户端语言 Cookie、原生桥、请求树独立 store、可选分析脚本 |
| `app/robots.ts`、`app/sitemap.ts` | Next Metadata Route，控制收录与可发现 URL |
| `proxy.ts` | Next.js 16 Proxy，多语言重写与英文前缀规范化 |
| `src/lib/i18n/` | 服务端语言资源加载与元数据翻译 |
| `src/lib/seo.ts` | canonical、hreflang、Open Graph、Twitter、robots、JSON-LD 序列化 |
| `src/lib/public-data.ts` | `server-only` 公开数据请求，不携带用户凭证 |
| `src/lib/navigation.ts`、`src/components/localized-link.tsx` | 保留当前语言的客户端导航 |
| `src/views/` | 现有业务视图，客户端组件仍进行服务端首屏渲染 |
| `src/utils/http.js` | 浏览器业务请求、最新登录态、取消请求和错误传递 |
| `locales/` | 16 种语言资源 |

原来的 `pages/_app`、`pages/_document`、`getServerSideProps` 与 `next/head` 已迁移到 App Router 对应机制。路由 `params` 按新版本约定异步读取。Server Component 不读取浏览器 Cookie、DOM 或客户端 store。

首页现在有真实的可抓取内容和业务导航，不再跳转到本仓库不存在的 `/home`。账户记录、VIP 页面默认 `noindex`。错误与不存在的页面由路由级 `error.tsx`、`not-found.tsx` 处理。根布局不设置全局 `loading.tsx`，避免参数校验前开始流式响应、将无效详情页返回为 HTTP 200；业务视图保留各自的数据加载状态。

## 多语言与 URL

- 英文：`/price/BTC`；韩文：`/ko/price/BTC`；繁体中文：`/zh-hant/price/BTC`。
- 英文无前缀 URL 在内部重写到 `/en/...`；显式 `/en/...` 永久跳转回无前缀地址，保留查询参数。
- 不再根据浏览器语言自动重定向已访问的 URL，避免水合副作用、爬虫结果不稳定及覆盖用户明确选择。
- `html[lang]` 根据路由设置，阿拉伯语使用 `dir=rtl`。内部 Link 和编程式导航保持语言。
- 原仓库 converter 只有英文翻译，目前其他语言明确回退英文。上线完整多语言 SEO 前应补齐这些资源。
- 不使用全局 `globalThis` 共享翻译状态；语言包由当前 React 树的 context 持有。

## SEO 上线配置

必须先配置真实域名，再开启收录：

```dotenv
NEXT_PUBLIC_SITE_URL=https://your-real-domain.com
NEXT_PUBLIC_SITE_NAME=YourBrand
NEXT_PUBLIC_INDEXABLE=true
# 只填写已经验证可访问的动态详情路径
SITEMAP_PATHS=/price/BTC,/price/ETH,/converter/BTC-to-USD
```

这些公开配置参与构建，修改后需重新构建。未配置站点域名、未显式允许收录或 `APP_ENV=qa` 时，robots/页面元数据关闭索引。默认示例名称并不代表已完成品牌文案替换；`locales/**` 中现有 DemoExchange 文案也需要按正式品牌审校。

实现包含：

- 各路由服务端生成 title/description；价格、币种详情采用具体入参及公开接口数据。
- 绝对 canonical、不带跟踪查询参数的稳定 URL、16 种语言的 hreflang 和 `x-default`。
- Open Graph、Twitter 摘要、服务端生成的品牌分享图（默认英文标题），以及经过安全转义的 WebSite/BreadcrumbList JSON-LD；不虚构评级、评论或金融收益。
- `/robots.txt`、`/sitemap.xml`；sitemap 包含公开静态页和运营确认的动态路径，不枚举无限换算金额、不包含账号页或 `/price` 跳转页。
- 保留浏览器缩放，使用语义标题；本地图片与 STATIC_URL 白名单 CDN 使用 Next 图片优化，未知远端图片不通过任意域名代理。

SEO 技术配置不保证排名。正式上线仍需要核验内容质量、动态路径清单、真实后端返回、Search Console 收录和 Core Web Vitals。

## 数据、缓存与安全边界

- 公共数据仅通过 `server-only` 模块在服务端读取；用 React `cache` 合并同一次渲染中 metadata 与页面的重复请求。
- 行情、活动详情当前明确使用 `cache: 'no-store'`，超时 8 秒；不把实时数据或活动参与状态放入跨用户公共缓存。
- 静态文案页面可预渲染；修改缓存策略前先区分公开内容与账号状态。
- SSR 不转发浏览器 token；登录后的明细、余额、报名和交易继续通过浏览器业务接口读取。
- 浏览器请求使用独立 Axios 实例，每次读取最新 token/语言，失败正常 reject，不再吞错导致调用方永远等待。
- 日志不输出带 token 的完整请求对象。客户端配置只能存放公开地址，不能放服务端密钥。

## 业务接入变量

参见 [.env.example](.env.example)。`API_URL`、`API_FUTURES`、`WEBSOCKET_URL`、`STATIC_URL`、`WEBSITE_URL` 和 `COOKIES_DOMIAN` 需与目标后端匹配。`COOKIES_DOMIAN` 保留历史拼写，避免破坏现有部署变量；语言参数名默认为 `language`，可用 `LANGUAGE_PARAM_NAME` 配置。

`NEXT_PUBLIC_GA_ID` 为可选 GA4 标识，未配置时不加载分析脚本。公共 Header/Footer 仅在配置 `STATIC_URL` 后加载；不存在配套服务时不要把空壳演示视为完整线上业务。

`/creditcard`、`/how-to-buy/**`、登录注册等链接属于现有外围系统，本仓库没有这些页面；上线时需在网关配置对应入口，或在产品范围内补齐。不能通过泛化重写把未知路径伪装成有效页面。

## 验证与迁移记录

```bash
pnpm check
# 全量生产编译与服务端预渲染
pnpm build:prod
```

自动测试覆盖 URL/语言规范化、canonical/hreflang、预览环境和私有页禁止索引、sitemap 过滤以及 JSON-LD 转义。发布前还应验证：16 种语言入口、动态路由参数、明暗主题、移动端日期选择、登录/退出、原生 App 桥、后端错误恢复，以及真实 API 下的价格和订单交互。

2026-11-09 本地验证：生产构建成功（148 个预渲染页面），类型检查通过，9 项单元测试和 13 项 Chromium 检查通过；ESLint 为 0 errors、48 warnings，历史 hook 依赖与图片诊断仍待逐模块治理。浏览器验收使用 mock 公开数据，不代表真实交易及登录流程已完成联调。

本次架构审计、已验证内容与已知边界见 [docs/architecture-upgrade.md](docs/architecture-upgrade.md)。

浏览器验收（使用独立测试构建及本地 mock，不部署此测试产物）：

```bash
pnpm exec playwright install chromium
pnpm verify:e2e
```

`E2E_TEMPLATE_MODE=true pnpm test:e2e` 以生产构建验证无后端演示，包含语言页面、样例业务页、只读接口及演示模式禁止索引。两组浏览器验收分别在 CI 运行。

默认自动启动本地只读 mock 后端（9099）及 Next 生产服务（127.0.0.1:3100），不复用占用端口的未知服务，覆盖多语言水合、导航、移动端首页、价格 SSR、SEO HTML 与 404；`E2E_BASE_URL` 可改为已经启动的受控验证环境。真实账号和资金操作不在 mock 验收范围内。


## SSR / SEO / 安全 / 体验实验

本轮升级记录、兼容性取舍、安全边界与实测数据见 [SSR、SEO、安全与用户体验优化](docs/ssr-seo-security-ux.md)。

```bash
pnpm dev:demo
# http://localhost:9000/demos/ssr
```

支持正常、慢源和失败重试场景，以及键盘弹窗、嵌套滚动锁和移动端明暗主题。默认不启用 Demo，且始终 noindex、不进入 sitemap。运行 `pnpm verify:e2e` 可重新构建并执行浏览器和关闭开关回归，`pnpm audit:prod` 检查生产依赖公告。TypeScript/ESLint 采用 Next 插件支持的最新兼容版本，不能直接替换为尚不支持的主版本。
