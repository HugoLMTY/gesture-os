import { computed, reactive, ref, shallowRef } from 'vue'
import { FONTS, THEMES, type Font, type ThemePreset } from './themes'
import { palette, type Mode, type Seed } from './palette'

/** Whether this browser draws continuous corners (Chrome, Edge today). */
export const squircleDrawn = typeof CSS !== 'undefined' && CSS.supports('corner-shape', 'squircle')

/** The CSS variables of a theme, to set on any element: what is inside takes it. */
export function themeStyle(seed: Seed, mode: Mode, radius: number, font: Font, squircle = false): Record<string, string> {
  const colors = palette(seed, mode)
  const dark = mode === 'dark'
  // As Anubis does: a continuous corner looks tighter, its radius grows by a third where it is drawn.
  if (squircle && squircleDrawn) radius = Math.round((radius * 4) / 3)
  return {
    ...Object.fromEntries(Object.entries(colors).map(([name, value]) => [`--${name}`, value])),
    '--k-radius': `${radius}px`,
    '--k-corner': squircle ? 'squircle' : 'round',
    '--s-line': 'var(--border)',
    '--s-frame': 'var(--muted)',
    '--s-dim': 'var(--muted-foreground)',
    '--glass-filter': `blur(18px) saturate(160%) brightness(${dark ? 0.72 : 1.08})`,
    '--glass-shadow': dark
      ? '0 12px 32px rgb(0 0 0 / 0.38), inset 0 1px 0 rgb(255 255 255 / 0.07)'
      : '0 12px 32px rgb(0 0 0 / 0.14), inset 0 1px 0 rgb(255 255 255 / 0.5)',
    colorScheme: mode,
    color: 'var(--foreground)',
    fontFamily: FONTS[font],
  }
}

export const preset = shallowRef<ThemePreset>(THEMES[0]!)
/** Set once someone chooses: the tour stops, and the whole page takes the theme. */
export const chosen = ref(false)
/** The six colours a theme is mixed from, and its shape. Each can be set by hand. */
export const custom = reactive({
  primary: '', second: '', third: '', paper: '', ink: '', night: '',
  mode: 'light' as Mode, radius: 0, font: 'plex' as Font, squircle: false,
})

/** Light or dark for every theme, once asked for. Until then, each one shows in the mode it was thought in. */
export const mode = ref<Mode>()
export const modeOf = (theme: ThemePreset) => mode.value ?? theme.mode

function load(theme: ThemePreset) {
  preset.value = theme
  Object.assign(custom, { ...theme.seed, mode: modeOf(theme), radius: theme.radius, font: theme.font })
}
load(THEMES[0]!)

export function choose(theme: ThemePreset) {
  chosen.value = true
  load(theme)
}
export function adjust(change: Partial<typeof custom>) {
  chosen.value = true
  Object.assign(custom, change)
}
/** The tour goes on, in this mode. */
export function setMode(value: Mode) {
  mode.value = value
  custom.mode = value
}
/** The next one of the tour. */
export const next = () => load(THEMES[(THEMES.indexOf(preset.value) + 1) % THEMES.length]!)

export const seed = computed<Seed>(() => {
  const { primary, second, third, paper, ink, night } = custom
  return { primary, second, third, paper, ink, night }
})
export const style = computed(() => themeStyle(seed.value, custom.mode, custom.radius, custom.font, custom.squircle))
/** What the page wears: nothing until someone chooses. */
export const liveStyle = computed(() => (chosen.value ? style.value : undefined))
/** Back to the page's own colours, corners and fonts. The tour goes on. */
export function reset() {
  chosen.value = false
  mode.value = undefined
  custom.squircle = false
  load(preset.value)
}
