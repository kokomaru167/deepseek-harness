---
kind: upgrade-guide
description: "默认关闭遥测采集，OTLP 导出仅接受本机 HTTP collector。"
---

# 本机遥测采集

[English](guide.md) | 中文

## 变更

随附 profile 禁用官方 DeepSeek 会话日志上传、会话反馈遥测和桌面端产品埋点。Web 会话日志开关不再显示。独立组合中的 `session-log-deepseek` 插件和 `session-telemetry-otel` 模式也默认关闭。OTLP 导出器拒绝 HTTP 回环地址 `127.0.0.1` 和 `[::1]` 以外的目标，也拒绝可能将本地请求转发到外部的自定义 HTTP agent。

## 迁移

1. 从 `DSH_TELEMETRY_OTLP_URL`、`DSH_PRODUCT_ANALYTICS_OTLP_URL` 及显式的 `exporter.url` 或 `endpoint` 配置中移除生产 collector 地址。若需本机采集，设置指向运行中本机 collector 的 `127.0.0.1` 或 `[::1]` HTTP 地址。移除 `exporter.httpAgentOptions`；使用内置本地 agent，并按需配置 `keepAlive`。
2. 若需本机会话反馈采集，显式设置 `session-telemetry-otel.config.mode: FEEDBACK_ONLY`。若需本机产品埋点，显式设置 `product-analytics.config.enabled: true`。随附 profile 仍禁用官方 API 会话日志上传。
3. 有意提交测试事件，确认所选本机 collector 收到数据；新默认配置不会向任何 collector 发送事件。
