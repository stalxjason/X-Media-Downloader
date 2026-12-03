# 工作记录与接续说明

更新时间：2026-12-03（Asia/Shanghai）

## 当前基线

- GitHub：**stalxjason/X-Media-Downloader**，分支 **master**
- 功能代码基线：**d325b84**（feat/release: 自动统一页面与缓存版本号）
- 当前产品版本：**v3.4.4**
- 本文档提交后的最新 SHA 以 **git log -1 --oneline** 为准。
- 本地工作区：**D:\APP\默认项目\X-Media-Downloader**

## 已完成

### Cloudflare 书签修复

原始问题：Cloudflare Pages 只部署静态页面，/xapi/* 被 SPA fallback 返回为 HTML，Cookie 没有真正转发到 X API，书签抓取被误报为“已无更多书签”。

已完成：

- **functions/xapi/[[path]].js**：转发 api.x.com，还原 Cookie，按 ct0 派生 x-csrf-token，检查 auth_token / ct0。
- **functions/m/[[path]].js**、**functions/v/[[path]].js**：图片与视频流式代理，支持 Range。
- **_routes.json**：Functions 只处理 /xapi/*、/m/*、/v/*。
- **sw.js**：代理请求绕过 Service Worker，避免缓存旧 HTML 或登录态响应。
- **index.html**：非 JSON 响应与代理 JSON 错误给出明确提示。
- 修复高级设置保存 hash 时遍历不存在的 TweetDetail 输入框的问题。
- Cloudflare 修复提交：**dd4ee67**。

### 版本号自动化

- **package.json** 是唯一版本来源。
- **sync-version.mjs** 同步页面标题、品牌区、页脚、README 和 SW 缓存版本。
- **npm version patch/minor/major** 自动同步并暂存相关文件。
- **npm run version:sync** 只同步；**npm run version:check** 检查一致性。
- 当前五处版本标记均为 **3.4.4**。
- 版本自动化提交：**d325b84**。

## 验证结果

在上述功能基线上：

- Vitest：133 个单元测试通过。
- Playwright：8 个端到端测试通过，包含书签抓取。
- npm run version:check 通过。
- git diff --check 通过。

常用验证：

~~~bash
npm test
npm run test:e2e
npm run version:check
~~~

## 正常服务器环境

- 页面：**http://192.168.50.172:8123**
- SSH 用户：**zhang@192.168.50.172**
- 项目目录：**/home/zhang/x-media-downloader**
- 运行方式：**/usr/bin/node server.js**
- 服务器密码、X Cookie 均不写入仓库；下次需要时由用户提供或从安全凭据来源获取。

服务器更新前必须先确认工作区干净，并且本地测试通过：

~~~bash
cd /home/zhang/x-media-downloader
git status --porcelain
git pull --ff-only origin master
git log -1 --oneline
~~~

若 git status --porcelain 有输出，先检查服务器本地改动，不要直接拉取或覆盖。仅静态文件更新通常无需重启；若以后修改 server.js，先确认进程管理方式再重启。

服务器反代自检：

~~~bash
curl -i http://192.168.50.172:8123/xapi/graphql/x/y
~~~

未带 Cookie 时返回 JSON 404 {"message":"Query not found"}，说明 Node 反代正常。

## 下次优先事项

1. 确认 Cloudflare Pages 已部署最新 master。
2. 打开 https://&lt;Cloudflare 域名&gt;/xapi/graphql/x/y：应返回 MISSING_COOKIE JSON，而不是 HTML。
3. 强制刷新一次页面以替换旧 Service Worker，再使用包含 auth_token 和 ct0 的完整 Cookie 实测书签。
4. 若仍失败，记录请求状态码、Content-Type 和脱敏后的错误正文；不要粘贴完整 Cookie。
5. 新功能沿用“本地测试通过 → 提交推送 → 服务器 --ff-only 拉取 → 三方 SHA 核对”的顺序。

## 安全约定

- 不提交密码、Cookie、auth_token、ct0 或包含凭据的日志。
- 服务器操作默认只读；只有明确要求更新时才执行 git pull --ff-only。
- 不用强推，不覆盖服务器本地修改。
