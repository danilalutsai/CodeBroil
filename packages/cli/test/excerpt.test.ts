import { describe, expect, it } from 'vitest';
import { leadFor } from '../src/excerpt.js';

const VUE = `<script setup lang="ts">
const a = 1
const b = 2
</script>

<template>
  <div>
    <input
      type="text"
      value="x"
    />
  </div>
</template>

<style scoped>
.a {
  color: red;
}
</style>`.split('\n');
const lead = (firstLine: number, file = 'src/A.vue') => leadFor(file, VUE, firstLine);

describe('what a slice of a .vue file needs to be coloured right', () => {
  it('is the tag of the block around it', () => {
    expect(lead(3)).toEqual(['<script setup lang="ts">']);
    expect(lead(7)).toEqual(['<template>']);
  });
  it('includes the element or rule the slice starts inside', () => {
    expect(lead(10)).toEqual(['<template>', '    <input', '      type="text"']);
    expect(lead(17)).toEqual(['<style scoped>', '.a {']);
  });
  it('is nothing at the start, between blocks, or in other files', () => {
    expect(lead(1)).toEqual([]);
    expect(lead(5)).toEqual([]);
    expect(lead(3, 'src/a.ts')).toEqual([]);
  });
});
