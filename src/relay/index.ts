// gesture-os/relay: the server side (Node). Never imported by the browser entries.
export { cleanUser, createRelayCore, isValidMeta, isValidName, MAX_META_BYTES, MAX_NAME } from './core.ts'
export type { BridgeApi, BridgeEvent, BridgeFailure, BridgeOptions, BridgeRequest, Connection, RelayCore, RelayCoreOptions, RelaySink, RelayWho, SendFailure, SendResult } from './core.ts'
export { createRelay, normalizeAddress } from './http.ts'
export type { Relay, RelayOptions, Who } from './http.ts'
