# Agent 协作规则

面向 AI agent 的长期约定，避免每次重复说明。

## 推送 GitHub
- 未经用户明确说「上传 / 推送 GitHub」，不要 commit 或 push 到 GitHub。
- 需要发布时，先在本地改好，等用户通知再推送。

## 说明从简
- 提交信息、版本说明、回复说明保持简洁。
- 不要在说明里重复解释或加括号式补充。

## 功能
- 只改用户要求的内容，功能默认保持不变，不动无关文案。

## 版本
- package.json 是唯一版本源。
- 用 node sync-version.mjs 同步五处标记，node sync-version.mjs --check 校验。
- 发布时 bump 版本：修复用 patch，功能用 minor。

## 服务器
- 用 git pull --ff-only 更新，保持工作区干净。
- 不强推，不覆盖服务器本地改动。
