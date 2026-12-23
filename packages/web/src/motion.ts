import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { type Directive, onUnmounted, type Ref, ref, watch } from 'vue';

gsap.registerPlugin(ScrollTrigger);

/** People who ask their system for less motion get none. */
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
const fine = window.matchMedia('(hover: hover) and (pointer: fine)');

// Content arrives and opens while the page is shown, which moves what scroll animations watch.
let refreshing: ReturnType<typeof setTimeout> | undefined;
new ResizeObserver(() => {
  clearTimeout(refreshing);
  refreshing = setTimeout(() => ScrollTrigger.refresh(), 150);
}).observe(document.body);

const CLEAR = 'opacity,visibility,transform';
const FROM = { up: { y: 14 }, left: { x: -28 }, right: { x: 28 } } as const;

function rise(targets: gsap.TweenTarget, delay = 0, from: keyof typeof FROM = 'up') {
  gsap.from(targets, {
    autoAlpha: 0,
    ...FROM[from],
    duration: 0.5,
    delay,
    stagger: 0.07,
    ease: 'power3.out',
    clearProps: CLEAR,
  });
}

const triggers = new WeakMap<Element, ScrollTrigger>();

/**
 * Fades an element in as it appears; the argument is where from (up, left, right).
 * `.children` does so one child after the other, `.scroll` waits until it is scrolled
 * into view. The value is a delay in seconds.
 */
export const vRise: Directive<HTMLElement, number | undefined, 'children' | 'scroll'> = {
  mounted(el, { value, modifiers, arg }) {
    if (still.matches) return;
    const from = arg && arg in FROM ? (arg as keyof typeof FROM) : 'up';
    const targets = modifiers.children
      ? Array.from(el.children).filter((c) => !c.matches('[aria-hidden="true"]'))
      : el;
    if (!modifiers.scroll) return rise(targets, value, from);
    // Opacity only: still findable, still scrolled to.
    gsap.set(targets, { opacity: 0 });
    triggers.set(
      el,
      ScrollTrigger.create({
        trigger: el,
        start: 'top 88%',
        once: true,
        onEnter: () => {
          gsap.set(targets, { clearProps: CLEAR });
          rise(targets, value, from);
        },
      }),
    );
  },
  beforeUnmount(el) {
    triggers.get(el)?.kill();
    gsap.killTweensOf([el, ...Array.from(el.children)]);
  },
};

/** Cards that lean towards the pointer, a little. */
export const vTilt: Directive<HTMLElement> = {
  mounted(el) {
    if (!fine.matches) return;
    const lean = (e: PointerEvent) => {
      if (still.matches) return;
      const box = el.getBoundingClientRect();
      const x = (e.clientX - box.left) / box.width - 0.5;
      const y = (e.clientY - box.top) / box.height - 0.5;
      gsap.to(el, {
        rotationY: x * 8,
        rotationX: -y * 8,
        transformPerspective: 700,
        duration: 0.4,
        ease: 'power2.out',
      });
    };
    const back = () =>
      gsap.to(el, { rotationX: 0, rotationY: 0, duration: 0.6, ease: 'elastic.out(1, 0.5)' });
    el.addEventListener('pointermove', lean);
    el.addEventListener('pointerleave', back);
  },
};

/** The main heading: words rise one by one, then the brand word gets its underline. */
export function heroIn(root: HTMLElement) {
  if (still.matches) return;
  const words = root.querySelectorAll('.word');
  gsap
    .timeline({ defaults: { ease: 'power3.out' } })
    .from(words, { yPercent: 70, autoAlpha: 0, rotationX: -50, duration: 0.7, stagger: 0.08 })
    .from(
      root.querySelectorAll('.swoosh'),
      { scaleX: 0, duration: 0.6, ease: 'power2.inOut' },
      '-=0.25',
    )
    .from(
      root.querySelectorAll('.intro-text'),
      { y: 12, autoAlpha: 0, duration: 0.5, stagger: 0.1 },
      '-=0.5',
    )
    .eventCallback('onComplete', () => {
      gsap.set([...Array.from(words), ...Array.from(root.querySelectorAll('.intro-text'))], {
        clearProps: CLEAR,
      });
    });
}

