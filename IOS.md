# Slow Walker · iPhone 开发版

这版先验证一件事。带狗散步时把手机锁屏放进口袋，回来后能否看到途中转弯和折返。

界面和日记与网页版共享代码。开始散步时，iOS 通过 Core Location 采集位置并按账号写入本地文件。回到前台时，界面读取新增位置，按采集时间计算距离和速度。暂停、结束或放弃记录会停止定位。详见 [原生定位](ios/App/App/WalkLocation.swift) 和 [界面与定位的连接](ios-bridge.js)。

## 安装开发版

在装有 Xcode 26 或 27 和 Node.js 24 的 Mac 上，切到本分支，在仓库根目录执行

```sh
npm ci
npm test
npm run build:ios
npm run open:ios
```

修改网页代码后重新运行 `npm run build:ios`，再从 Xcode 运行。首次打开需要联网获取 Swift 包。

1. 在 Xcode 选择 App target，进入 Signing & Capabilities，开启自动签名并选择自己的 Team。默认标识为 `com.ellencheng.slowwalker`，若不可用，为本地测试换成自己的唯一标识。保留 Background Modes 中的 Location updates。
2. 连接 iPhone，按系统提示信任电脑、开启开发者模式，选择手机作为运行目标并按 Run。模拟器构建产物只能在模拟器使用。
3. 首次测试可用访客模式。App 和 Safari 的本地数据互相独立。请保留网页版的本机日记和照片。开发版支持邮箱密码登录及 Google 系统授权。记录页用 Apple 地图，日记保留本地轨迹图，可从回放位置打开全屏 Apple 地图。

## 锁屏实测

先在 Xcode 安装，再断开调试器，从手机桌面打开 App。

1. 到开阔处点开始散步，允许使用期间定位并开启精确位置。等定位成功，走约 1 分钟，记下距离。
2. 锁屏走 5 至 10 分钟，经过两个明显转角，沿一段路折返。不要上滑退出 App。解锁后回到记录页，检查距离是否更新，结束后核对转角、折返和速度分段。若只有解锁前后两点或跨越街区的长直线，记为失败。
3. 另测暂停。暂停后移动一段距离，再继续并步行。确认暂停前后没有连线，移动距离未计入，结束后定位指示消失。
4. 断网重复一次，保存后重开日记检查轨迹。若使用测试账号，恢复联网后再核对云端日记，照片只留在手机。
5. 记录机型、系统版本、低电量模式、锁屏时长和断点情况。不要把私人轨迹、住宅地址或账号信息贴到公开 issue。

强制退出、系统终止进程、关闭定位权限或信号不足都可能中断采集。恢复只能读回已经写入的位置。开发版暂不提供锁屏实时卡片。

## 自动化检查

安装可用的 Chromium 和 playwright-core 后，设置 CHROMIUM 为浏览器可执行文件路径，确保 Node 能找到 playwright-core。在生成 iOS 静态资源后运行

```sh
node tests/ios-browser.cjs
node tests/browser.cjs
```

第一个测试用模拟定位队列验证界面重载、批量读回、暂停分段和最终保存。第二个测试覆盖原网页版流程。GitHub Actions 的 iPhone build 检查模拟器编译、启动和截图。后台定位仍需要真机验收。

在 Mac 上单独检查 Swift 轨迹文件的增量读取和写入中断恢复，可执行

```sh
mkdir -p .swift-cache
swiftc -module-cache-path .swift-cache ios/App/App/WalkLocation.swift tests/WalkLogTests.swift -o .swift-cache/test-log
.swift-cache/test-log
```

如果仅界面重载，且当前账号的原生定位仍在运行，界面会自动回到记录页。如果整个进程已经停止，则由用户打开草稿后决定继续或保存。

## 地图与速度验收

在 Xcode 27.3 的 iOS 27.3 模拟器中用访客开始记录。用 simctl location start 分段模拟不同速度，中途沿原路折返。检查实时地图、日记和全屏地图的渐变、折返点与起终点。将回放拖至半程，打开地图应只显示已走过的部分。结束弹窗、保存及退出后原生地图应收起。自动测试覆盖静止漂移、短距离折返、分段、速度不可靠时的估算和回放截取。

本次三段模拟速度为 1.05、1.8、2.3 m/s。原始点累计约 106 米，日记 103 米。模拟器给出的速度精度为负值，走的是位置推算速度的分支。真实户外精度和可靠速度下的抗漂移效果还需用已知距离的路线实测。

## Google 登录

在现有 Supabase 项目的 Authentication → URL Configuration → Redirect URLs 中允许精确地址 `com.ellencheng.slowwalker://auth/callback`，保留原 Site URL。不要使用通配符。Google Web 客户端仍通过 Supabase 的 HTTPS 回调地址授权。若更换项目，需要同时修改 WalkAuth.swift 中固定的授权主机和 cloud-config.js。

iOS 由 ASWebAuthenticationSession 接收本次登录的回调。Supabase SDK 在本地生成 PKCE 校验值，只有 S256 挑战值传给原生组件。授权后用一次性 code 换取当前账号会话。网页仍走原有 Google Identity Services 流程。

运行 `node tests/ios-google.cjs` 检查取消重试、授权码校验、模拟的云端资料和日记、访客隔离以及重载。真机验收还需本人在系统授权窗口选用原网页版的 Google 账号，检查「我们」中的资料及已同步日记。新设备的自动上传开关由本人选择，照片和访客数据保留在原设备。
