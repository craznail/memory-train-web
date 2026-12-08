# Android 构建与真机验收规范（Capacitor）

历史调试包：https://github.com/craznail/memory-train-web/releases/tag/android-debug-v0.1.0

## 1. 工程配置概览

| 项目 | 当前值 | 来源 |
|---|---|---|
| Application ID / Namespace | `com.craznail.memorytrain` | `capacitor.config.ts`、`android/app/build.gradle` |
| 应用名称 | `听力记忆训练` | `capacitor.config.ts`、`strings.xml` |
| WebView Scheme | `https://localhost`（`androidScheme: 'https'`） | `capacitor.config.ts` |
| 路由模式 | `HashRouter` + `base: "./"` | `src/App.tsx`、`vite.config.ts` |
| SDK 版本 | `minSdk 22` / `compileSdk 34` / `targetSdk 34` | `android/variables.gradle` |
| 构建工具 | Gradle `8.2.1` / AGP `8.2.1` / Java `17` | `gradle-wrapper.properties`、`android/build.gradle` |
| Capacitor 插件 | `@capacitor/app`（返回键）、`@capacitor/status-bar`（状态栏） | `package.json`、`capacitor.build.gradle` |

## 2. 环境要求

构建 Android APK 前，请确认本机已安装以下依赖：

1. **Node.js 20+** 与 npm（用于构建前端产物与执行 Capacitor CLI）。
2. **JDK 17**（`capacitor.build.gradle` 指定 `JavaVersion.VERSION_17`，Gradle 8.2.1 不兼容 JDK 22+）：
   ```bash
   java -version
   # 预期输出包含 17.x
   ```
3. **Android SDK**（通过 Android Studio 或 `sdkmanager` 安装）：
   - Android SDK Platform `34`（`platforms;android-34`）
   - Android SDK Build-Tools `34.0.0`
   - Android SDK Platform-Tools（提供 `adb`）
4. **环境变量**：
   ```bash
   export JAVA_HOME=/path/to/jdk-17
   export ANDROID_HOME=$HOME/Android/Sdk   # macOS 通常为 ~/Library/Android/sdk
   export PATH="$ANDROID_HOME/platform-tools:$PATH"
   ```
   如果不想配置全局环境变量，也可以在 `android/local.properties`（已被 `.gitignore` 忽略）中写入：
   ```properties
   sdk.dir=/absolute/path/to/Android/Sdk
   ```

## 3. 同步前端资源（`cap sync`）

每次修改前端代码、音频资源或 Capacitor 插件后，需先构建 `dist/` 再同步到 `android/`：

```bash
npm install
npm run android:sync
# 等价于：npm run build && npx cap sync android
```

- 仅修改 `src/` 或 `public/`（未增删 Capacitor 插件）时，可运行 `npm run build && npx cap copy android` 加快同步。
- 增删 `@capacitor/*` 插件或调整 `capacitor.config.ts` 后，**必须**运行 `npx cap sync android`。
- `android/app/src/main/assets/public`、`capacitor.config.json`、`capacitor.plugins.json` 均为生成文件，已在 `android/.gitignore` 中忽略，请勿手动提交。

## 4. 本地单测与 Debug 构建

在仓库根目录完成 `npm run android:sync` 后，进入 `android/` 目录执行：

```bash
cd android

# 1. 运行 JVM 单元测试（包路径 com.craznail.memorytrain）
./gradlew test

# 2. 构建 Debug APK
./gradlew assembleDebug
```

- Debug APK 输出路径：`android/app/build/outputs/apk/debug/app-debug.apk`
- 如连接了已开启 USB 调试的真机或模拟器，可直接安装并运行 Instrumentation 测试：
  ```bash
  adb install -r app/build/outputs/apk/debug/app-debug.apk
  ./gradlew connectedDebugAndroidTest
  ```

## 5. Release 签名构建

`android/app/build.gradle` 已支持通过 `android/keystore.properties` 或环境变量自动注入 Release 签名配置；未提供密钥时不影响干净环境下的 `./gradlew test` 与 `./gradlew assembleDebug`。

### 5.1 生成签名密钥（首次发布）

```bash
keytool -genkeypair -v \
  -keystore android/memory-train-release.jks \
  -alias memory-train \
  -keyalg RSA -keysize 2048 -validity 10000
```

> 安全提醒：`*.jks`、`*.keystore` 与 `keystore.properties` 均已列入 `android/.gitignore`，**切勿提交到仓库**。

### 5.2 配置签名参数（二选一）

**方式 A：本地 `android/keystore.properties` 文件**

