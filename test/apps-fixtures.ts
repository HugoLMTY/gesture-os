import { createApps, type AppDefinition, type AppInstance, type Apps, type AppsOptions, type AppBox } from '../src/apps/index.ts'

export const el = (name = 'el'): HTMLElement => ({ name } as unknown as HTMLElement)
export const tick = () => new Promise<void>((r) => setImmediate(r))

export interface Probe { calls: string[]; instances: AppInstance[]; states: unknown[] }

/** A definition that logs what the core calls on it. */
export function probeApp(id: string, extra: Partial<AppDefinition> = {}, instanceExtra: Partial<AppInstance> = {}): { def: AppDefinition; probe: Probe } {
  const probe: Probe = { calls: [], instances: [], states: [] }
  const def: AppDefinition = {
    id,
    name: id,
    mount(_el, ctx) {
      probe.calls.push('mount')
      probe.states.push(ctx.state)
      const inst: AppInstance = {
        pause: () => void probe.calls.push('pause'),
        resume: () => void probe.calls.push('resume'),
        resize: (b: AppBox) => void probe.calls.push(`resize ${b.width}x${b.height}`),
        snapshot: () => { probe.calls.push('snapshot'); return { from: id, n: probe.calls.length } },
        unmount: () => void probe.calls.push('unmount'),
        ...instanceExtra,
      }
      probe.instances.push(inst)
      return inst
    },
    ...extra,
  }
  return { def, probe }
}

export function makeApps(o: AppsOptions = {}): { apps: Apps; events: string[]; clock: { t: number } } {
  const clock = { t: 1000 }
  const apps = createApps({ now: () => ++clock.t, ...o })
  const events: string[] = []
  apps.on('refused', (e) => events.push(`refused ${e.what} ${e.id} ${e.reason}`))
  apps.on('error', (e) => events.push(`error ${e.phase}`))
  return { apps, events, clock }
}

/** Opens an application and gives it an element at once. */
export async function openWith(apps: Apps, id: string, o?: { state?: unknown }): Promise<boolean> {
  const p = apps.open(id, o)
  apps.attach(id, el(id))
  return p
}
