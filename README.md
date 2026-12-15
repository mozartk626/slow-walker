# Slow Walker

散步不是任务，是你留给自己的那半小时。

一个只做一件事的遛狗 PWA：按心情挑路线、看天气和路面温度、实时记录轨迹、走完记一句给自己。
住在 Jalan Mutiara 一带，数据按这一带的实际路线来。

## 目录

```
.               站点根目录（Cloudflare Pages 直接指这里）
├── index.html
├── style.css
├── cloud-config.js      Supabase / Google 配置（只有 publishable key）
├── data.js              路线、心情、常量
├── app.js               主渲染与交互
├── journal.js           打卡 / 资料 / 地点，Supabase 读写
├── journal-ui.js        日志与个人页 UI
├── account.js           邮箱密码 + Google 登录
├── gps.js / gps-ui.js   实时 GPS 轨迹
├── onboarding.js        首次进入的三步引导
├── manifest.webmanifest PWA 清单
├── icon.svg             Adagio 和小黄蝶的矢量图标
├── icons/               导出的全套图标与启动图
└── art/                 品牌插画
```

## 本地预览

纯静态，无构建。任意静态服务器即可：

```bash
python3 -m http.server 8000
# 打开 http://localhost:8000
```

> 用 `file://` 直接打开也能看界面，但 Supabase 登录和 GPS 需要 http(s) 环境。

## 部署

Cloudflare Pages：

- Build command：留空
- Build output directory：`/`（仓库根目录）
- 自定义域名挂在 `ellencheng.com/walk` 路径下

## 数据

Supabase 项目 `mdxzznxhuyqsufcdcomq`，表结构见 `supabase-schema*.sql`。
`anonKey` 是设计上可公开的 publishable key，权限由 RLS 控制。

## 已知待办

- Google OAuth 仍是 Testing 模式，需要加 Test users 或发布
- Google Maps key 的 HTTP referrer 限制需要加上 `ellencheng.com`

## 新版使用与测试

- 首次引导只询问狗狗名字和散步偏好，可跳过。今天页使用偏好排序。探索页可筛选、收藏和按当前位置排序。我们页汇总轨迹、散步日记和资料。
- 访客和各登录账号使用独立的本机存储。新版不会给未标明所有者的旧版浏览器记录分配账号，也不会删除这些旧记录。正式发布前需决定如何验证归属并迁移。现有云端记录按登录用户读取。
- GPS 每五个有效点、暂停、切后台和拍照时尝试保存本机草稿。浏览器被系统终止时，最后一次写入之后的点可能丢失。锁屏无法保证持续定位。
- 在「我们」手动同步账号内的轨迹和日记。散步中拍摄的照片只存在当前浏览器。公开地点照片和头像使用原有公开存储，需用户明确选择。历史公开内容未修改。
- 路线底图、实地核验、真实账号切换、浏览器后台中断和云端读写需在发布前单独验证。卡片只导出插画、月日、时长和距离。

### 回归测试

`node --test tests/*.test.cjs` 运行路线规则测试。

已安装 playwright-core 和 Chromium 的环境可在仓库根目录运行 `CHROMIUM=/path/to/chromium node tests/browser.cjs`。可设置 PREVIEW 指向已有截图目录。浏览器测试使用虚拟定位、模拟账号和隔离存储，拦截全部外部请求。
