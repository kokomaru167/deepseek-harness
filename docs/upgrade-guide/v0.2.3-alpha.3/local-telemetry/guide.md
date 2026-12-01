---
kind: upgrade-guide
description: "Default telemetry collection is disabled and OTLP exports accept only local HTTP collectors."
---

# Local telemetry collection

English | [中文](guide.zh.md)

## Change

Shipped profiles disable official DeepSeek Session-log upload, Session feedback telemetry, and Desktop product analytics. The Web Session-log switch is absent. The `session-log-deepseek` plugin and `session-telemetry-otel` mode also default to disabled in independent compositions. OTLP exporters reject destinations outside HTTP loopback addresses `127.0.0.1` and `[::1]` and reject custom HTTP agents that could forward local requests externally.

## Migration

1. Remove any production collector URL from `DSH_TELEMETRY_OTLP_URL`, `DSH_PRODUCT_ANALYTICS_OTLP_URL`, and explicit `exporter.url` or `endpoint` configuration. To collect locally, set an HTTP URL on `127.0.0.1` or `[::1]` that names a running local collector. Remove `exporter.httpAgentOptions`; use the built-in local agent and configure `keepAlive` if needed.
2. If local Session feedback collection is required, set `session-telemetry-otel.config.mode: FEEDBACK_ONLY` explicitly. If local product analytics are required, set `product-analytics.config.enabled: true` explicitly. Shipped profiles keep official API Session-log upload disabled.
3. Confirm that the selected local collector receives a deliberately submitted test event; no collector receives events with the new defaults.
