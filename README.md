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
├── icon.svg             Stride 图标源文件
├── icons/               导出的全套图标与启动图
└── art/                 三幅插画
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
