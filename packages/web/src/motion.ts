import { gsap } from 'gsap'
import { type Directive, onUnmounted, type Ref, ref, watch } from 'vue'

/** People who ask their system for less motion get none. */
const still = window.matchMedia('(prefers-reduced-motion: reduce)')

function rise(targets: gsap.TweenTarget, delay = 0) {
  gsap.from(targets, {
    autoAlpha: 0,
    y: 14,
    duration: 0.45,
    delay,
    stagger: 0.07,
    ease: 'power2.out',
    clearProps: 'opacity,visibility,transform',
  })
}

const observers = new WeakMap<Element, IntersectionObserver>()

/**
 * Fades an element in as it appears. `.children` does so one child after the other,
 * `.scroll` waits until it is scrolled into view. The value is a delay in seconds.
 */
export const vRise: Directive<HTMLElement, number | undefined, 'children' | 'scroll'> = {
  mounted(el, { value, modifiers }) {
    if (still.matches) return
    const targets = modifiers.children ? Array.from(el.children) : el
    if (!modifiers.scroll) return rise(targets, value)
    gsap.set(targets, { opacity: 0 })
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      observer.disconnect()
      gsap.set(targets, { clearProps: 'opacity' })
      rise(targets, value)
    })
    observer.observe(el)
    observers.set(el, observer)
  },
  beforeUnmount(el) {
    observers.get(el)?.disconnect()
    gsap.killTweensOf([el, ...Array.from(el.children)])
  },
}

/** The chosen option: a small pop when right, a small shake when wrong. */
export function react(el: Element, right: boolean) {
  if (still.matches) return
  if (right) gsap.fromTo(el, { scale: 0.97 }, { scale: 1, duration: 0.5, ease: 'back.out(3)' })
  else gsap.fromTo(el, { x: -6 }, { x: 0, duration: 0.5, ease: 'elastic.out(1, 0.3)' })
}

/** Follows a number of points, counting up or down to it in half points. */
export function useCounter(value: () => number, from = value()): Ref<number> {
  const shown = ref(from)
  const at = { n: from }
  let tween: gsap.core.Tween | undefined
  watch(
    value,
    (n) => {
      tween?.kill()
      if (still.matches || n === at.n) {
        at.n = n
        shown.value = n
        return
      }
      tween = gsap.to(at, {
        n,
        duration: 0.6,
        ease: 'power1.out',
        onUpdate: () => {
          shown.value = Math.round(at.n * 2) / 2
        },
        onComplete: () => {
          shown.value = n
        },
      })
    },
    { immediate: true },
  )
  onUnmounted(() => tween?.kill())
  return shown
}
