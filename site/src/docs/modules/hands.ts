import type { ModuleDoc } from '../contract'

export default {
  id: 'hands',
  path: 'gesture-os/hands',
  title: { en: 'Hand tracking', fr: 'Suivi des mains' },
  summary: {
    en: 'A webcam, a video stream or an iPhone sees the hands, and your app receives named gestures such as a pinch, a held fist or two hands spreading. They take the same priorities and bindings as mouse and touch gestures.',
    fr: 'Une webcam, un flux vidéo ou un iPhone voit les mains, et votre application reçoit des gestes nommés : un pincement, un poing maintenu, deux mains qui s’écartent. Ils suivent les mêmes priorités et les mêmes liaisons que les gestes à la souris et au doigt.',
  },
  needs: {
    en: '@mediapipe/tasks-vision ^1.4 (optional, loaded at first use)',
    fr: '@mediapipe/tasks-vision ^1.4 (facultatif, chargé à la première utilisation)',
  },
  guide: 'hands.md',
  example: {
    code: `import { createHands, createCameraSource, createMediaPipeDetector } from 'gesture-os/hands'

const hands = createHands()
hands.use('wall')

hands.on('hand:flick', (e) => { nextPage(e.detail.page === 'next' ? 1 : -1); return true })
hands.on('hand:pinch', (e) => { tapAt(e.x!, e.y!); return true })

const camera = createCameraSource({ detector: createMediaPipeDetector() })
hands.attach(camera)

// The model loads and the browser asks for the camera here.
button.onclick = () => camera.start()`,
  },
  featured: ['createHands', 'createCameraSource', 'createMediaPipeDetector', 'bindHands', 'createMjpegSource', 'createNetworkSource', 'resolveHandsConfig'],
  groups: [
    {
      title: { en: 'Tracker', fr: 'Le suivi' },
      names: ['createHands'],
      types: ['Hands', 'HandsOptions', 'RecognizerName', 'ViewUse', 'WallUse', 'FinderUse', 'RolePose', 'FinderState', 'ViewState'],
      guide: 'hands.md#quick-start',
    },
    {
      title: { en: 'Sources and detectors', fr: 'Sources et détecteurs' },
      names: ['createCameraSource', 'createMjpegSource', 'createNetworkSource', 'createMediaPipeDetector', 'frameOf', 'createSourceBase', 'swapSide'],
      types: ['HandSource', 'SourceStatus', 'SourceErrorCode', 'NetworkSource', 'NetworkSourceOptions', 'CameraSourceOptions', 'CameraEnv', 'VideoLike', 'StreamLike', 'MjpegSourceOptions', 'MjpegEnv', 'ImageLike', 'Detector', 'DetectedHand', 'MediaPipeDetector', 'MediaPipeDetectorOptions', 'TasksVision'],
      guide: 'hands.md#sources',
    },
    {
      title: { en: 'Events and bindings', fr: 'Événements et liaisons' },
      names: ['bindHands', 'handMeasures', 'createHandBus', 'ANY'],
      types: ['HandEvent', 'HandHandler', 'HandHandlerOptions', 'HandBus', 'BindHandsOptions'],
      guide: 'hands.md#bindings-hands-as-triggers',
    },
    {
      title: { en: 'Poses, frames and roles', fr: 'Poses, images et rôles' },
      names: ['classifyPose', 'fingerRatios', 'indexOut', 'poseOfCategory', 'summarizeHand', 'summarizeFrame', 'sampleOf', 'noHand', 'mainHand', 'parseHandSample', 'normalizeFrame', 'MAX_HANDS', 'createRoles'],
      types: ['HandFrame', 'Hand', 'Landmark', 'Handedness', 'Role', 'HandRole', 'Dominant', 'HandPose', 'PoseRead', 'HandSummary', 'HandPoint', 'HandSample', 'Roles', 'RolesOptions'],
      guide: 'hands.md#the-common-format-handframe',
    },
    {
      title: { en: 'Recognizers', fr: 'Reconnaisseurs' },
      names: ['createWallReader', 'createViewReader', 'readHand', 'pinches', 'boost', 'oneEuro'],
      types: ['HoldKind', 'WallGesture', 'HandDrag', 'GestureState', 'GestureContext', 'ViewReaderOptions', 'ViewHandMeta', 'ViewActor', 'Pt', 'GestureMode', 'GestureCmd', 'HandView', 'GestureStatus', 'AimPose'],
      guide: 'hands.md#recognizers-and-events',
    },
    {
      title: { en: 'iPhone and MJPEG', fr: 'iPhone et MJPEG' },
      names: ['parsePhoneHands', 'frameFromPhone', 'createPhoneHandReader', 'keepsHand', 'parseHandRange', 'DEFAULT_HAND_RANGE', 'PHONE_ASPECT', 'MIN_POINT_CONFIDENCE', 'createMjpegParser', 'partHead', 'MJPEG_TYPE', 'BOUNDARY', 'MAX_FRAME'],
      types: ['HandRange', 'PhoneHand', 'PhoneHands'],
      guide: 'hands.md#sources',
    },
    {
      title: { en: 'Configuration', fr: 'Configuration' },
      names: ['resolveHandsConfig', 'checkHandsConfig', 'defaultHandsConfig', 'DEFAULT_HANDS', 'DEFAULT_POSES', 'DEFAULT_HOLDS', 'DEFAULT_VIEW', 'DEFAULT_WALL', 'DEFAULT_MEDIAPIPE', 'GOOGLE_MODELS'],
      types: ['HandsConfig', 'PoseConfig', 'HoldConfig', 'ViewConfig', 'WallConfig', 'MediaPipeConfig'],
      guide: 'hands.md#config',
    },
  ],
  notes: {
    createHands: {
      summary: {
        en: 'Turns hand frames into events such as hand:pinch or hands:spread, offered to your handlers in priority order. Start here: enable the recognizers you need, then listen.',
        fr: 'Transforme les images de mains en événements comme hand:pinch ou hands:spread, proposés à vos fonctions par ordre de priorité. Commencez ici : activez les reconnaisseurs voulus, puis écoutez.',
      },
      examples: [{
        code: `import { createHands } from 'gesture-os/hands'

const hands = createHands()
hands.use('wall')

hands.on('hand:fistDrag', (e) => {
  if (e.phase === 'start') return true
  if (e.phase === 'move') track.offset = e.detail.offset as number
  if (e.phase === 'end') e.cancelled ? track.reset() : track.settle()
})
hands.on('hand:thumbupHold', () => { toggleLights(); return true })`,
      }],
      related: ['createCameraSource', 'bindHands', 'resolveHandsConfig', 'createNetworkSource'],
      guide: 'hands.md#recognizers-and-events',
    },
    createCameraSource: {
      summary: {
        en: 'Reads a webcam and sends the hands it sees to createHands. Use it when the camera is plugged into the device that runs the page, which must be served over https or from localhost.',
        fr: 'Lit une webcam et envoie les mains vues à createHands. Utilisez-la quand la caméra est branchée sur l’appareil qui affiche la page, servie en https ou depuis localhost.',
      },
      examples: [{
        code: `import { createCameraSource, createMediaPipeDetector } from 'gesture-os/hands'

const camera = createCameraSource({ detector: createMediaPipeDetector(), maxFps: 15 })
hands.attach(camera)

camera.onStatus((status, error, code) => showStatus(status, code))
button.onclick = () => camera.start()`,
      }],
      related: ['createMediaPipeDetector', 'createMjpegSource', 'createNetworkSource', 'createHands'],
      guide: 'hands.md#sources',
    },
    createMediaPipeDetector: {
      summary: {
        en: 'Finds the 21 points of each hand in a picture with MediaPipe. Nothing is downloaded before the first use, and by default the model and the WASM files are read next to your page.',
        fr: 'Trouve les 21 points de chaque main dans une image avec MediaPipe. Rien n’est téléchargé avant la première utilisation, et par défaut le modèle et les fichiers WASM sont lus à côté de votre page.',
      },
      examples: [{
        code: `import { createMediaPipeDetector, resolveHandsConfig } from 'gesture-os/hands'

const config = resolveHandsConfig({ hands: { mediapipe: { modelUrl: 'models/hand_landmarker.task' } } })
const detector = createMediaPipeDetector({ settings: config.mediapipe })

await detector.ready() // optional: load before the camera starts`,
      }],
      related: ['createCameraSource', 'createMjpegSource', 'resolveHandsConfig', 'frameOf'],
      guide: 'hands.md#serving-the-model-yourself',
    },
    bindHands: {
      summary: {
        en: 'Sends hand events to your commands, so that a binding can name a hand gesture next to a key or a click. Use it when a person should be able to choose what each gesture does.',
        fr: 'Envoie les événements des mains à vos commandes : une liaison peut alors citer un geste de la main à côté d’une touche ou d’un clic. Utile quand la personne doit pouvoir choisir ce que fait chaque geste.',
      },
      examples: [{
        code: `import { createCommands } from 'gesture-os'
import { createHands, bindHands } from 'gesture-os/hands'

const commands = createCommands({
  bindings: { menu: ['mouse:rightClick', 'hand:fist'] },
})
commands.command('menu', () => { openMenu(); return true })

const hands = createHands()
bindHands(hands, commands)`,
      }],
      related: ['createHands', 'handMeasures', 'createCommands'],
      guide: 'hands.md#bindings-hands-as-triggers',
    },
    createMjpegSource: {
      summary: {
        en: 'Reads an MJPEG stream, from a Raspberry Pi or an ESP32 camera for instance, and sends the hands it sees to createHands. It retries by itself when the stream stops.',
        fr: 'Lit un flux MJPEG, d’un Raspberry Pi ou d’une caméra ESP32 par exemple, et envoie les mains vues à createHands. Elle réessaie seule quand le flux s’arrête.',
      },
      examples: [{
        code: `import { createMjpegSource, createMediaPipeDetector } from 'gesture-os/hands'

const source = createMjpegSource({ url: '/camera/stream', detector: createMediaPipeDetector(), maxFps: 15 })
hands.attach(source)

source.onStatus((status, error, code) => showStatus(status, code))
await source.start()`,
      }],
      related: ['createCameraSource', 'createNetworkSource', 'createMediaPipeDetector', 'createMjpegParser'],
      guide: 'hands.md#sources',
    },
    createNetworkSource: {
      summary: {
        en: 'Takes hand points computed elsewhere (a WebSocket, another screen, an iPhone) and sends them to createHands. No picture travels, and malformed frames are dropped.',
        fr: 'Prend des points de mains calculés ailleurs (un WebSocket, un autre écran, un iPhone) et les envoie à createHands. Aucune image ne circule, et les messages mal formés sont écartés.',
      },
      examples: [{
        code: `import { createNetworkSource } from 'gesture-os/hands'

const net = createNetworkSource()
hands.attach(net)
await net.start()

socket.onmessage = (m) => net.push(JSON.parse(m.data))`,
      }],
      related: ['createCameraSource', 'normalizeFrame', 'frameFromPhone', 'createHands'],
      guide: 'hands.md#sources',
    },
    resolveHandsConfig: {
      summary: {
        en: 'Builds the settings of hand tracking from the defaults and your layers, read under the hands key. Use it to let your app or a person adjust thresholds, delays and which hand leads.',
        fr: 'Construit les réglages du suivi des mains à partir des valeurs par défaut et de vos couches, lues sous la clé hands. Sert à ajuster les seuils, les délais et la main principale, dans l’application ou par la personne.',
      },
      examples: [{
        code: `import { createHands, resolveHandsConfig, checkHandsConfig } from 'gesture-os/hands'

const prefs = { hands: { dominant: 'left', holds: { holdMs: 800 } } }
console.log(checkHandsConfig(prefs)) // warnings for wrong values

const hands = createHands({ config: resolveHandsConfig(prefs) })`,
      }],
      related: ['checkHandsConfig', 'defaultHandsConfig', 'createHands'],
      guide: 'hands.md#config',
    },
    Hands: { summary: { en: 'What createHands returns: feed it frames, enable recognizers, listen to events and read the current poses.', fr: 'Ce que rend createHands : on lui donne des images, on active des reconnaisseurs, on écoute les événements et on lit les poses en cours.' } },
    HandFrame: { summary: { en: 'One picture seen as points: its time, its shape and at most two hands of 21 points each. Every source produces this format.', fr: 'Une image vue sous forme de points : son instant, ses proportions et au plus deux mains de 21 points chacune. Toutes les sources produisent ce format.' } },
    HandSource: { summary: { en: 'Where frames come from. It can be started and stopped, and reports its status and why it failed.', fr: 'D’où viennent les images. On la démarre, on l’arrête, et elle indique son état et la raison d’un échec.' } },
    HandEvent: { summary: { en: 'What a handler receives: the trigger name, which hand acted, where, the phase of a continuous gesture and its details.', fr: 'Ce que reçoit une fonction : le nom du déclencheur, la main qui a agi, l’endroit, la phase d’un geste continu et ses détails.' } },
    classifyPose: { summary: { en: 'Reads the pose of one hand (open, fist, pinch, point and so on) from its 21 points.', fr: 'Lit la pose d’une main (ouverte, poing, pincement, index pointé, etc.) à partir de ses 21 points.' } },
    normalizeFrame: { summary: { en: 'Checks a frame received from outside and returns a clean copy, or null.', fr: 'Vérifie une image reçue de l’extérieur et en rend une copie propre, ou null.' } },
    handMeasures: { summary: { en: 'The numbers of a hand event that a binding can attach to a value, such as travel, zoom ratio or page offset.', fr: 'Les nombres d’un événement de main qu’une liaison peut rattacher à une valeur : déplacement, rapport de zoom, décalage de page.' } },
    checkHandsConfig: { summary: { en: 'Lists what is wrong in a layer of hand settings.', fr: 'Liste ce qui ne va pas dans une couche de réglages des mains.' } },
  },
} satisfies ModuleDoc
