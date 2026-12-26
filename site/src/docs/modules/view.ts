import type { ModuleDoc } from '../contract'

export default {
  id: 'view',
  path: 'gesture-os/view',
  title: { en: '3D view navigation', fr: 'Navigation dans une vue 3D' },
  summary: {
    en: 'Moves a 3D view, or a flat plan, with a mouse, a trackpad or fingers, with the same feel for every gesture. Your app keeps its renderer and camera.',
    fr: 'Déplace une vue 3D, ou un plan, à la souris, au pavé tactile ou aux doigts, avec la même sensation pour chaque geste. Votre application garde son moteur de rendu et sa caméra.',
  },
  guide: 'view.md',
  example: {
    code: `import { createPlaneNav } from 'gesture-os/view'

const svg = document.querySelector<SVGSVGElement>('#plan')!
const group = svg.querySelector('g')!
const view = { x: 0, y: 0, k: 1 }

createPlaneNav(svg as unknown as HTMLElement, {
  get: () => view,
  set: (v) => {
    Object.assign(view, v)
    group.setAttribute('transform', \`translate(\${v.x} \${v.y}) scale(\${v.k})\`)
  },
})`,
  },
  featured: ['createViewNav', 'createPlaneNav', 'resolveViewConfig', 'checkViewConfig'],
  groups: [
    { title: { en: '3D view', fr: 'Vue 3D' }, names: ['createViewNav'], types: ['ViewNav', 'ViewNavOptions', 'ViewCamera', 'NavKind', 'NavAction', 'NavStart'], guide: 'view.md#quick-start-threejs' },
    { title: { en: 'Flat plans', fr: 'Plans à deux dimensions' }, names: ['createPlaneNav'], types: ['PlaneNav', 'PlaneNavOptions', 'PlaneCamera', 'PlaneView', 'PlaneNavKind', 'PlaneStart'], guide: 'view.md#flat-plans-createplanenav' },
    { title: { en: 'Configuration', fr: 'Configuration' }, names: ['resolveViewConfig', 'checkViewConfig', 'DEFAULT_VIEW'], types: ['ViewConfig', 'DragAction', 'PadScroll', 'TwoFingers'], guide: 'view.md#config' },
    {
      title: { en: 'Camera geometry', fr: 'Géométrie de la caméra' },
      names: ['orbit', 'polarOf', 'zoomAbout', 'panToKeep', 'axisTarget', 'rayAtDepth', 'yawAbout', 'planeHit', 'pickPlane', 'facingPlane', 'twoFingerPose', 'similarity', 'bubbleOf', 'pivotInBubble', 'DEFAULT_PIN'],
      types: ['ViewPose', 'Plane', 'PlaneKind', 'Bubble', 'BoxLike', 'PinOptions', 'Similarity'],
      guide: 'view.md#geometry',
    },
    { title: { en: 'Vector helpers', fr: 'Calculs sur les vecteurs' }, names: ['add', 'sub', 'scale', 'dot', 'cross', 'length', 'normalize', 'rotateAbout'], types: ['V3'], guide: 'view.md#geometry' },
  ],
  notes: {
    createViewNav: {
      summary: {
        en: 'Turns drags, pinches and the wheel on an element into camera positions. You give it a small adapter to your camera and it moves it.',
        fr: 'Transforme glissements, pincements et molette sur un élément en positions de caméra. Vous lui donnez un petit adaptateur vers votre caméra et il la déplace.',
      },
      examples: [{
        code: `import { createViewNav } from 'gesture-os/view'

canvas.style.touchAction = 'none'
const nav = createViewNav(canvas, {
  pose: () => ({ pos: camera.position.toArray(), target: target.toArray() }),
  setPose: ({ pos, target: t }) => {
    camera.position.fromArray(pos)
    target.fromArray(t)
    camera.lookAt(target)
    camera.updateMatrixWorld()
  },
  ray: (x, y) => rayFromClient(x, y),    // { origin, dir }, from your raycaster
  anchor: (x, y) => pickUnder(x, y),     // the scene point under the pointer
}, { onChange: () => requestRender() })`,
      }],
      related: ['createPlaneNav', 'resolveViewConfig', 'ViewCamera'],
      guide: 'view.md#quick-start-threejs',
    },
    createPlaneNav: {
      summary: {
        en: 'The same navigation for a flat view such as a schematic, a map or a canvas: pan, pinch to zoom and wheel. You keep the position and zoom.',
        fr: 'La même navigation pour une vue à plat, comme un schéma, une carte ou un canevas : déplacement, zoom à deux doigts et molette. Vous gardez la position et le zoom.',
      },
      examples: [{
        code: `import { createPlaneNav } from 'gesture-os/view'

const view = { x: 0, y: 0, k: 1 }
const nav = createPlaneNav(element, {
  get: () => view,
  set: (v) => { Object.assign(view, v); draw() },
}, { minK: () => 0.1, maxK: () => 6 })

nav.zoomBy(1.25, element.clientWidth / 2, element.clientHeight / 2)`,
      }],
      related: ['createViewNav', 'resolveViewConfig', 'PlaneCamera'],
      guide: 'view.md#flat-plans-createplanenav',
    },
    resolveViewConfig: {
      summary: {
        en: 'Merges the view settings of your app file and of the user into one complete configuration: what a drag does, inertia, wheel and pinch.',
        fr: 'Fusionne les réglages de vue du fichier de l’application et de l’utilisateur en une configuration complète : effet d’un glissement, inertie, molette et pincement.',
      },
      examples: [{
        code: `import { createViewNav, resolveViewConfig } from 'gesture-os/view'

createViewNav(canvas, camera, {
  config: () => resolveViewConfig(appConfig, userSettings),   // both { view: { … } }
})`,
      }],
      related: ['checkViewConfig', 'DEFAULT_VIEW', 'createViewNav'],
      guide: 'view.md#config',
    },
    checkViewConfig: {
      summary: {
        en: 'Lists unknown keys and bad values in the view settings, as readable messages.',
        fr: 'Liste les clés inconnues et les valeurs invalides des réglages de vue, en messages lisibles.',
      },
      examples: [{
        code: `import { checkViewConfig } from 'gesture-os/view'

for (const warning of checkViewConfig({ view: { drag: 'spin' } })) console.warn(warning)`,
      }],
      related: ['resolveViewConfig', 'DEFAULT_VIEW'],
      guide: 'view.md#config',
    },
    ViewCamera: {
      summary: {
        en: 'The adapter you give createViewNav: read the camera, move it, and say what lies under the pointer.',
        fr: 'L’adaptateur à donner à createViewNav : lire la caméra, la déplacer et dire ce qui se trouve sous le pointeur.',
      },
    },
  },
} satisfies ModuleDoc
