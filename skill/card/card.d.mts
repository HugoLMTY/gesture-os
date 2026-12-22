/** A project card of the GestureOS Community page, format 1. See `SKILL.md` beside this file. */
export interface LocalizedText {
  en: string
  fr?: string
}

export type CardStatus = 'using' | 'planned'
export type CardCompanion = 'mastok' | 'anubis-ui'
export type CardInput = 'mouse' | 'touch' | 'pen' | 'keyboard' | 'hands' | 'phone' | 'gamepad'

/** One screen of a card: `<id>-<n>.(jpg|png|webp)`, and what is on it. */
export interface CardImage {
  file: string
  alt: LocalizedText
}

export interface ImageInfo {
  type: 'jpg' | 'png' | 'webp'
  width: number
  height: number
}

/** How a screen is taken, beyond `SHOT`. */
export interface ShotSettings {
  dark?: boolean
  /** A BCP 47 tag such as `fr-FR`; the browser's own when absent. */
  locale?: string
  /** Keep motion: it is reduced by default. */
  motion?: boolean
}

export interface ShotContext {
  viewport: { width: number; height: number }
  deviceScaleFactor: number
  colorScheme: 'light' | 'dark'
  reducedMotion: 'reduce' | 'no-preference'
  locale?: string
}

export interface ShotOptions {
  urls: string[]
  dark: boolean
  motion: boolean
  /** Empty: the browser's own. */
  locale: string
  wait: number
  selector: string
  dir: string
}

export interface ProjectCard {
  card: 1
  id: string
  name: string
  group?: string
  by?: string
  status: CardStatus
  tagline: LocalizedText
  description: LocalizedText
  /** Module names: the sub-path of the import, `gestures` for the main entry. */
  uses: string[]
  with?: CardCompanion[]
  inputs?: CardInput[]
  url?: string
  repository?: string
  /** 1 to 4, the first is the cover. In a project they sit in `gesture-os.card/`. */
  images?: CardImage[]
  /** `#rrggbb`, decoration only. */
  accent?: string
}

export type CardResult = { ok: true; card: ProjectCard; warnings: string[] } | { ok: false; errors: string[] }

export interface ProjectScan {
  name: string
  version: string
  uses: string[]
  with: CardCompanion[]
  /** How many files import gesture-os. */
  files: number
}

export const CARD_VERSION: 1
export const CARD_FILE: string
export const IMAGES_DIR: string
export const SHOT: Readonly<{ width: number; height: number; scale: number; type: 'jpeg'; quality: number }>
export function shotContext(options?: ShotSettings): ShotContext
export function shotFile(options?: ShotSettings): { type: 'jpeg'; quality: number }
export const STATUSES: readonly CardStatus[]
export const WITH: readonly CardCompanion[]
export const INPUTS: readonly CardInput[]
export const REPOSITORY_HOSTS: readonly string[]
export const LIMITS: Readonly<{
  idMin: number
  id: number
  name: number
  group: number
  by: number
  tagline: number
  description: number
  uses: number
  module: number
  url: number
  files: number
  images: number
  alt: number
  imageNumber: number
  imageWidth: number
  imageBytes: number
}>

export function parseCard(value: unknown, options?: { id?: string }): CardResult
export function modulesIn(sourceText: string): string[]
export function usesFrom(specifiers: Iterable<string>, gestureOsExports?: Iterable<string>): { uses: string[]; with: CardCompanion[] }
export function scanProject(dir: string): ProjectScan
export function imageInfo(bytes: Uint8Array): ImageInfo | null
export function imageProblems(info: ImageInfo | null, byteLength: number, file: string): string[]
export function parseShotArgs(args: string[]): { ok: true; options: ShotOptions } | { ok: false; error: string }
export function playwrightFolders(dir: string, cwd: string): string[]
export function nextShotNumbers(names: string[], id: string, count: number): { ok: true; numbers: number[] } | { ok: false; error: string }
