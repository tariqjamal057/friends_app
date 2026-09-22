# Streaming Documentation

Deep-dive documentation of the live streaming / call stack of *Friend Live*
mediasoup-based, no third-party streaming vendor.

| # | Document | Read when you want to know… |
|---|---|---|
| 00 | [Architecture overview](./00-overview.md) | how the pieces fit, security model, why restarts survive |
| 01 | [SFU media service](./01-sfu-media-service.md) | every SFU endpoint, transports/producers/consumers lifecycle |
| 02 | [API orchestrator](./02-api-orchestrator.md) | socket gateway, go-live/rooms/sessions/calls services, billing, presence, reconcilers |
| 03 | [End-to-end flows](./03-flows.md) | sequence diagrams: create session → live in call → end, per-client and per-server steps |
| 04 | [Viewer client](./04-client-web.md) | `useLiveRoom`, `useCall`, previews, pages wiring |
| 05 | [Creator client](./05-client-studio.md) | `BroadcastContext` broadcast engine, `switchTo` chain, studio pages |
| 06 | [Data & events reference](./06-data-and-events.md) | Prisma models, full socket/InternalEvent catalogs, Redis keys, infra/timings |

Suggested reading order: `00 → 03 → 02 → 04/05 → 01 → 06`.
