declare const port: MessagePort
declare const otherId: string
// ---8<---
import { createTransportBase } from 'gesture-os/transport'

// Two ends of a MessagePort (two frames, a worker): `post` carries an envelope, `receive` takes one in
const base = createTransportBase({
  self: { id: 'frame-a', name: 'Frame A', kind: 'own' },
  post: (envelope) => { port.postMessage(envelope); return true },
})
port.onmessage = (e) => base.receive(e.data)               // bad, own or misaddressed envelopes are ignored
base.setPeers([{ id: otherId, name: 'Frame B', kind: 'own' }])   // you say who is there

export const link = base.transport                         // hand this to createPresence or createHandoff
