# 日序 Rixu

把今天的待办、专注、随心记和账本放在一个本地工作区。日序提供 Android 应用和本地网页服务；日常记录不需要配置 AI。

## 当前版本：Android 1.2.1「晴海」

- **今日与清单**：周历切换、任务排程、专注计时和完成进度，在同一个首页查看。
- **晴海界面**：Android 以 Jetpack Compose 呈现首页、清单和助手等页面。界面可随本地时段换色，也支持固定浅色或深色。
- **日常记录**：支持随心记、长期计划、习惯和本地账本。账单导入先预览和查重，确认后写入。
- **助手**：可选连接兼容 OpenAI Chat Completions 的服务。支持流式回复、停止生成和会话中断恢复；找不到完成记录时不会自动重发。会修改数据的工具先给出操作卡，确认后才生效。

## 本地运行

### 网页端

需要 **Node.js 24 或更新版本**。在仓库根目录执行：

```bash
npm ci
npm start
```

打开 <http://127.0.0.1:4173/>。服务默认绑定本机地址，工作区数据保存在 `data/rixu.sqlite`。`npm run preview` 另行生成可离线打开的 `preview/index.html`，不需要模型密钥。

### Android

最低支持 Android 8.0（API 26）；构建需要 Android SDK Platform 36 和 JDK。先按 [Android 构建说明](android/README.md) 配好 SDK 与 JDK。建议 Windows 构建目录使用纯英文路径。

```powershell
npm ci
.\android\gradlew.bat -p android :app:assembleDebug
```

macOS / Linux 使用 `bash android/gradlew -p android :app:assembleDebug`。调试包生成在 `android/app/build/outputs/apk/debug/`，不等同于已签名的发布包。

## 数据与模型

任务、笔记和账本保存在当前设备或本地服务，本版本没有跨设备云同步。要使用联网助手，在设置中自行配置模型服务；发送的对话和主动分享的内容会按功能交给所选服务商。请勿提交 API 密钥、数据库、备份或 Android 签名文件。

## 开发与验证

| 路径 | 内容 |
| --- | --- |
| `android/` | Android 工程、Compose 界面和原生集成 |
| `mobile/` | 移动端界面描述与交互 |
| `src/` | 领域逻辑、助手和工具调用 |
| `public/`、`server.mjs` | 网页端与本地服务入口 |
| `test/` | 回归测试 |

- `npm run build:web`：构建网页资产。
- `npm test`：运行回归测试。当前已知 `test/native-visual.test.mjs` 有一项「今日」助手入口断言未通过。

## 发布说明

本仓库是日序 1.2.1「晴海」的独立公开源码快照，不包含原开发仓库的提交历史。