```properties
storeFile=memory-train-release.jks
storePassword=你的keystore密码
keyAlias=memory-train
keyPassword=你的key密码
```

**方式 B：CI 环境变量**

```bash
export ANDROID_KEYSTORE_FILE=/abs/path/to/memory-train-release.jks
export ANDROID_KEYSTORE_PASSWORD=...
export ANDROID_KEY_ALIAS=memory-train
export ANDROID_KEY_PASSWORD=...
```

### 5.3 执行 Release 构建与验签

每次对外发布前，按需递增 `android/app/build.gradle` 中的 `versionCode` 与 `versionName`，然后执行：

```bash
npm run android:sync
cd android

# 生成已签名 Release APK（分发安装用）
./gradlew assembleRelease
# 产物：android/app/build/outputs/apk/release/app-release.apk

# 或生成 AAB（应用商店上架用）
./gradlew bundleRelease
# 产物：android/app/build/outputs/bundle/release/app-release.aab
```

校验签名（使用 Android SDK Build-Tools 中的 `apksigner`）：

```bash
$ANDROID_HOME/build-tools/34.0.0/apksigner verify --print-certs \
  android/app/build/outputs/apk/release/app-release.apk
```

## 6. 离线音频与 APK 包体积评估

构建实测（当前 `public/audio/` 共 18 个预录 MP3）：

| 资源分组 | 文件数 | 实测大小 | 说明 |
|---|---:|---:|---|
| 平行测评卷 `A / B / C` | 3 | ~246 KB | 单卷 ~81–83 KB |
| 简单卷 `E1 – E6` | 6 | ~157 KB | 单卷 ~23–30 KB |
| 中等卷 `M1 – M3` | 3 | ~240 KB | 单卷 ~80 KB |
| 困难卷 `H1 – H6` | 6 | ~1.12 MB | 单卷 ~178–195 KB |
| **`public/audio/` 合计** | **18** | **1.71 MB**（1,797,336 B） | 全部随包打入 `assets/public/audio/` |
| 前端代码 + WebP 插画（`dist/assets/`） | — | ~1.20 MB | JS 782 KB + CSS 36 KB + 插画 ~390 KB |
| **`dist/` 合计** | — | **~3.0 MB** | 同步至 `android/app/src/main/assets/public` |
| Capacitor + AndroidX 壳体与资源（含压缩后） | — | ~4.24 MB | 含 WebView Bridge、图标与启动图 |
| **Debug APK 实测总体积（`app-debug.apk`）** | — | **5.95 MB**（6,242,799 B） | 含全部 18 个 MP3（占 APK 约 28.8%），`apksigner` v1/v2 验签通过 |

**评估结论**：

- 全部 18 套预录音频打入 APK 仅增加 **1.71 MB**，实测完整 `app-debug.apk` 为 **5.95 MB**，即可换取完整的零网络离线播放体验，**建议保持全量随包内置**，无需引入远程音频下载或拆分资源包。
- 后续若题库持续扩容，当 `public/audio/` 总量超过 **30–50 MB**（约 200+ 套困难卷音频）时，再评估按难度按需下载并落盘缓存。

## 7. 真机核心链路验收清单

安装 `app-debug.apk` 到真机后，请开启飞行模式或断开网络（生图测试项除外），逐项核对以下 4 条核心链路：

| 验收项 | 操作步骤 | 预期结果 |
|---|---|---|
| **1. `audio.ts` 本地 MP3 播放** | 断开网络 → 分别进入「测听力」「练听力」「错题本复听」→ 点击播放 | 按钮从 `加载中…` 切换为 `播放中…`，清晰播放内置中文音频；播完自动进入下一阶段（抗干扰/答题），且「测听力」播放后按钮锁定为「已播放」不可重听 |
| **2. `tts.ts` 语音朗读与降级提示** | （a）通过 DevTools 拦截/屏蔽 `.mp3` 请求或使用无预录文本，测试 MP3→TTS 兜底；（b）在关闭/禁用系统 TTS 引擎的设备上触发朗读 | （a）播放条保持显示「预录加载失败，已切换系统语音兜底」并由系统语音朗读完成后推进流程；（b）系统 TTS 不可用时显示「系统语音不可用，已自动跳过朗读」，短暂展示后自动推进至答题，不卡死、不重复触发回调 |
| **3. `sceneImageCache.ts` 图片缓存读写** | 联网进入「练习台 → 生图联想」生成图片并点「就用这张」→ 切到「记忆宫殿」查看 → **开启飞行模式并彻底杀掉 App 重启** → 再次打开「记忆宫殿」 | 离线重启后仍能从 IndexedDB（`mt-scene-images`）正常显示已缓存的 WebP 图片，不出现裂图；若远端图片因 CORS/404 无法下载，则标记「临时图」并在图片失效时自动回退为带句子的 SVG 示意图 |
| **4. 系统返回键 / 全面屏手势返回** | （a）从首页依次进入「测听力 → 播放中」按系统返回键；（b）在子页连续按返回键回到首页；（c）从子页点击左上角「首页」回到 `/` 后再按系统返回键 | （a）立即停止当前音频/TTS 播放并返回上一页，后台无残留声音；（b）逐级返回直至首页；（c）在首页按系统返回键直接退出 App，不会反向跳回刚刚访问过的子页，也不会出现“按键无响应” |

