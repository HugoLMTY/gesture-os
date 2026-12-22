/** The colours AnubisUI's `shadcn` preset names, worked out from a few chosen ones. mastok draws with them. */

export type Mode = 'light' | 'dark'

/** What makes a theme: everything else is mixed from these. */
export interface Seed {
  /** The background and the text in light. */
  paper: string
  ink: string
  /** The background in dark. */
  night: string
  primary: string
  second: string
  third: string
}

export type Palette = Record<string, string>

const WHITE = '#ffffff'
const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** `amount` of `b` in `a`, from 0 to 1. */
export function mix(a: string, b: string, amount: number): string {
  const [x, y] = [parts(a), parts(b)]
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * amount).toString(16).padStart(2, '0')).join('')}`
}

function luminance(hex: string): number {
  const [r, g, b] = parts(hex).map((v) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

/** WCAG contrast, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** `color`, pushed towards `to` until it reads on `on`. */
function readable(color: string, to: string, on: string, least: number): string {
  let result = color
  for (let i = 1; i <= 20 && contrast(result, on) < least; i++) result = mix(color, to, i / 20)
  return result
}

/** The text of a coloured button: white, or a dark tint of the theme's ink, or black when neither reads well enough. */
const over = (color: string, ink: string) => [WHITE, mix(ink, '#000000', 0.45)].find((text) => contrast(color, text) >= 4.5) ?? '#000000'

export function palette(seed: Seed, mode: Mode): Palette {
  const dark = mode === 'dark'
  const background = dark ? seed.night : seed.paper
  const foreground = dark ? mix(WHITE, seed.night, 0.07) : seed.ink
  const card = mix(background, WHITE, dark ? 0.055 : 0.6)
  const muted = mix(background, foreground, dark ? 0.12 : 0.06)
  // A dark colour chosen for a light page is lifted until it shows on a dark one.
  const lift = (color: string) => (dark ? readable(color, WHITE, background, 4.5) : color)
  const primary = lift(seed.primary)
  const second = lift(seed.second)
  const third = lift(seed.third)
  const accent = mix(background, primary, dark ? 0.24 : 0.14)
  const destructive = dark ? '#f1565c' : '#c62f2f'
  return {
    background,
    foreground,
    card,
    'card-foreground': foreground,
    popover: card,
    'popover-foreground': foreground,
    primary,
    'primary-foreground': over(primary, seed.ink),
    secondary: muted,
    'secondary-foreground': foreground,
    muted,
    'muted-foreground': readable(mix(foreground, background, 0.38), foreground, muted, 4.6),
    accent,
    'accent-foreground': foreground,
    destructive,
    'destructive-foreground': dark ? '#1a0506' : WHITE,
    border: mix(background, foreground, dark ? 0.2 : 0.14),
    input: mix(background, foreground, dark ? 0.24 : 0.18),
    ring: mix(background, foreground, 0.4),
    'chart-1': primary,
    'chart-2': second,
    'chart-3': third,
    'chart-4': mix(primary, second, 0.5),
    'chart-5': mix(second, third, 0.5),
    sidebar: mix(background, foreground, dark ? 0.05 : 0.03),
    'sidebar-foreground': foreground,
  }
}

/** The theme as an AnubisUI config file (`anubis.config.json`), light and dark. */
export function anubisConfig(seed: Seed): string {
  const [light, dark] = [palette(seed, 'light'), palette(seed, 'dark')]
  const colors = Object.fromEntries(Object.keys(light).map((name) => [name, { light: light[name], dark: dark[name] }]))
  return JSON.stringify({ extends: 'shadcn', packages: ['mastok'], colors }, null, 2)
}
