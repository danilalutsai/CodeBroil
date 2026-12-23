import { ref, watchEffect } from 'vue';

export type ThemePref = 'system' | 'light' | 'dark';
const KEY = 'codebroil-theme';

function stored(): ThemePref {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

const media = window.matchMedia('(prefers-color-scheme: dark)');
const systemDark = ref(media.matches);
media.addEventListener('change', (e) => {
  systemDark.value = e.matches;
});

/** The user's choice, remembered between visits. */
export const themePref = ref<ThemePref>(stored());

watchEffect(() => {
  const pref = themePref.value;
  if (pref === 'system') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, pref);
  const dark = pref === 'dark' || (pref === 'system' && systemDark.value);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
});