/** The cited lines of a code window fill from the left once it is in view. */
export function sweep(code: HTMLElement) {
  if (still.matches) return;
  gsap.set(code, { '--sweep': '0%' });
  return ScrollTrigger.create({
    trigger: code,
    start: 'top 90%',
    once: true,
    onEnter: () => gsap.to(code, { '--sweep': '100%', duration: 0.7, ease: 'power2.out' }),
  });
}

/** An answer panel that opens rather than appears. */
export function open(el: HTMLElement) {
  if (still.matches) return;
  gsap.from(el, {
    height: 0,
    paddingTop: 0,
    paddingBottom: 0,
    marginTop: 0,
    autoAlpha: 0,
    duration: 0.45,
    ease: 'power3.out',
    clearProps: 'all',
  });
}

/** The chosen option pops when right; when wrong it shakes and the right one answers back. */
export function react(picked: Element, right: boolean, correct?: Element) {
  if (still.matches) return;
  if (right) {
    gsap.fromTo(
      picked,
      { scale: 0.95 },
      { scale: 1, duration: 0.6, ease: 'back.out(4)', clearProps: 'transform' },
    );
    return;
  }
  gsap
    .timeline()
    .fromTo(picked, { x: -10 }, { x: 0, duration: 0.6, ease: 'elastic.out(1.2, 0.25)' })
    .to(
      correct ?? [],
      { scale: 1.03, duration: 0.18, yoyo: true, repeat: 1, ease: 'power1.inOut' },
      0.25,
    )
    .set([picked, correct ?? []], { clearProps: 'transform' });
}

/** The result: grade drops in, numbers follow, and a good grade gets a few sparks. */
export function celebrate(head: HTMLElement, sparks: boolean) {
  if (still.matches) return;
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  tl.from(head.children[0] ?? [], {
    scale: 0.6,
    autoAlpha: 0,
    duration: 0.6,
    ease: 'back.out(2.5)',
  })
    .from(
      Array.from(head.children).slice(1),
      { y: 12, autoAlpha: 0, duration: 0.45, stagger: 0.1 },
      '-=0.3',
    )
    .set(head.children, { clearProps: CLEAR });
  if (!sparks) return;
  const box = head.getBoundingClientRect();
  for (let i = 0; i < 18; i++) {
    const s = document.createElement('span');
    s.className = 'spark';
    s.style.left = `${box.width / 2}px`;
    s.style.top = '2.2rem';
    head.append(s);
    const angle = (i / 18) * Math.PI * 2 + gsap.utils.random(-0.2, 0.2);
    const far = gsap.utils.random(70, 150);
    tl.to(
      s,
      {
        x: Math.cos(angle) * far,
        y: Math.sin(angle) * far * 0.6,
        scale: 0,
        duration: gsap.utils.random(0.7, 1.1),
        ease: 'power2.out',
        onComplete: () => s.remove(),
      },
      0.25,
    );
  }
}

/**
 * Draws the line through the guide's numbers as the reader scrolls, lighting each number.
 * The line runs from the first number to the last one exactly, so it is full once the last is lit.
 */
export function guideLine(list: HTMLElement, line: HTMLElement) {
  const items = Array.from(list.querySelectorAll<HTMLElement>(':scope > li'));
  const last = items.at(-1);
  const fit = () => {
    if (!last) return;
    line.style.bottom = 'auto';
    line.style.height = `${last.offsetTop}px`;
  };
  fit();
  const resized = new ResizeObserver(fit);
  resized.observe(list);
  const made: { kill(): void }[] = [{ kill: () => resized.disconnect() }];
  if (still.matches || !items[0] || !last) return made;
  made.push(
    ScrollTrigger.create({
      trigger: items[0],
      start: 'top 65%',
      endTrigger: last,
      end: 'top 65%',
      scrub: 0.5,
      animation: gsap.fromTo(line, { scaleY: 0 }, { scaleY: 1, ease: 'none' }),
    }),
    ...items.map((li) =>
      ScrollTrigger.create({ trigger: li, start: 'top 65%', toggleClass: 'lit' }),
    ),
  );
  return made;
}

