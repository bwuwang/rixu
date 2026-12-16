# Android 架构与业务边界

[文档目录](README.md) · 基线 1.2.3

## 一次点击经过哪些模块

```mermaid
flowchart TD
  UI["Compose 页面"] -->|动作编号与表单值| Bridge["MainActivity / CoastHost"]
  Bridge --> Mobile["mobile 页面逻辑"]
  Mobile --> Api["src/preview.mjs 进程内请求"]
  Api --> Domain["领域规则与助手工具"]
  Api <-->|事务读写| DB[("设备 IndexedDB")]
  Api <-->|仅在线模型请求| Gateway["Android 原生模型网关"]
  Gateway <--> Provider["用户配置的服务商"]
  Api -->|状态与回执| Mobile
  Mobile -->|界面描述| UI
```

可见页面用 Kotlin Compose 实现。内部 WebView 承载移动端脚本和已有 IndexedDB 数据，脚本宿主禁止直接访问网络。Android 使用进程内请求分发，启动应用不需要运行 Node 服务。桌面开发服务的 SQLite 与手机数据相互独立。

| 边界 | 主要入口 | 维护原则 |
| --- | --- | --- |
| 原生呈现 | [CoastHost.kt](../android/app/src/main/java/app/rixu/workspace/CoastHost.kt)、[页面目录](../android/app/src/main/java/app/rixu/workspace/ui/screens/) | 从界面描述读取字段，动作回传时保留当前帧和表单状态 |
| 系统能力 | [MainActivity.java](../android/app/src/main/java/app/rixu/workspace/MainActivity.java)、[WorkspaceModels.java](../android/app/src/main/java/app/rixu/workspace/WorkspaceModels.java) | 网络状态、密钥、文件选择与提醒由原生侧处理 |
| 页面交互 | [main.mjs](../mobile/main.mjs)、[ui.mjs](../mobile/ui.mjs)、[tasks.mjs](../mobile/tasks.mjs)、[chat.mjs](../mobile/chat.mjs) | 生成界面描述，调用业务入口，用返回状态刷新页面 |
| 事务和领域 | [preview.mjs](../src/preview.mjs)、[domain.mjs](../src/domain.mjs)、[focus.mjs](../src/focus.mjs) | 校验与状态变更集中管理。新增数据字段要考虑旧工作区升级 |
| Agent | [assistant.mjs](../src/assistant.mjs)、[agent-tools.mjs](../src/agent-tools.mjs)、[context.mjs](../src/context.mjs) | 工具目录、上下文预算、执行结果与授权分离 |

## 专注的三种时间

- `duration` 是用户估计的任务总时长。
- `slotMinutes` 是本次占用的日历时段。重排可分配较短时段，提醒与冲突校验使用此值。
- `focusLog` 保存已确认的投入。按任务汇总时忽略已撤销的记录。日统计按一轮结束时的本地日期归属，跨午夜的一轮不会拆分成两天。

剩余估时取总估时减去确认投入，最低为零。默认下一轮取剩余估时和当前时段的较小值。达到估时仍可追加专注。只有用户确认完成后，才更新任务完成与关联里程碑。

`focus.record` 核对当前会话标识，按有效计时的整分钟限制确认值。重复提交不能给同一轮重复记时。撤销只影响目标记录。确认与撤销都会更新任务版本，让旧操作卡失效。

## 助手边界

1. 有可用模型连接时才能对话。纯文本按条件流式返回。工具、附件与引用走结构化路径。断网后保留手动入口，不能在本机模拟回答。
2. 每轮最多 3 次模型请求、6 步工具评估，时间预算 25 秒。默认只回传工具状态。设备状态观察值和用户授权分享的日程有各自的返回范围。
3. `focus.progress` 在设备上查询已确认投入。模型发起工具请求不代表已获准读取整份工作区。不要将本机明细自动放进后续模型历史。
4. 写入类工具生成草稿，确认时再次校验状态。提交回执与工作区变更一同保存。展示成功必须以本机结果为依据。
5. [会话队列](../src/agent-queue.mjs) 按会话串行，存在内存中。[恢复索引](../src/agent-recovery.mjs) 仅保留请求标识与时间，最多 16 条、24 小时。进程恢复可以查找已提交结果，未发送队列不能续跑。

## 维护时容易漏掉的地方

- 修改工具时同步函数目录、JSON 兼容目录、临时会话限制、权限及移动端预览。
- 修改存储时保留旧脚本来源与数据库名，检查缺字段升级和重复请求。发布前用合成数据模拟从旧版本升级。
- `public/` 中的账本解析与礼花等代码仍被 Android 引用。清理旧网页前先检查导入关系。
