# 日序 Android 工程

本工程把日序工作区打包为 Android App。今日、随心记、清单、专注、长期计划与奖励、习惯、账本及本地助手在设备上可离线使用。打开「设置 → AI 服务」可选择 OpenAI、DeepSeek 或自定义兼容服务。自定义服务支持公网 HTTPS 基础地址或完整的 `/chat/completions` 端点。填入 API 密钥后，可刷新列表选择模型或手填模型 ID。测试通过后点击「保存并启用」，API 密钥由 Android Keystore 管理的密钥加密后保存，重新打开 App 时恢复连接。

## 构建

安装 Node.js 24 或更新版本、JDK 17 或 21、已接受许可的 Android SDK Platform 36 和 SDK Build-Tools 36.0.0。将 SDK 路径设置为 `ANDROID_HOME`，或在 Android Studio 中打开 `android/` 后设置 SDK Location。Gradle Wrapper 固定为 9.4.1，Android Gradle 插件固定为 9.2.1。[Android Gradle 插件兼容性](https://developer.android.com/build/releases/agp-9-2-0-release-notes)

Windows 上将整个项目放在纯英文路径再构建，Android Gradle 插件默认检查路径中的非 ASCII 字符。

从项目根目录运行以下命令。

```powershell
npm ci
.\android\gradlew.bat -p android :app:assembleDebug
```

macOS 或 Linux 使用 `bash android/gradlew -p android :app:assembleDebug`。应用构建自动生成离线 HTML，调试安装包位于 `android/app/build/outputs/apk/debug/app-debug.apk`。

从项目根执行 `node scripts/build-native.mjs` 可生成独立测试用的本地脚本和背景资源。实际 APK 使用 Gradle 的 `:app:bundleWorkspace` 任务构建。网页体验包只供桌面预览。

## 并排安装设计版

在上面的调试构建命令中加上 `-PdesignPreview` 会生成「日序 · 设计版」，包名为 `app.rixu.workspace.design`。它单独保存数据，可以与原应用并存。构建默认的 `app.rixu.workspace` 时省略这个参数。

## 安卓交互

- 最低 Android 8.0（API 26），目标 API 36，要求 WebView 内核 108 或更新版本。
- 1.1.0 的主页、任务、日历、专注、资料、对话、账本和设置通过 `NativeWorkspace.java` 生成 Android 视图。底栏提供今日、清单、新建、助手和更多。模型管理在「更多 → 模型连接」中。
- Android 外层处理状态栏、手势区、刘海与软键盘安全区。系统返回优先交给输入法、当前弹层和页面历史。状态栏颜色和图标跟随时段主题。Android 关闭系统动效时，界面使用静态反馈。
- 普通对话、临时消息、快捷入口和指定工具在联网时均交给当前 Agent。发送时通过 `ACCESS_NETWORK_STATE` 核对系统网络状态，确认断网后才启用本地助手。恢复联网后自动返回 Agent。模型缺失、凭据错误、限流或服务异常时提示处理和重试。
- `mobile/` 负责视图描述和交互命令，`src/` 执行业务、数据存取和 Agent 调度。保留未加入视图树的 WebView 运行随包脚本，沿用 1.0 的 IndexedDB 和本地存储来源。脚本宿主禁止网络访问，内部操作在进程内调用。模型 HTTPS 请求通过 Android 原生层发送。只有用户打开网页链接时才进入独立浏览器进程。
- `src/agent-queue.mjs` 维护每个会话的待发消息和取消状态。未发队列不跨进程恢复。对话中输入 @ 可引用最多 5 份资料、合计最多 24000 个字符，具体还受所选模型上下文窗口影响。
- 未完成任务以实际排程结束时间为提醒点。全天任务在次日零点进入超时列表。Android 侧只保存后续触发时间，使用非精确闹钟，在重启后重新安排。日程标题不会出现在锁屏通知里。
- 保存和打开账本文件使用系统文档选择器，访问范围是使用者选中的文件。每日记账提醒默认关闭，开启后按需申请通知权限，重启或时区变化后重新安排。清空提醒时间即可停用。

本次交付包括源码、已锁定依赖的构建工程及 [可交互的网页体验](../preview/index.html)。真机安装、系统返回、软键盘及 TalkBack 的验收需使用已配置 SDK 的环境。
