// ---8<---
import { checkLayout } from 'gesture-os/layout'

const { errors, warnings } = checkLayout({
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['a', 'zz'] } },
  items: {
    a: { type: 'action', icon: 'Eye', label: 'A' },
    b: { type: 'action', icon: 'eye', label: 'B' },
  },
})

console.log(errors)     // items.a.icon: not kebab-case; zones.bottom.items[1]: "zz" is not defined
console.log(warnings)   // items.b: defined but placed in no zone
