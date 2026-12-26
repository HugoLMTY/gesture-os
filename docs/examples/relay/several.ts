import type { Transport } from 'gesture-os/transport'
declare const link: Transport
declare const chosen: Set<string>
// ---8<---
// One message, one rate-limit count; each recipient sees only its own id in `to`
const sent = link.send({ channel: 'app:notes', type: 'share', to: [...chosen], body: { id: 42 } })
if (!sent) console.warn('nobody reachable, or the list is empty or longer than 64')
