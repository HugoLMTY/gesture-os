/** A project card of the GestureOS Community page, format 1. See `SKILL.md` beside this file. */
export interface LocalizedText {
  en: string
  fr?: string
}

export type CardStatus = 'using' | 'planned'
export type CardCompanion = 'mastok' | 'anubis-ui'
export type CardInput = 'mouse' | 'touch' | 'pen' | 'keyboard' | 'hands' | 'phone' | 'gamepad'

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
  /** A bare file name in the gallery's `site/public/community/projects/`. */
  image?: string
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
}>

export function parseCard(value: unknown, options?: { id?: string }): CardResult
export function modulesIn(sourceText: string): string[]
export function usesFrom(specifiers: Iterable<string>, gestureOsExports?: Iterable<string>): { uses: string[]; with: CardCompanion[] }
export function scanProject(dir: string): ProjectScan
