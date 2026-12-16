// gesture-os/apps: the notion of an application on a screen. A contract (`mount(el, ctx)`), a registry, a lifecycle,
// embeds, claims and screen profiles. No DOM access, no framework: the element is given by the host (`attach`).
export * from './profile.ts'
export * from './core.ts'