> 说明：如使用 `adb` 连机联调 WebView 控制台与网络，可在桌面 Chrome 访问 `chrome://inspect/#devices` 附加到 `com.craznail.memorytrain`。

## 8. 常见排错说明

| 现象 | 常见原因 | 处理方式 |
|---|---|---|
| `Unsupported class file major version` 或 Gradle 同步失败 | 本机默认 JDK 不是 17（如 JDK 21/23） | 切换 `JAVA_HOME` 到 JDK 17 后重试 `./gradlew --stop && ./gradlew test` |
| `SDK location not found` | 未配置 `ANDROID_HOME` 且无 `android/local.properties` | 设置 `ANDROID_HOME` 或在 `android/local.properties` 写入 `sdk.dir=...` |
| Gradle 下载依赖慢或超时 | 网络无法直连 `services.gradle.org` / Google Maven | 提前缓存 Gradle 8.2.1 压缩包至 `~/.gradle/wrapper/dists/`，或在个人 `~/.gradle/init.gradle` 配置代理/镜像 |
| 修改前端代码后装包仍是旧页面 | 未重新执行前端构建与 `cap sync` | 确认按顺序执行 `npm run android:sync` 后再跑 `./gradlew assembleDebug` |
| 部分国产 Android 手机 TTS 无声音 | 精简 ROM 未预装或未启用中文 TTS 引擎 | 在系统「设置 → 无障碍/语言 → 文字转语音」选择可用引擎；预录 MP3 题库不受 TTS 影响，缺失时会自动显示降级提示并推进流程 |
| 生图保存后显示「临时图」 | 图片链接不支持跨域（CORS）或网络超时（15s） | 优先使用支持 CORS 的服务商（见 `README.md` 通义配置说明）；「临时图」失效时会自动显示文字示意图 |
| Debug/Release 安装提示 `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | 手机上已有不同签名（如 Debug vs Release）的同包名应用 | 先卸载旧包 `adb uninstall com.craznail.memorytrain` 后重新安装 |

## 9. GitHub Actions 自动打包与发布

仓库已配置两套自动打包工作流，推送代码或打 Tag 后无需本地安装 Android Studio 即可自动产出安装包与 Web/PWA 产物：

| 工作流文件 | 触发方式 | 产出内容 |
|---|---|---|
| `.github/workflows/android-build.yml` | 推送 `main`、推送 `v*` / `android-*` 标签、或在 Actions 页面手动点击 `Run workflow` | 自动执行前端校验、`cap sync`、Android JVM 单测，产出 APK 与 `SHA256SUMS.txt` 并上传至 Actions Artifacts；推送标签或勾选「同时发布到 GitHub Releases」时自动生成 Release |
| `.github/workflows/deploy-pages.yml` | 推送 `main` 或手动触发 | 构建离线可用的 Web/PWA `dist/` 产物，上传可下载的 `web-dist` Artifact，并自动部署到 GitHub Pages（需在仓库 Settings → Pages 中将 Source 设为 **GitHub Actions**） |

### 配置自动签名 Release APK（可选）

未配置 Secrets 时，工作流会默认打包可直接安装测试的 Debug APK。如需自动产出正式签名的 Release APK，在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中添加以下 4 个 Secrets：

1. `ANDROID_KEYSTORE_BASE64`：将本地 `.jks` 文件转为单行 Base64（例如 `base64 -w 0 android/memory-train-release.jks`，macOS 使用 `base64 -i android/memory-train-release.jks | tr -d '\n'`）
2. `ANDROID_KEYSTORE_PASSWORD`：Keystore 密码
3. `ANDROID_KEY_ALIAS`：密钥别名（如 `memory-train`）
4. `ANDROID_KEY_PASSWORD`：Key 密码

配置完成后，推送版本标签（如 `git tag v1.0.0 && git push origin v1.0.0`）即可自动打包并发布签名 Release APK。