/** Follows a number of points, counting up or down to it in half points. */
export function useCounter(value: () => number, from = value()): Ref<number> {
  const shown = ref(from);
  const at = { n: from };
  let tween: gsap.core.Tween | undefined;
  watch(
    value,
    (n) => {
      tween?.kill();
      if (still.matches || n === at.n) {
        at.n = n;
        shown.value = n;
        return;
      }
      tween = gsap.to(at, {
        n,
        duration: 0.8,
        ease: 'power2.out',
        onUpdate: () => {
          shown.value = Math.round(at.n * 2) / 2;
        },
        onComplete: () => {
          shown.value = n;
        },
      });
    },
    { immediate: true },
  );
  onUnmounted(() => tween?.kill());
  return shown;
}

/**
 * Big buttons that answer the pointer: they lift and glow, a shine runs across them,
 * and a press gives a little squash.
 */
export const vLift: Directive<HTMLElement> = {
  mounted(el) {
    if (!fine.matches) return;
    const label = el.querySelector('strong');
    const up = () => {
      if (still.matches) return;
      gsap.to(el, { y: -4, scale: 1.02, '--glow': 1, duration: 0.35, ease: 'power3.out' });
      gsap.fromTo(
        el,
        { '--shine': '-60%' },
        { '--shine': '160%', duration: 0.8, ease: 'power2.inOut' },
      );
      if (label)
        gsap.fromTo(
          label,
          { y: 0 },
          { y: -2, duration: 0.25, yoyo: true, repeat: 1, ease: 'power1.out' },
        );
    };
    const down = () =>
      gsap.to(el, { y: 0, scale: 1, '--glow': 0, duration: 0.5, ease: 'elastic.out(1, 0.6)' });
    const press = () => {
      if (still.matches) return;
      gsap.fromTo(el, { scale: 0.96 }, { scale: 1.02, duration: 0.45, ease: 'back.out(3)' });
    };
    el.addEventListener('pointerenter', up);
    el.addEventListener('pointerleave', down);
    el.addEventListener('pointerdown', press);
  },
  beforeUnmount(el) {
    gsap.killTweensOf([el, ...Array.from(el.querySelectorAll('strong'))]);
  },
};

/** The name: letters drop in one by one, then heat keeps moving through "Broil". */
export function wordmarkIn(root: HTMLElement, big: boolean) {
  if (still.matches) return [];
  // The heat gradient repeats every 4.5em: moving by exactly that loops without a jump.
  const made: { kill(): void }[] = [
    gsap.fromTo(
      root,
      { '--heat': '0em' },
      { '--heat': '-4.5em', duration: 5, ease: 'none', repeat: -1 },
    ),
  ];
  if (big) {
    made.push(
      gsap.from(root.querySelectorAll('.wm-letter'), {
        yPercent: -60,
        autoAlpha: 0,
        rotation: () => gsap.utils.random(-12, 12),
        duration: 0.6,
        stagger: 0.04,
        ease: 'back.out(2.2)',
        clearProps: CLEAR,
      }),
    );
  }
  return made;
}

/** A little wave through the letters, when the pointer touches the name. */
export function wordmarkWave(root: HTMLElement) {
  if (still.matches) return;
  const letters = root.querySelectorAll('.wm-letter');
  if (gsap.isTweening(letters)) return;
  gsap.fromTo(
    letters,
    { y: 0 },
    { y: '-0.12em', duration: 0.18, yoyo: true, repeat: 1, stagger: 0.035, ease: 'power1.out' },
  );
}
