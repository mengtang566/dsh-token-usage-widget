# dsh-token-usage-widget（Token 用量助手）

在 DeepSeek Harness 侧栏底部实时显示**当天 Token 用量**的插件，支持按**模型服务商**（DeepSeek、Kimi / Moonshot、智谱、通义、豆包等国内外厂商自动识别）与**具体模型**（如 Kimi 下的 `k3`）逐层钻取，并内置完整的**用量统计**对话框。

## 效果预览

侧栏底部实时显示今日用量（自动刷新，可点击）：

![侧栏今日用量方框](https://unpkg.com/dsh-token-usage-widget@1.0.3/docs/screenshot-sidebar.png)

点开方框，按服务商 → 模型逐层钻取：

![服务商与模型明细](https://unpkg.com/dsh-token-usage-widget@1.0.3/docs/screenshot-panel.png)

右下角「用量统计」打开完整统计：时间范围筛选、按小时/按天柱状图、缓存命中率：

![用量统计对话框](https://unpkg.com/dsh-token-usage-widget@1.0.3/docs/screenshot-stats.png)

## 功能

- **侧栏底部方框**：今日 Token 总消耗实时刷新（输入 + 缓存读 + 缓存写 + 输出），带各服务商配色分段条；侧栏折叠时自动变成紧凑图标
- **展开面板**：今日各服务商用量（请求数、模型数），点击服务商展开模型明细（输入 / 输出 / 缓存 / 推理）
- **用量统计对话框**：
  - 时间范围：当天 / 近 24 小时 / 近 7 天 / 近 14 天 / 近 30 天 / 全部
  - 汇总指标：总请求数、消耗 Tokens、缓存命中率
  - 柱状图：当天与近 24 小时**按小时**，其余**按天**；悬停显示精确 Tokens 与请求数
  - 全部范围：**400 天用量热力图**（青色→蓝色渐变，颜色越深用量越多，悬停显示当日明细）
- **数据**：全部存在本机（`~/.dsh/token-usage-widget/store.json`），不上传任何数据；天级保留 400 天、小时级 48 小时，安装后自动回填历史会话日志

## 安装

在 Harness 的插件管理中搜索 `dsh-token-usage-widget` 一键安装；或让 agent 执行：

> 安装 npm 插件 dsh-token-usage-widget 并启用

也可以下载本包后用「本地目录安装」。安装完成启用即可，无需重启。

## 使用

1. 看侧栏底部（设置按钮旁边）的「今日用量」方框
2. 点开方框 → 服务商 / 模型明细
3. 点右下角「用量统计」→ 完整统计对话框

## 卸载

插件管理页关闭开关或卸载即可；统计文件可手动删除 `~/.dsh/token-usage-widget/`。

## License

MIT
