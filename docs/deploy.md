# 从零部署到 Vercel

## 1. 本地启动

按 [README](../README.md#开箱运行) 安装 Git、Node.js 和 pnpm。运行 `pnpm dev` 后打开 [localhost:9000](http://localhost:9000)。从首页打开行情和兑换，确认页面有 **Demo mode** 标记。

需要创建本地配置时，从仓库根目录复制 `.env.example`。macOS 或 Linux 用 `cp .env.example .env.local`，PowerShell 用 `Copy-Item .env.example .env.local`。在编辑器修改 `.env.local` 后重启开发进程。

## 2. 发布可分享的样例站

1. 在 GitHub 点 **Fork**，把仓库复制到自己的账号。
2. 在 Vercel 点 **Add New → Project**，导入副本。Framework Preset 选 **Next.js**，Root Directory 使用仓库根目录。Install、Build 和 Output Directory 保持预设。
3. 将 Node.js 版本设为 **24.x**，在 **Settings → Environment Variables** 为要发布的环境添加 `TEMPLATE_DEMO=true`。可以填写 `NEXT_PUBLIC_SITE_NAME` 作为样例站名。
4. 点 **Deploy**。打开 Vercel 提供的 HTTPS 地址，看到 **Demo mode** 后，进入行情和兑换。检查 `/api/health` 返回 `{"status":"ok"}`，`/robots.txt` 包含 `Disallow: /`。
5. 修改环境变量后重新部署。需要分享 Preview URL 时，先确认访问者有相应的项目访问权限。

样例数据由本站模拟接口提供，账号、下单、报名和资金操作需要接入业务后端。 [Vercel 环境变量指南](https://vercel.com/docs/environment-variables)

## 3. 接入正式业务

| 变量 | 设置方法 |
| --- | --- |
| `TEMPLATE_DEMO` | 设置为 `false`，切换到业务后端 |
| `API_URL` | 配置行情、兑换、质押和定投的业务 API 基础地址 |
| `API_FUTURES` | 配置活动 API 基础地址 |
| `WEBSITE_URL` | 登录、注册等外围页面的站点地址 |
| `STATIC_URL`、`WEBSOCKET_URL` | 配置公共资源、图片与实时行情所用地址 |
| `COOKIES_DOMIAN` | 沿用现有业务 Cookie 域配置。变量拼写与旧部署保持一致 |
| `NEXT_PUBLIC_SITE_URL`、`NEXT_PUBLIC_SITE_NAME` | 配置站点正式 HTTPS 域名和品牌名称 |
| `NEXT_PUBLIC_INDEXABLE`、`SITEMAP_PATHS` | 在正式域名和公开详情验证通过后开启索引，列出已上线的详情路径 |

真实后端需要兼容现有业务 API，请先查看 [业务服务定义](../src/constants/api.js) 和 [服务端公开数据请求](../src/lib/public-data.ts)。预发环境可设置 `APP_ENV=qa`。验证真实账号、语言切换、错误状态及 API 响应，并检查浏览器跨域配置。环境变量模板包含完整字段。 [.env.example](../.env.example)

## 4. 自托管

在 Node.js 24 服务器中运行 `pnpm install --frozen-lockfile`、`pnpm build`、`pnpm start`。默认生产端口是 5000。端口被占用时可运行 `pnpm exec next start -p 3100`。反向代理将 HTTPS 请求转发给该 Next.js 进程，并使用 `GET /api/health` 检查可用性。需要 standalone 构建时看 [生产部署命令](../README.md#生产启动与部署)。
