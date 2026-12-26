<script setup lang="ts">
import type { Participant, Presence } from 'gesture-os/presence'
import { MPresenceAvatars } from 'mastok/presence'
// ---8<---
const props = defineProps<{ presence: Presence }>()
// An owner changes roles from an avatar's menu. Here guests of another account can only watch or comment.
const roles = (p: Participant | { kind: string }) =>
  p.kind === 'bridge' ? (['comment', 'observer'] as const) : (['full', 'comment', 'observer'] as const)
</script>

<template>
  <MPresenceAvatars :presence="props.presence" :roles="roles" />
</template>
