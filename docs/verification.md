# 测试与发布

[文档目录](README.md) · [贡献指南](../CONTRIBUTING.md)

## 按改动选测试

在仓库根目录先运行 `npm ci`。开发时选择对应路径，提交前执行 `npm test`。模拟网关只返回测试数据，无需真实密钥。

| 范围 | 命令 |
| --- | --- |
| 任务与分轮专注 | `node --test test/focus.test.mjs test/flows.test.mjs` |
| 工具协议、权限与预算 | `node --test test/agent-tools.test.mjs test/agent-budget.test.mjs` |
| 对话、断网、请求恢复 | `node --test test/chat-routing.test.mjs test/agent-recovery.test.mjs test/coast-chat.test.mjs` |
| 移动端状态与界面描述 | `node --test test/native-visual.test.mjs test/mobile-runtime.test.mjs` |
| Android 编译与资源打包 | `./android/gradlew -p android :app:assembleDebug`，Windows 使用 `gradlew.bat` |

Node 测试覆盖业务和界面描述。实际 Compose 布局、系统权限、设备厂商后台策略与真实模型需要单独验收。

## 需要时进行的真机走查

1. 用隔离测试包和虚构数据建立 25 分钟的待办，选择 10 分钟短专注。暂停后恢复，确认暂停不计入。
2. 结束后确认 10 分钟。预期任务仍待做，剩余 15 分钟。撤销该轮，预期估时恢复、用户后续编辑保留。
3. 切断网络，检查对话不可发送、历史可读、手动添加任务和笔记可用。恢复连接，确认手动记录不会被自动发送。
4. 涉及模型接入时，用受控测试连接确认草稿、确认和实际结果一致。中断后先核对回执，避免重复提交。
5. 涉及原生界面时，走查小屏、大字号、深浅色、系统返回和减少动态效果。截图用虚构数据，裁掉个人通知。

## 版本发布清单

- 同步 Android 的 `versionName`、递增的 `versionCode`、设置页版本、npm 元数据与变更记录。
- 从干净检出安装锁定依赖并构建。确认包名、版本、签名、存储迁移与回退方案。
- 在 PR 中列出通过、未执行和受阻的检查。不要把模拟测试当作真机或在线模型验收。
- 合并后由维护者决定标签与发布渠道。签名密钥在仓库外管理。调试包不能作为正式分发包。
- 若出现回归，先停止分发，核对数据兼容性，再使用回滚提交或修复版。不要通过清除用户数据来掩盖迁移问题。
