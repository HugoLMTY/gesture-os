<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef } from 'vue'
type Item = { id: string; name: string; parent: string; folder?: boolean }
declare function load(): Promise<Item[]>
declare function save(items: Item[]): Promise<void>
// ---8<---
import {
  MDrag, MFlipGroup, MMoveSheet, vDragSource, vDropTarget,
  type MDragEvent, type MoveDestination,
} from 'mastok/drag'

const items = shallowRef<Item[]>([])
const open = reactive(new Set<string>())
const status = ref('')
const moving = ref<string>()
const sheet = ref(false)
onMounted(async () => { items.value = await load() })

const find = (id: string) => items.value.find((i) => i.id === id)
function canMove(id: string, into: string): boolean {
  if (find(id)?.parent === into) return false
  for (let f: string | undefined = into; f; f = find(f)?.parent) if (f === id) return false
  return true
}

async function move(id: string, into: string) {
  const before = items.value
  items.value = before.map((i) => (i.id === id && canMove(id, into) ? { ...i, parent: into } : i))
  try {
    await save(items.value)
    status.value = 'Moved'
  } catch {
    items.value = before
    status.value = 'Not saved'
  }
}

/** The tree as the lines that show: `all` also goes into closed folders, for the sheet. */
function lines(all: boolean, parent = 'root', depth = 0): { item: Item; depth: number }[] {
  return items.value.filter((i) => i.parent === parent).flatMap((item) => [
    { item, depth },
    ...(item.folder && (all || open.has(item.id)) ? lines(all, item.id, depth + 1) : []),
  ])
}
const shown = computed(() => lines(false))
const folders = computed<MoveDestination[]>(() => [
  { id: 'root', label: 'Library', depth: 0 },
  ...lines(true).filter((l) => l.item.folder).map((l) => ({ id: l.item.id, label: l.item.name, depth: l.depth + 1 })),
])

const drop = (e: MDragEvent) => void move(e.source as string, e.target as string)
const unfold = (e: MDragEvent) => { open.add(e.target as string) }
const cancel = (e: MDragEvent) => { if (e.reason === 'refused') status.value = 'It cannot go there' }
const toggle = (item: Item) => { if (item.folder && !open.delete(item.id)) open.add(item.id) }
function ask(id: string) {
  moving.value = id
  sheet.value = true
}
</script>

<template>
  <MDrag :accept="canMove" @drop="drop" @open="unfold" @cancel="cancel">
    <div v-drop-target="'root'">
      <MFlipGroup tag="ul">
        <!-- a folder's line takes drops; every line can be taken -->
        <li v-for="{ item, depth } in shown" :key="item.id" :style="{ paddingLeft: `${depth * 20}px` }">
          <div v-if="item.folder" v-drop-target="item.id">
            <div v-drag-source="item.id" @click="toggle(item)">
              {{ item.name }} <button type="button" @click.stop="ask(item.id)">Move to…</button>
            </div>
          </div>
          <div v-else v-drag-source="item.id">
            {{ item.name }} <button type="button" @click="ask(item.id)">Move to…</button>
          </div>
        </li>
      </MFlipGroup>
    </div>
  </MDrag>
  <p role="status">{{ status }}</p>

  <MMoveSheet
    v-model:open="sheet"
    :destinations="folders"
    :source="moving"
    :item="moving ? find(moving)?.name : undefined"
    :accept="canMove"
    @move="(folder) => move(moving!, folder.id)"
  />
</template>
