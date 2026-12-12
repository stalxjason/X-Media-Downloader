# X Media Downloader · Fork

> 上游项目：[Geek0ne/X-Media-Downloader](https://github.com/Geek0ne/X-Media-Downloader)
> **Fork 版本：v3.5.6**

纯静态、零框架的 X（Twitter）媒体批量下载工具：抓取账号的图片/视频/GIF、收藏书签、关注列表与推文评论，支持打包下载与多种格式导出。

## 功能

- 抓取指定账号的媒体（图片 / 视频 / GIF），按最大推文数截断，支持增量抓取
- 我的书签、关注列表、推文评论抓取
- 批量任务队列（多账号顺序抓取）
- 媒体查看：画廊网格 + 灯箱预览
- 打包 ZIP / 全部下载
- 导出：Obsidian Markdown、Notion CSV、推文 JSONL、媒体清单 JSON、评论 JSONL、关注 CSV
- 亮/暗主题跟随系统，响应式多端适配
- 运行诊断面板（本地监控请求与错误）
- PWA：可安装、离线缓存

## 目录结构

```
X-Media-Downloader/
├── index.html            # 全部 UI 与业务逻辑（单文件应用）
├── lib/utils.js          # 纯函数工具库（浏览器 / Node 双环境）
├── server.js             # 可选本地反向代理（纯 Node，无依赖）
├── sw.js                 # Service Worker（PWA 缓存）
├── manifest.json         # PWA 清单
├── sync-version.mjs      # 版本号同步脚本
├── netlify/              # Netlify Functions 反代
├── functions/            # Cloudflare Pages Functions 反代
├── tests/                # vitest 单测 + Playwright E2E
└── docs/                 # API / 开发 / 工作记录
```

## 为什么需要反向代理

浏览器有两个硬限制：api.x.com 不返回 CORS 头；浏览器禁止 JS 设置 Cookie 请求头。因此需要一个同源反向代理：还原 Cookie、按 ct0 派生 x-csrf-token，并把媒体域名改写为同源路径。

## 快速开始

本地（推荐）：

```
# 直连
node server.js

# 走 HTTP 代理
XMD_PROXY_HOST=127.0.0.1 XMD_PROXY_PORT=7890 node server.js
```

打开 http://127.0.0.1:8123 。环境变量：

- PORT：监听端口，默认 8123
- XMD_PROXY_HOST / XMD_PROXY_PORT：上游 HTTP 代理，可留空直连
- XMD_DUMP_DIR：设置后保存最近的接口响应，便于排查

## 部署

- Netlify：仓库含 netlify/functions/xapi.js 与 netlify.toml 反代规则，直接连接部署即可
- Cloudflare Pages：导入整仓，构建命令留空、输出目录设为根 /，需一并部署 functions/ 与 _routes.json
- 纯静态平台（如 Vercel）需自行实现等价的 /xapi、/m、/v 反代

注意：纯静态托管若没有反代，/xapi/* 会被 SPA fallback 返回 HTML，前端会表现为拿不到用户或 Cookie 无效。

## 使用

1. 打开页面，填入 Cookie：auth_token=…; ct0=…（必须包含 ct0）
2. 填用户名抓取，或点「我的书签」「关注列表」
3. 在媒体框查看、筛选、下载或导出

评论抓取使用 TweetDetail，支持 threaded_conversation_with_injections_v2 与 tweet_result 两种根路径。

## 版本管理

- package.json 是唯一版本源
- node sync-version.mjs 同步页面标题、品牌区、页脚、sw.js 缓存版本与 README 版本
- node sync-version.mjs --check 校验一致性
- 发布时按语义化版本 bump

## query hash 失效

X 会轮换 GraphQL hash。页面「高级设置」可热改 UserByScreenName / UserMedia / Bookmarks / Following 的 hash；TweetDetail 默认值在代码 DEFAULT_QUERIES 中。获取方法：登录 x.com → F12 → Network → 过滤 graphql，URL 中 graphql/<这段>/操作名 的中间段即新 hash。

## 测试

- 单元测试：npm test（vitest，覆盖 lib/utils.js）
- 端到端：npm run test:e2e（Playwright，mock 全部 X 接口）

## 已知限制

- 评论抓取与关注列表依赖 X 私有接口，接口变更时需同步调整解析
- 打包超大文件受浏览器内存限制，建议分批下载
- 仅供个人备份，请遵守 X 服务条款与内容版权

## 隐私

Cookie 只发送给 api.x.com；抓取结果与监控数据仅保存在浏览器内存，不上传任何服务器。

## License

MIT，与上游一致。