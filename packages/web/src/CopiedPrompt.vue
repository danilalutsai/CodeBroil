<script setup lang="ts">
defineProps<{ prompt: string; copied: boolean }>()
</script>

<template>
  <div v-if="prompt" class="copied-prompt" role="status">
    <p>
      <strong>{{ copied ? 'Copied.' : 'Copy this.' }}</strong>
      Paste it to your agent to continue:
    </p>
    <pre>{{ prompt }}</pre>
  </div>
</template>
