<script setup lang="ts">
import { onUnmounted, shallowRef } from 'vue'
import { directTransport, relayTransport, type Peer, type TransportStatus } from 'gesture-os/transport'
import { MBridgeDialog, MBridgeMark, MBridgeRequests } from 'mastok/handoff'

declare function show(note: unknown): void
// ---8<---
const relay = relayTransport('/api/gos', { name: localStorage.screenName ?? 'Screen' })
const link = directTransport(relay)
const peers = shallowRef<readonly Peer[]>([])
const status = shallowRef<TransportStatus>(link.status)
const bridging = shallowRef(false)

link.onPeers((p) => { peers.value = p })
link.onStatus((s) => { status.value = s })
link.on('app:notes', (msg) => show(msg.body))
onUnmounted(() => link.close())

const send = (to: string) => link.send({ channel: 'app:notes', type: 'add', to, body: { text: 'For you' } })
const linkBase = location.href.split('#')[0]
</script>

<template>
  <p>{{ status }}</p>
  <ul>
    <li v-for="p in peers" :key="p.id">
      <button type="button" @click="send(p.id)">{{ p.kind === 'bridge' ? `${p.user ?? p.name} (guest)` : p.name }}</button>
    </li>
  </ul>
  <button type="button" @click="bridging = true">Connect another account</button>
  <MBridgeDialog v-model="bridging" :bridge="relay.bridge" :link-base="linkBase" />
  <MBridgeRequests :bridge="relay.bridge" />
  <MBridgeMark :bridge="relay.bridge" />
</template>
