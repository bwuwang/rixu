# 日序 · Rixu

**Android 上的个人计划与自律教练**

日序把今天的安排、实际投入和下一步放在一起。计划被打断后，你可以从上次确认的进度继续。

[快速构建](android/README.md) · [架构与数据流](docs/architecture.md) · [开发文档](docs/README.md) · [贡献指南](CONTRIBUTING.md) · [变更记录](CHANGELOG.md)

| 当前版本 | Android | 应用 ID | 产品范围 |
| --- | --- | --- | --- |
| 1.2.3（23） | 8.0 及以上，目标 API 36 | `app.rixu.workspace` | Android 单端，数据保存在本机 |

## 从一次被打断的计划开始

假设你为英语复习预留了 25 分钟，现在只有 10 分钟。

1. 在「今日」选择「先做 10 分钟」。计时可以暂停，暂停时长不计入投入。
2. 结束后核对实际投入。确认 10 分钟后，原估时保留为 25 分钟，预计还需 15 分钟，任务仍为待做。
3. 回到任务继续，或向已连接的教练说「继续上次专注」。教练先给出操作预览，你确认后开始计时。
4. 真正做完时再勾选完成。误记的投入可在「设置 → 本机活动 → 专注记录」撤销，其他轮次不受影响。

日序还支持长期目标与里程碑、习惯、随心记、资料引用和本地账本。账单导入需要本人选择文件、核对并确认。

## 联网与隐私

- 手动记录、任务管理、专注计时和历史查看可离线使用。断网或未配置模型时，助手不提供对话，也不会自动补发离线记录。
- 在「更多 → 模型连接」配置兼容的模型服务。对话内容、主动引用的资料和获准分享的查询结果会发送给所选服务商。Android 使用 Keystore 保护模型凭据。
- 应用中的写入类工具先生成待确认的操作卡。会话队列保存在进程内，中断后可查找已提交的回执，不能恢复所有待发消息。
- 当前没有多端云同步或远程监控。仓库里的网页和本地服务用于开发、回归和共享逻辑维护。

## 快速开始

需要 Node.js 24、JDK 17 或 21、Android SDK Platform 36、Build-Tools 36.0.0。确保 `node` 可从 Gradle 使用的 PATH 运行，设置 `ANDROID_HOME` 或在 Android Studio 中配置 SDK。

```sh
git clone https://github.com/bwuwang/rixu.git
cd rixu
npm ci
npm test
```

从仓库根目录构建 Android 调试包。

| 环境 | 命令 |
| --- | --- |
| Windows PowerShell | `./android/gradlew.bat -p android :app:assembleDebug` |
| Linux / macOS | `./android/gradlew -p android :app:assembleDebug` |

输出位于 `android/app/build/outputs/apk/debug/app-debug.apk`。构建和自动化测试无需真实模型密钥。首次安装依赖需要网络。建议使用独立的调试包名进行真机测试，详见 [Android 开发说明](android/README.md)。

## 代码地图

| 目录 | 职责 |
| --- | --- |
| [android/](android/) | Kotlin Compose 界面，Java 系统接入、模型网关与凭据管理 |
| [mobile/](mobile/) | 移动端页面状态、交互指令、原生界面所需的数据 |
| [src/](src/) | 领域规则、专注计算、Agent 编排、上下文与本机事务 |
| [scripts/](scripts/) | 构建脚本。Gradle 通过 `build-native.mjs` 打包移动端运行逻辑 |
| [public/](public/) · [server.mjs](server.mjs) | 与 Android 复用的模块、资源，以及保留的本地开发入口 |
| [test/](test/) | Node 测试、IndexedDB 模拟与模型网关替身 |
| [docs/](docs/README.md) | 当前架构、产品方向、验收方法与历史资料 |

## 参与开发

从最新 `main` 建立短期分支。功能与领域测试一起提交，行为改变时同步更新文档。通过 Pull Request 说明用户场景、风险和验证结果。开始前请阅读 [贡献指南](CONTRIBUTING.md)，尤其是提交邮箱、测试数据与截图脱敏要求。
