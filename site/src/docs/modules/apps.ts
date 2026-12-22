import type { ModuleDoc } from '../contract'

export default {
  id: 'apps',
  path: 'gesture-os/apps',
  title: { en: 'Applications', fr: 'Applications' },
  summary: {
    en: 'Applications on one screen: you register each one once, then open, pause, suspend and close it, with embeds, screen profiles and system commands.',
    fr: 'Des applications sur un écran : chacune s’enregistre une fois, puis s’ouvre, se met en pause, se suspend et se ferme, avec des incrustations, des profils d’écran et des commandes système.',
  },
  guide: 'apps.md',
  example: {
    code: `import { createApps, createAppStage, elementBox } from 'gesture-os/apps'

const apps = createApps({ box: elementBox })
createAppStage(document.querySelector<HTMLElement>('#stage')!, apps)

apps.register({
  id: 'clock',
  name: 'Clock',
  mount(el) {
    const timer = setInterval(() => (el.textContent = new Date().toLocaleTimeString()), 1000)
    return { unmount: () => clearInterval(timer) }
  },
})
await apps.open('clock')`,
  },
  featured: ['createApps', 'createAppStage', 'appCommands', 'resolveProfile', 'PROFILES', 'elementBox', 'appView'],
  groups: [
    {
      title: { en: 'Applications and lifecycle', fr: 'Applications et cycle de vie' },
      names: ['createApps', 'isAppId', 'APP_ID', 'MAX_THUMBNAIL'],
      types: ['Apps', 'AppsOptions', 'AppDefinition', 'AppInstance', 'AppContext', 'AppRun', 'AppEmbed', 'AppState', 'AppRole', 'AppBox', 'AppPatch', 'AppRefusal', 'AppsSnapshot', 'AppsEvents', 'AppsEventType', 'AppLive', 'PlaceCanvasLike', 'PlaceChannelLike'],
      guide: 'apps.md#the-contract',
    },
    { title: { en: 'Screen profiles', fr: 'Profils d’écran' }, names: ['PROFILES', 'resolveProfile', 'checkProfile'], types: ['ScreenProfile', 'ProfileName'], guide: 'apps.md#screen-profiles' },
    { title: { en: 'The stage', fr: 'La scène' }, names: ['createAppStage', 'elementBox'], types: ['AppStageOptions'], guide: 'apps.md#the-stage' },
    { title: { en: 'System commands', fr: 'Commandes système' }, names: ['appCommands'], types: ['AppCommandsHost', 'AppCommandsOptions'], guide: 'apps.md#system-commands-and-claims' },
    { title: { en: 'Another screen', fr: 'Un autre écran' }, names: ['appView'], types: ['AppViewLike'], guide: 'apps.md#sending-an-app-to-another-screen' },
  ],
  notes: {
    createApps: {
      summary: {
        en: 'Creates the registry that runs your applications: which one is in front, which are paused or suspended, and what each one is drawn into.',
        fr: 'Crée le registre qui fait tourner vos applications : laquelle est au premier plan, lesquelles sont en pause ou suspendues, et dans quoi chacune est dessinée.',
      },
      examples: [{
        code: `import { createApps, PROFILES } from 'gesture-os/apps'

const apps = createApps({ profile: PROFILES.tablet })
apps.register({
  id: 'counter',
  name: 'Counter',
  mount(el, ctx) {
    let n = (ctx.state as number | undefined) ?? 0
    el.textContent = String(n)
    el.onclick = () => (el.textContent = String(++n))
    return { snapshot: () => n, unmount: () => (el.onclick = null) }
  },
})
const opened = apps.open('counter')
apps.attach('counter', document.querySelector<HTMLElement>('#stage'))
await opened   // true`,
      }],
      related: ['createAppStage', 'appCommands', 'resolveProfile', 'createHome'],
      guide: 'apps.md#quick-start',
    },
    createAppStage: {
      summary: {
        en: 'Creates one element per running application inside a host element and tells the registry about it, so that you do not call attach yourself. Page styles decide how the elements look.',
        fr: 'Crée un élément par application en cours dans un élément hôte et l’annonce au registre, pour ne pas appeler attach vous-même. Les styles de la page décident de leur apparence.',
      },
      examples: [{
        code: `import { createApps, createAppStage, elementBox } from 'gesture-os/apps'

const apps = createApps({ box: elementBox })
const off = createAppStage(document.querySelector<HTMLElement>('#stage')!, apps)
// CSS: [data-gos-app] { position: absolute; inset: 0 }
//      [data-gos-state='paused'] { display: none }`,
      }],
      related: ['createApps', 'elementBox'],
      guide: 'apps.md#the-stage',
    },
    elementBox: {
      summary: {
        en: 'Measures the element of an application. Give it to createApps as the box function, so each application knows its own size rather than the window’s.',
        fr: 'Mesure l’élément d’une application. À donner à createApps comme fonction de boîte, pour que chaque application connaisse sa taille et non celle de la fenêtre.',
      },
      examples: [{
        code: `import { createApps, elementBox } from 'gesture-os/apps'

const apps = createApps({ box: elementBox })
apps.register({
  id: 'map',
  name: 'Map',
  mount(el, ctx) {
    const draw = () => (el.textContent = ctx.box().landscape ? 'wide' : 'tall')
    draw()
    return { resize: draw, unmount() {} }
  },
})`,
      }],
      related: ['createApps', 'createAppStage'],
      guide: 'apps.md#the-stage',
    },
    appCommands: {
      summary: {
        en: 'Registers open, close, home, next, previous and switcher as commands. An application that claims a trigger keeps it while it is in front.',
        fr: 'Enregistre ouvrir, fermer, accueil, suivante, précédente et sélecteur comme commandes. Une application qui réserve un déclencheur le garde tant qu’elle est au premier plan.',
      },
      examples: [{
        code: `import { createCommands, resolveBindings } from 'gesture-os'
import { appCommands } from 'gesture-os/apps'

const os = createCommands({
  bindings: resolveBindings({ 'app.home': ['key:Escape'], 'app.next': ['key:Alt+Tab'] }),
})
const off = appCommands(apps, os, { always: ['key:Alt+F4'] })
os.run('app.open', { id: 'clock' })`,
      }],
      related: ['createApps', 'createCommands', 'homeCommands'],
      guide: 'apps.md#system-commands-and-claims',
    },
    PROFILES: {
      summary: {
        en: 'Four ready screen profiles (wall, tablet, phone, kiosk): grid size, how many applications stay mounted, whether there is a switcher.',
        fr: 'Quatre profils d’écran prêts (mural, tablette, téléphone, kiosque) : taille de la grille, nombre d’applications gardées montées, présence d’un sélecteur.',
      },
      examples: [{
        code: `import { createApps, PROFILES } from 'gesture-os/apps'

const apps = createApps({ profile: PROFILES.wall })
apps.setProfile(PROFILES.tablet)   // live`,
      }],
      related: ['resolveProfile', 'createApps'],
      guide: 'apps.md#screen-profiles',
    },
    resolveProfile: {
      summary: {
        en: 'Builds a complete profile from one of the four and your own partial changes. A kiosk profile names the application that can never be closed.',
        fr: 'Construit un profil complet à partir de l’un des quatre et de vos changements partiels. Un profil kiosque nomme l’application que l’on ne peut jamais fermer.',
      },
      examples: [{
        code: `import { createApps, resolveProfile } from 'gesture-os/apps'

const apps = createApps({
  profile: resolveProfile('kiosk', { kiosk: 'game' }),
})`,
      }],
      related: ['PROFILES', 'checkProfile', 'createApps'],
      guide: 'apps.md#kiosk-a-base-application',
    },
    appView: {
      summary: {
        en: 'Wraps an application so that it can be sent or copied to another screen with its state. Both screens register the view.',
        fr: 'Présente une application de façon à pouvoir l’envoyer ou la copier sur un autre écran avec son état. Les deux écrans enregistrent la vue.',
      },
      examples: [{
        code: `import { appView } from 'gesture-os/apps'

// handoff: your createHandoff() controller; the first argument is any object that identifies the view
const off = handoff.register(stageElement, appView(apps, 'counter')!)`,
      }],
      related: ['createApps', 'createHandoff'],
      guide: 'apps.md#sending-an-app-to-another-screen',
    },
    Apps: {
      summary: {
        en: 'The controller returned by createApps: register, open, close, embed, snapshot and events.',
        fr: 'Le contrôleur rendu par createApps : enregistrer, ouvrir, fermer, incruster, sauvegarder et événements.',
      },
    },
    AppDefinition: {
      summary: {
        en: 'What you register for an application: its id and name, how it draws itself, and the triggers it keeps for itself.',
        fr: 'Ce que l’on enregistre pour une application : son identifiant et son nom, comment elle se dessine et les déclencheurs qu’elle garde pour elle.',
      },
    },
  },
} satisfies ModuleDoc
