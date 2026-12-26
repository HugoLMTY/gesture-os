import type { Hands } from 'gesture-os/hands'
declare const hands: Hands
declare const socket: WebSocket
// ---8<---
import { createNetworkSource } from 'gesture-os/hands'

const net = createNetworkSource()
hands.attach(net)
void net.start()                                     // frames pushed before this are ignored

socket.onmessage = (message) => {
  const data = JSON.parse(String(message.data))
  if (data.type === 'hands') net.pushPhone(data, Date.now())   // an iPhone's Vision message
  else net.push(data)                                 // a HandFrame; a malformed one is dropped
}
