import type { Transport } from 'gesture-os/transport'
declare const transport: Transport
declare const host: HTMLElement
// ---8<---
import { createCommands, attachKeys } from 'gesture-os'
import { createHandoff, createHandoffSpatial } from 'gesture-os/handoff'

const os = createCommands({
  bindings: {
    'handoff.send': ['key:Mod+Alt+S'],
    'handoff.throwLeft': ['key:Mod+Alt+ArrowLeft'],
    'handoff.throwRight': ['key:Mod+Alt+ArrowRight'],
  },
})
attachKeys(window, os)

const handoff = createHandoff({ transport, os })               // registers handoff.send, copy and cancel
const spatial = createHandoffSpatial({                         // registers handoff.throw*
  handoff, transport, os, device: 'desk',
  size: () => ({ width: host.clientWidth, height: host.clientHeight }),
})

os.run('handoff.copy')                                         // no `to`: works when there is one target
spatial.throwTo('left', { mode: 'copy' })                      // the same without commands
