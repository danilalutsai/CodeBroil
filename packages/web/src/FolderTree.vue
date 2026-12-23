<script setup lang="ts">
import { computed, reactive } from 'vue';

/**
 * The Project's folders and code files. A name opens or closes a folder; a checkbox picks it.
 * Several can be picked. OK with nothing picked means the whole Project, when that is allowed.
 */
const props = defineProps<{ files: string[]; wholeAllowed: boolean }>();
const picked = defineModel<string[]>({ required: true });
const emit = defineEmits<{ ok: [] }>();

interface Node {
  name: string;
  path: string;
  children?: Node[];
}

const tree = computed(() => {
  const root: Node = { name: '', path: '', children: [] };
  for (const file of props.files) {
    let at = root;
    const parts = file.split('/');
    parts.forEach((name, i) => {
      const path = parts.slice(0, i + 1).join('/');
      const folder = i < parts.length - 1;
      let next = at.children?.find((c) => c.name === name);
      if (!next) {
        next = { name, path, ...(folder && { children: [] }) };
        at.children?.push(next);
      }
      at = next;
    });
  }
  const sort = (n: Node) => {
    n.children?.sort(
      (a, b) => Number(!a.children) - Number(!b.children) || a.name.localeCompare(b.name),
    );
    n.children?.forEach(sort);
  };
  sort(root);
  return root.children ?? [];
});

const open = reactive(new Set<string>());

/** Only what is visible, as a flat list: a big Project stays fast. */
const rows = computed(() => {
  const out: { node: Node; depth: number }[] = [];
  const add = (nodes: Node[], depth: number) => {
    for (const node of nodes) {
      out.push({ node, depth });
      if (node.children && open.has(node.path)) add(node.children, depth + 1);
    }
  };
  add(tree.value, 0);
  return out;
});

const inside = (path: string, folder: string) => path.startsWith(`${folder}/`);
/** Picked through a folder above it. */
const covered = (path: string) => picked.value.some((p) => inside(path, p));

function toggleOpen(path: string) {
  if (open.has(path)) open.delete(path);
  else open.add(path);
}

function togglePick(path: string) {
  picked.value = picked.value.includes(path)
    ? picked.value.filter((p) => p !== path)
    : [...picked.value.filter((p) => !inside(p, path)), path];
}

const canOk = computed(() => picked.value.length > 0 || props.wholeAllowed);
</script>

<template>
  <div class="tree">
    <p v-if="picked.length" class="tree-picked">
      <button
        v-for="p in picked"
        :key="p"
        type="button"
        class="chip on"
        :aria-label="`Remove ${p}`"
        @click="togglePick(p)"
      >
        {{ p }} ✕
      </button>
    </p>
    <ul class="tree-list" aria-label="Folders and files">
      <li
        v-for="{ node, depth } in rows"
        :key="node.path"
        :style="{ paddingLeft: `${depth * 1.2}rem` }"
      >
        <input
          type="checkbox"
          :checked="picked.includes(node.path) || covered(node.path)"
          :disabled="covered(node.path)"
          :aria-label="`Pick ${node.path}`"
          @change="togglePick(node.path)"
        />
        <button
          type="button"
          class="tree-name"
          :class="{ folder: node.children }"
          :aria-expanded="node.children ? open.has(node.path) : undefined"
          @click="node.children ? toggleOpen(node.path) : togglePick(node.path)"
        >
          <span class="tree-arrow" aria-hidden="true">{{
            node.children ? (open.has(node.path) ? '▾' : '▸') : ''
          }}</span>
          {{ node.name }}{{ node.children ? '/' : '' }}
        </button>
      </li>
    </ul>
    <div class="tree-foot">
      <span class="muted small">
        {{
          picked.length
            ? `${picked.length} picked`
            : wholeAllowed
              ? 'Nothing picked: the whole project'
              : 'Pick at least one folder or file'
        }}
      </span>
      <button type="button" class="primary" :disabled="!canOk" @click="emit('ok')">OK</button>
    </div>
  </div>
</template>
