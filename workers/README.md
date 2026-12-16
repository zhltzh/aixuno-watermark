# aixuno-link-parse Worker — 部署指引（10 分钟）

链接解析代理：把"北京服务器"换成 Cloudflare 全球边缘（免费 10 万次/天），新增 TikTok / X / Pinterest / Reddit 平台。

## 为什么
- 海外用户解析链接不再跨洋到北京（延迟 200-400ms → 就近 <50ms）
- 老照片/视频站的"隐私"主张更完整：主功能全本地 + 链接代理在边缘
- 免费：Workers 免费档 10 万请求/天，站群现状用量远达不到

## 部署步骤

### 1. 装 wrangler 并登录（首次，2 分钟）
```bash
cd D:\真的游戏\aixuno-watermark\workers
npm install
npx wrangler login        # 弹浏览器授权 Cloudflare 账号
```

### 2. 部署（1 分钟）
```bash
npm run deploy
```
输出形如 `https://aixuno-link-parse.<你的子域>.workers.dev` —— 这就是 Worker 地址。

### 3. 回填前端常量（1 分钟）
打开 `src/index.js`，把顶部这行改成真实地址：
```js
const WORKER_API = 'https://aixuno-link-parse.xxxxx.workers.dev';
```
然后构建上线（或告诉湛卢地址，由我来改并推送）。

### 4. 验证
```bash
curl -X POST https://<worker地址>/api/parse -H "Content-Type: application/json" -d "{\"url\":\"https://vt.tiktok.com/xxxxx/\"}"
```
返回 `{"code":0,"data":{"platform":"tiktok",...}}` 即成功。

## 行为约定（前端已内置）
- Worker 地址为空或请求失败 → **自动回退旧 API（api.aizak.cn）**，现有功能零回归
- B 站链接始终走旧 API（B 站流需要签名，Worker 不实现）
- 新平台（tiktok/x/pinterest/reddit）只有 Worker 支持——未部署 Worker 时前端提示不支持
- `/api/download` 媒体代理带 Range 透传（视频可拖进度条）+ 按目标域 Referer 伪装

## 平台与解析方式
| 平台 | 方式 | 备注 |
|---|---|---|
| 抖音 douyin | iesdouyin share 页 `_ROUTER_DATA`，playwm→play 去水印 | 主打 |
| TikTok | 页面 `__UNIVERSAL_DATA_FOR_REHYDRATION__` | 海外主打 |
| 快手 kuaishou | HTML photoUrl | |
| 小红书 xhslink | `__INITIAL_STATE__`（图/视频笔记） | |
| X / Twitter | fxtwitter 公开 API | 第三方公益 API，如失效可换 syndication |
| Pinterest | og:video / og:image meta | |
| Reddit | 公开 .json API fallback_url | 无防盗链 |
| Bilibili | 不做（走旧 API） | 签名复杂 |
| YouTube | **永远不做** | ToS 红线 + 毒化 Google 信任 |
| Instagram | 暂不做 | 接口封得勤，避免交付坏的 |

## 自定义域（可选，+5 分钟）
在 Cloudflare Dashboard → Workers → aixuno-link-parse → Settings → Domains & Routes 加 `parse.aixuno.com`（域名 DNS 已在 Cloudflare 托管才能用；若 DNS 在 Spaceship 则需先迁 NS 或改用 workers.dev 地址即可）。
