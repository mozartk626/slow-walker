/* =========================================================
   cloud-config.js — 云端配置（Supabase）
   ---------------------------------------------------------
   把下面两项换成你自己 Supabase 项目的值：
     url     → Project Settings → API → Project URL
     anonKey → Project Settings → API → Project API keys → anon public

   anon key 是设计上可以放在前端的公开密钥，
   真正的权限由数据库的 RLS 策略控制（见 supabase-schema.sql）。

   留 null 的话，页面会自动进入「本机试用」模式：
   路线、天气、记录照常工作，只是登录按钮不可用。
   ========================================================= */

window.WALK_SUPABASE = {
  url: 'https://mdxzznxhuyqsufcdcomq.supabase.co',
  anonKey: 'sb_publishable_CyLVyIQC1ydE0WfO8I_aSQ_onzvDlgw',

  // Google 登录（Google Identity Services 直连，不经 Supabase 的 OAuth 跳转）
  // 这样授权页显示的是 Google OAuth consent screen 里设的 App name，
  // 而不是 Supabase 项目域名。
  googleClientId: '151988690288-mq3m1cd5hih0r0u5athigluahh130jf4.apps.googleusercontent.com',

  // Google Maps JavaScript API key —— 实时 GPS 记录的地图底图。
  // 到 https://console.cloud.google.com/google/maps-apis 开通
  // 「Maps JavaScript API」，建一个 API key，然后把值粘到这里。
  // 建 key 时记得在「HTTP referrers」里限制到 ellencheng.com。
  // 留空也能用：轨迹会画成一条自绘的线，只是没有街道底图。
  mapsKey: 'AIzaSyBarPPfddxlUObPAh0wrmXfFctB8XHUQEo'
};

/* 接好之后把上面那行换成：
window.WALK_SUPABASE = {
  url: 'https://xxxxxxxxxxxx.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'
};
*/
