# Android 开发说明

[返回项目首页](../README.md) · [架构](../docs/architecture.md) · [测试与发布](../docs/verification.md)

## 环境

- Node.js 24 与 npm。请从仓库根目录运行 `npm ci`，再启动 Android Studio。
- JDK 17 或 21，Android SDK Platform 36、Build-Tools 36.0.0、Platform-Tools。
- 使用仓库中的 Gradle Wrapper。SDK 路径通过 `ANDROID_HOME` 或未提交的 `android/local.properties` 指定。Windows 上若工具链不识别路径，优先用简短的英文目录。
- 设备最低 Android 8.0（API 26）。Android System WebView 或 Chrome 内核需为 108 及以上。应用界面由 Compose 绘制，内部脚本仍需 WebView。

## 构建和调试

以下命令都在仓库根目录执行。Windows 将 `./android/gradlew` 换成 `./android/gradlew.bat`。

```sh
npm ci
./android/gradlew -p android :app:assembleDebug
```

首选独立包名安装到测试设备，避免影响已有的日序数据。先确认设备已选择并允许调试。

```sh
./android/gradlew -p android -PnativeVisualPreview :app:installDebug
```

这个构建使用 `app.rixu.workspace.nativevisual`，存储与正式包隔离。调试 APK 位于 `android/app/build/outputs/apk/debug/`，本地签名不一定与现有安装相同。遇到签名冲突，请改用独立包名，不要卸载用户的正式应用。

## 构建链

`android/app/build.gradle` 中的 `bundleWorkspace` 调用 `scripts/build-native.mjs`，将 `mobile/main.mjs` 及依赖写入构建目录。Gradle 将生成的资源打进 APK。不要手动修改生成文件。

- 修改 Kotlin 或 Java 时，检查原生布局与系统权限边界。
- 修改脚本时，先跑对应 Node 测试。若新增共享模块，检查 Gradle 的输入列表，确保增量构建会重新打包。
- 若 Gradle 找不到 Node，请在相同终端确认 `node --version`，并在调整 PATH 后重启 IDE 或 Gradle 守护进程。
- 若内核版本过旧，请更新系统 WebView。没有模型连接时的手记页面是正常状态。

## 本机数据

保留脚本宿主来源、IndexedDB 库名和迁移路径。不要向仓库提交模型配置、数据库、导出的账单、调试日志、签名文件或 APK。真实设备上的升级、提醒、截图保护和进程中断场景单独记录验收结果。
