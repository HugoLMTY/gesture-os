// The Teardown view recognizer (src/hands/view.ts) on hands drawn by hand: 21 points like MediaPipe's. Ported from Teardown's
// hands-gestures.test.ts: every scenario kept; `GESTURE` (the old module constant) is now a mutable copy of `DEFAULT_VIEW`
// that the reader reads live, and the helper names are English.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_VIEW } from '../src/hands/config.ts'
import type { ViewConfig } from '../src/hands/config.ts'
import { createViewReader, readHand } from '../src/hands/view.ts'
import type { GestureCmd, Pt } from '../src/hands/view.ts'

const GESTURE: ViewConfig = { ...DEFAULT_VIEW }
const createGestures = (o: { aspect?: number; mirror?: boolean } = {}) => createViewReader({ ...o, config: () => GESTURE })

// La plupart des tests regardent la forme des gestes : ils commencent sans la tenue d'avant (`settling` la remet).
const SETTLE = GESTURE.settle
GESTURE.settle = 0
function settling<T>(f: () => T): T {
  GESTURE.settle = SETTLE
  try {
    return f()
  } finally {
    GESTURE.settle = 0
  }
}

/** `L` : pouce et index tendus, les autres repliés ; `L2` : avec le majeur ; `Ldown` : l'index baissé (le clic) ;
 *  `Lhalf` : l'index à mi-course (ni levé ni baissé). `n1`, `n2`, `n4` : compter (l'index d'abord), le pouce rentré ;
 *  pour 4, replié dans la paume. */
type Pose = 'open' | 'pinch' | 'fist' | 'relaxed' | 'half' | 'L' | 'L2' | 'Ldown' | 'Lhalf' | 'three' | 'n1' | 'n2' | 'n4'
/** Une main droite, paume face à la caméra : le poignet en bas, la paume de 0,1 de haut, centrée sur (cx, cy).
 *  `gap` : l'écart pouce-index d'une pince (0,01 serrée ; 0,038 à mi-chemin des seuils), en hauteurs d'image. */
function hand(cx: number, cy: number, pose: Pose, gap = pose === 'half' ? 0.038 : 0.01): Pt[] {
  const P: Pt[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy }))
  P[0] = { x: cx, y: cy + 0.1 }
  const cols = [cx - 0.03, cx, cx + 0.03, cx + 0.06]
  cols.forEach((x, f) => {
    const base = 5 + f * 4
    P[base] = { x, y: cy }
    const ext = pose === 'open' || (pose === 'pinch' && f > 0) || (pose === 'half' && f > 0) || (pose === 'L' && f === 0) || (pose === 'L2' && f < 2) || (pose === 'three' && f < 3) || (pose === 'n1' && f < 1) || (pose === 'n2' && f < 2) || pose === 'n4'
    P[base + 1] = { x, y: ext ? cy - 0.04 : cy - 0.03 }
    P[base + 2] = { x, y: ext ? cy - 0.07 : cy - 0.01 }
    P[base + 3] = { x, y: ext ? cy - 0.09 : pose === 'relaxed' ? cy - 0.02 : cy + 0.02 }
  })
  for (const i of [1, 2, 3]) P[i] = { x: cx - 0.05, y: cy + 0.05 }
  if (pose === 'pinch' || pose === 'half') {
    // L'index vient au pouce (la pince) ; « half » : à mi-chemin (entre les deux seuils).
    P[8] = { x: cx - 0.04, y: cy - 0.06 }
    P[4] = { x: cx - 0.04 + gap, y: cy - 0.06 }
  } else if (pose === 'fist') P[4] = { x: cx - 0.02, y: cy + 0.03 }
  else if (pose === 'three' || pose === 'n4') P[4] = { x: cx + 0.04, y: cy + 0.03 } // le pouce replié vers l'auriculaire
  else if (pose === 'n1' || pose === 'n2') P[4] = { x: cx, y: cy + 0.03 } // le pouce sur les doigts repliés
  else if (pose.startsWith('L')) {
    // Le pouce écarté sur le côté ; à mi-course, l'index pointe de biais.
    P[4] = { x: cx - 0.12, y: cy + 0.02 }
    if (pose === 'Lhalf') {
      P[6] = { x: cx - 0.05, y: cy - 0.02 }
      P[7] = { x: cx - 0.07, y: cy - 0.025 }
      P[8] = { x: cx - 0.09, y: cy - 0.03 }
    }
  }
  else P[4] = { x: cx - 0.09, y: cy + 0.01 }
  return P
}

/** La main tournée autour du poignet pour pointer la caméra (l'écran), puis de `yaw` degrés vers la droite de l'image et
 *  `pitch` vers le bas. */
function aiming(P: Pt[], yaw = 0, pitch = 0): Pt[] {
  const w = P[0]
  const a = ((90 + pitch) * Math.PI) / 180
  const b = (yaw * Math.PI) / 180
  return P.map((q) => {
    const x = q.x - w.x
    const y = q.y - w.y
    const z = q.z ?? 0
    // Basculée vers la caméra (autour de x), puis tournée (autour de y).
    const y1 = y * Math.cos(a) - z * Math.sin(a)
    const z1 = y * Math.sin(a) + z * Math.cos(a)
    return { x: w.x + x * Math.cos(b) - z1 * Math.sin(b), y: w.y + y1, z: x * Math.sin(b) + z1 * Math.cos(b) }
  })
}
/** Sans le déplacement de la main (seul compte l'angle dont elle tourne). */
function still<T>(f: () => T): T {
  const was = GESTURE.aimMove
  GESTURE.aimMove = 0
  try {
    return f()
  } finally {
    GESTURE.aimMove = was
  }
}
const rad = (deg: number) => (deg * Math.PI) / 180

/** Joue des images (50 ms d'écart) ; rend toutes les commandes et le dernier état. */
function play(g: ReturnType<typeof createViewReader>, frames: Pt[][][], t0 = 0) {
  const cmds: GestureCmd[] = []
  let status = g.step([], t0).status
  frames.forEach((hands, i) => {
    const r = g.step(hands, t0 + 50 * (i + 1))
    cmds.push(...r.cmds)
    status = r.status
  })
  return { cmds, status, t: t0 + 50 * frames.length }
}
const repeat = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i))
const last = <K extends GestureCmd['kind']>(cmds: GestureCmd[], kind: K) => cmds.filter((c) => c.kind === kind).at(-1) as Extract<GestureCmd, { kind: K }> | undefined
const starts = (cmds: GestureCmd[]) => cmds.filter((c) => c.kind === 'start').map((c) => (c as { mode: string }).mode)
const ends = (cmds: GestureCmd[]) => cmds.filter((c) => c.kind === 'end').map((c) => (c as { mode: string }).mode)
/** Sans l'accélération (chaque pas compte une fois) : le chemin fait est le décalage, on vérifie la géométrie. */
function flat<T>(f: () => T): T {
  const was = { lo: GESTURE.accelLo, hi: GESTURE.accelHi }
  GESTURE.accelLo = 1
  GESTURE.accelHi = 1
  try {
    return f()
  } finally {
    GESTURE.accelLo = was.lo
    GESTURE.accelHi = was.hi
  }
}
/** Un décalage tel que le geste le donne : passé par la zone morte. */
const dead = (dx: number, dy = 0) => {
  const d = Math.hypot(dx, dy)
  const k = Math.max(0, d - GESTURE.dead) / d
  return { dx: dx * k, dy: dy * k }
}

test('gestes : une main pince et bouge, la vue tourne de son décalage', () => flat(() => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(4, () => [hand(0.4, 0.5, 'pinch')]),
    ...repeat(10, (i) => [hand(0.4 + 0.02 * (i + 1), 0.5 - 0.01 * (i + 1), 'pinch')]),
    ...repeat(20, () => [hand(0.6, 0.4, 'pinch')]),
  ])
  assert.deepEqual(starts(cmds), ['rotate'])
  const r = last(cmds, 'rotate')!
  const want = dead(0.2, -0.1)
  assert.ok(Math.abs(r.dx - want.dx) < 0.01, `dx ${r.dx}`)
  assert.ok(Math.abs(r.dy - want.dy) < 0.01, `dy ${r.dy}`)
}))

test('gestes : pincer sans bouger (la main qui tremble un peu) ne tourne pas', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [...repeat(4, () => [hand(0.5, 0.5, 'pinch')]), ...repeat(20, (i) => [hand(0.5 + (i % 2 ? 0.006 : -0.006), 0.5, 'pinch')])])
  assert.deepEqual(starts(cmds), ['rotate'])
  assert.ok(cmds.every((c) => c.kind !== 'rotate' || (c.dx === 0 && c.dy === 0)))
})

test('gestes : lâcher en ramenant la main, la vue ne repart pas en arrière', () => flat(() => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(4, () => [hand(0.4, 0.5, 'pinch')]),
    ...repeat(10, (i) => [hand(0.4 + 0.02 * (i + 1), 0.5, 'pinch')]),
    ...repeat(10, () => [hand(0.6, 0.5, 'pinch')]),
    // Les doigts s'ouvrent pendant que la main revient déjà : desserrée, puis lâchée, puis ouverte.
    [hand(0.58, 0.5, 'pinch', 0.04)],
    [hand(0.55, 0.5, 'pinch', 0.05)],
    [hand(0.52, 0.5, 'pinch', 0.06)],
    ...repeat(6, (i) => [hand(0.5 - 0.02 * i, 0.5, 'open')]),
  ])
  // (La main ouverte qui suit commence « recentrer », puis l'annule en bougeant : ce n'est pas la question ici.)
  assert.deepEqual([starts(cmds)[0], ends(cmds)[0]], ['rotate', 'rotate'])
  const r = last(cmds, 'rotate')!
  assert.ok(Math.abs(r.dx - dead(0.2).dx) < 0.01, `dx ${r.dx}`)
}))

test('gestes : ouvrir et fermer les doigts sans bouger la main ne bouge pas la vue', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(4, () => [hand(0.5, 0.5, 'pinch')]),
    ...repeat(12, (i) => [hand(0.5, 0.5, 'pinch', [0.01, 0.025, 0.04, 0.025][i % 4])]),
  ])
  assert.ok(cmds.every((c) => c.kind !== 'rotate' || (c.dx === 0 && c.dy === 0)))
})

test('gestes : desserrée, la pince débraye ; resserrée, elle reprend sans sauter', () => flat(() => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(4, () => [hand(0.4, 0.5, 'pinch')]),
    ...repeat(5, (i) => [hand(0.4 + 0.02 * (i + 1), 0.5, 'pinch')]),
    ...repeat(10, () => [hand(0.5, 0.5, 'pinch')]),
    // Desserrée (sous le seuil de lâcher), la main revient : la vue ne bouge pas.
    ...repeat(5, (i) => [hand(0.5 - 0.02 * (i + 1), 0.5, 'pinch', 0.04)]),
    ...repeat(10, () => [hand(0.4, 0.5, 'pinch', 0.04)]),
    // Resserrée, elle repart : la vue continue de là où elle était.
    ...repeat(5, (i) => [hand(0.4 + 0.02 * (i + 1), 0.5, 'pinch')]),
    ...repeat(10, () => [hand(0.5, 0.5, 'pinch')]),
  ])
  assert.deepEqual([starts(cmds), ends(cmds)], [['rotate'], []])
  const rot = cmds.filter((c) => c.kind === 'rotate') as Extract<GestureCmd, { kind: 'rotate' }>[]
  // Jamais en arrière, jamais d'un coup.
  for (let i = 1; i < rot.length; i++) {
    assert.ok(rot[i].dx >= rot[i - 1].dx - 1e-9, `recule à ${i}`)
    assert.ok(rot[i].dx - rot[i - 1].dx < 0.03, `saute à ${i}`)
  }
  assert.ok(Math.abs(rot.at(-1)!.dx - dead(0.2).dx) < 0.015, `dx ${rot.at(-1)!.dx}`)
}))

test('gestes : de profil, pouce et index l’un derrière l’autre (en z) ne pincent pas', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const side = (cx: number) => {
    const h = hand(cx, 0.5, 'pinch')
    h[4] = { ...h[4], z: -0.06 }
    return h
  }
  assert.ok(!starts(play(g, repeat(8, () => [side(0.5)])).cmds).includes('rotate'))
})

test('gestes : la caméra en face, sa droite à droite (miroir)', () => flat(() => {
  const g = createGestures({ aspect: 1, mirror: true })
  const { cmds } = play(g, [...repeat(4, () => [hand(0.6, 0.5, 'pinch')]), ...repeat(20, () => [hand(0.4, 0.5, 'pinch')])])
  assert.ok(Math.abs(last(cmds, 'rotate')!.dx - dead(0.2).dx) < 0.01)
}))

test('gestes : la pince a son hystérésis, un poing ou une main détendue ne pincent pas', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  // À mi-chemin des seuils : ne commence pas…
  assert.deepEqual(starts(play(g, repeat(6, () => [hand(0.5, 0.5, 'half')])).cmds), [])
  // …mais ne lâche pas non plus une pince commencée.
  const g2 = createGestures({ aspect: 1, mirror: false })
  const r = play(g2, [...repeat(4, () => [hand(0.5, 0.5, 'pinch')]), ...repeat(6, () => [hand(0.5, 0.5, 'half')])])
  assert.deepEqual([starts(r.cmds), ends(r.cmds)], [['rotate'], []])
  // Une main détendue ne saisit pas ; un poing saisit, pour déplacer (pas tourner).
  assert.deepEqual(starts(play(createGestures({ aspect: 1, mirror: false }), repeat(8, () => [hand(0.5, 0.5, 'relaxed')])).cmds), [])
  assert.deepEqual(starts(play(createGestures({ aspect: 1, mirror: false }), repeat(8, () => [hand(0.5, 0.5, 'fist')])).cmds), ['pan'])
})

test('gestes : une main perdue un instant garde son geste, plus longtemps elle le lâche', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const a = play(g, [...repeat(4, () => [hand(0.5, 0.5, 'pinch')]), ...repeat(4, () => []), ...repeat(3, () => [hand(0.5, 0.5, 'pinch')])])
  assert.deepEqual([starts(a.cmds), ends(a.cmds)], [['rotate'], []])
  // Elle tenait un geste : on l'attend 600 ms (elle file peut-être), puis on lâche.
  const b = play(g, repeat(14, () => []), a.t)
  assert.deepEqual(ends(b.cmds), ['rotate'])
})

/** Le milieu du centre des paumes de deux mains dessinées en (x, y) : 0,012 à droite, 0,02 plus bas. */
const palms = (x: number, y: number) => ({ x: x + 0.012, y: y + 0.02 })

test('gestes : deux mains pincent, prennent le modèle ; s’écartent (zoom) et bougent (déplacer), telles quelles', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(4, () => [hand(0.3, 0.5, 'pinch'), hand(0.7, 0.5, 'pinch')]),
    ...repeat(10, (i) => [hand(0.3 - 0.01 * (i + 1), 0.5 + 0.01 * (i + 1), 'pinch'), hand(0.7 + 0.03 * (i + 1), 0.5 + 0.01 * (i + 1), 'pinch')]),
    ...repeat(20, () => [hand(0.2, 0.6, 'pinch'), hand(1.0, 0.6, 'pinch')]),
  ])
  assert.deepEqual(starts(cmds), ['zoom'])
  const z = last(cmds, 'grab')!
  // Le milieu, depuis le centre de l'image : au début, puis 0,1 à droite et 0,1 plus bas ; l'écart a doublé.
  const from = palms(0, 0)
  assert.ok(Math.abs(z.from.x - from.x) < 0.005 && Math.abs(z.from.y - from.y) < 0.005, `de ${z.from.x} ${z.from.y}`)
  assert.ok(Math.abs(z.to.x - from.x - 0.1) < 0.005 && Math.abs(z.to.y - from.y - 0.1) < 0.005, `à ${z.to.x} ${z.to.y}`)
  assert.ok(Math.abs(z.scale - 0.5) < 0.01, `écart ${z.scale}`)
  assert.equal(z.turn, 0)
  assert.equal(new Set(cmds.filter((c) => c.kind === 'grab').map((c) => (c as { grip: number }).grip)).size, 1)
})

test('gestes : la prise à deux mains tourne comme un volant, au-delà de quelques degrés', () => {
  // Les mains tournent autour de leur milieu, la droite descend : dans le sens des aiguilles d'une montre.
  const turn = (deg: number) => {
    const g = createGestures({ aspect: 1, mirror: false })
    const at = (k: number) => {
      const a = (rad(deg) * k)
      return [hand(0.5 - 0.2 * Math.cos(a), 0.5 - 0.2 * Math.sin(a), 'pinch'), hand(0.5 + 0.2 * Math.cos(a), 0.5 + 0.2 * Math.sin(a), 'pinch')]
    }
    const { cmds } = play(g, [...repeat(4, () => at(0)), ...repeat(10, (i) => at((i + 1) / 10)), ...repeat(20, () => at(1))])
    const z = last(cmds, 'grab')!
    return z
  }
  const big = turn(30)
  assert.ok(Math.abs(big.turn - (rad(30) - GESTURE.twistDead)) < 0.01, `30° : ${big.turn}`)
  assert.ok(Math.abs(big.scale - 1) < 0.01, `écart ${big.scale}`)
  assert.ok(Math.abs(turn(-30).turn + (rad(30) - GESTURE.twistDead)) < 0.01, `−30° : ${turn(-30).turn}`)
  assert.equal(turn(4).turn, 0)
})

test('gestes : la prise desserrée débraye ; resserrée, c’est une nouvelle prise, de là où sont les mains', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(4, () => [hand(0.3, 0.5, 'pinch'), hand(0.7, 0.5, 'pinch')]),
    ...repeat(6, (i) => [hand(0.3 - 0.01 * (i + 1), 0.5, 'pinch'), hand(0.7 + 0.01 * (i + 1), 0.5, 'pinch')]),
    // Desserrées, les mains reviennent ; resserrées, elles s'écartent de nouveau.
    ...repeat(6, (i) => [hand(0.24 + 0.01 * (i + 1), 0.5, 'pinch', 0.04), hand(0.76 - 0.01 * (i + 1), 0.5, 'pinch', 0.04)]),
    ...repeat(8, () => [hand(0.3, 0.5, 'pinch', 0.04), hand(0.7, 0.5, 'pinch', 0.04)]),
    ...repeat(3, () => [hand(0.3, 0.5, 'pinch'), hand(0.7, 0.5, 'pinch')]),
    ...repeat(6, (i) => [hand(0.3 - 0.01 * (i + 1), 0.5, 'pinch'), hand(0.7 + 0.01 * (i + 1), 0.5, 'pinch')]),
    ...repeat(10, () => [hand(0.24, 0.5, 'pinch'), hand(0.76, 0.5, 'pinch')]),
  ])
  assert.deepEqual([starts(cmds), ends(cmds)], [['zoom'], []])
  const grabs = cmds.filter((c) => c.kind === 'grab') as Extract<GestureCmd, { kind: 'grab' }>[]
  const grips = [...new Set(grabs.map((c) => c.grip))]
  assert.equal(grips.length, 2)
  // Chaque prise part de 1 (son écart à elle) : 0,4 → 0,52.
  for (const n of grips) {
    const these = grabs.filter((c) => c.grip === n)
    assert.ok(Math.abs(these[0].scale - 1) < 0.03, `départ ${these[0].scale}`)
  }
  assert.ok(Math.abs(grabs.at(-1)!.scale - 0.4 / 0.52) < 0.02, `fin ${grabs.at(-1)!.scale}`)
})

test('gestes : la seconde pince un peu après la première, on zoome sans avoir tourné', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(2, () => [hand(0.3, 0.5, 'pinch'), hand(0.7, 0.5, 'open')]),
    ...repeat(4, () => [hand(0.3, 0.5, 'pinch'), hand(0.7, 0.5, 'pinch')]),
  ])
  assert.deepEqual(starts(cmds), ['zoom'])
})

test('gestes : après un zoom, la main qui pince encore tourne aussitôt, sans resaisir ni sauter', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(4, () => [hand(0.3, 0.5, 'pinch'), hand(0.7, 0.5, 'pinch')]),
    ...repeat(4, () => [hand(0.3, 0.5, 'pinch'), hand(0.7, 0.5, 'relaxed')]),
    ...repeat(10, (i) => [hand(0.3 + 0.02 * (i + 1), 0.5, 'pinch'), hand(0.7, 0.5, 'relaxed')]),
  ])
  assert.deepEqual([starts(cmds), ends(cmds)], [['zoom', 'rotate'], ['zoom']])
  const rot = cmds.filter((c) => c.kind === 'rotate') as Extract<GestureCmd, { kind: 'rotate' }>[]
  assert.equal(rot[0].dx, 0)
  assert.ok(rot.at(-1)!.dx > 0.05, `dx ${rot.at(-1)!.dx}`)
})

test('gestes : deux mains ouvertes s’écartent, l’éclaté suit ; un poing l’arrête', () => flat(() => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(4, () => [hand(0.35, 0.5, 'open'), hand(0.65, 0.5, 'open')]),
    ...repeat(10, (i) => [hand(0.35 - 0.02 * (i + 1), 0.5, 'open'), hand(0.65 + 0.02 * (i + 1), 0.5, 'open')]),
    ...repeat(20, () => [hand(0.15, 0.5, 'open'), hand(0.85, 0.5, 'open')]),
    ...repeat(4, () => [hand(0.15, 0.5, 'fist'), hand(0.85, 0.5, 'open')]),
  ])
  // Immobiles, elles commencent à recentrer ; écartées de plus de `still`, c'est l'éclaté, de là (0,38 → 0,7) ;
  // arrêtées, elles recentreraient (pas le temps : le poing l'arrête, sans déplacer).
  assert.deepEqual([starts(cmds), ends(cmds)], [['reset', 'explode', 'reset'], ['reset', 'explode', 'reset']])
  const e = last(cmds, 'explode')!
  assert.ok(Math.abs(e.ds - 0.32) < 0.02, `ds ${e.ds}`)
  assert.ok(!cmds.some((c) => c.kind === 'reset'), 'recentré')
}))

test('gestes : deux mains ouvertes arrêtées après l’éclaté recentrent ; écartées de nouveau, elles éclatent de là', () => flat(() => {
  const at = (s: number) => [hand(0.5 - s / 2, 0.5, 'open'), hand(0.5 + s / 2, 0.5, 'open')]
  const { cmds } = play(createGestures({ aspect: 1, mirror: false }), [
    ...repeat(4, () => at(0.3)),
    ...repeat(10, (i) => at(0.3 + 0.03 * (i + 1))),
    ...repeat(40, () => at(0.6)),
    ...repeat(10, (i) => at(0.6 - 0.02 * (i + 1))),
  ])
  assert.deepEqual(starts(cmds), ['reset', 'explode', 'reset', 'explode'])
  assert.equal(cmds.filter((c) => c.kind === 'reset').length, 1)
  // Le second éclaté reprend de là où était l'éclaté (il rattrape le peu que les mains ont fait pendant l'arrêt), et
  // rassemble (négatif).
  const second = cmds.slice(cmds.map((c) => c.kind).lastIndexOf('start')).filter((c) => c.kind === 'explode') as Extract<GestureCmd, { kind: 'explode' }>[]
  assert.ok(second[0].ds > -0.1 && second.at(-1)!.ds < -0.1, `${second[0].ds} → ${second.at(-1)!.ds}`)
  // Même écart, même éclaté : comme si elles ne s'étaient pas arrêtées.
  const direct = play(createGestures({ aspect: 1, mirror: false }), [
    ...repeat(4, () => at(0.3)),
    ...repeat(10, (i) => at(0.3 + 0.03 * (i + 1))),
    ...repeat(10, (i) => at(0.6 - 0.02 * (i + 1))),
  ]).cmds
  assert.ok(Math.abs(exploded(cmds) - exploded(direct)) < 0.02, `arrêtées ${exploded(cmds)}, sans s'arrêter ${exploded(direct)}`)
}))

test('gestes : deux mains ouvertes tenues 1 s recentrent, une fois ; bouger l’annule ; une seule ne fait rien', () => {
  const two = () => [hand(0.3, 0.5, 'open'), hand(0.7, 0.5, 'open')]
  const resets = (cmds: GestureCmd[]) => cmds.filter((c) => c.kind === 'reset').length
  const a = play(createGestures({ aspect: 1, mirror: false }), repeat(40, two))
  assert.equal(resets(a.cmds), 1)
  assert.deepEqual(starts(a.cmds), ['reset'])
  const one = play(createGestures({ aspect: 1, mirror: false }), repeat(40, () => [hand(0.5, 0.5, 'open')]))
  assert.deepEqual([starts(one.cmds), resets(one.cmds)], [[], 0])
  // Ensemble vers la droite (sans s'écarter) : la tenue recommence sans cesse ; ce n'est pas l'éclaté non plus.
  const moved = play(createGestures({ aspect: 1, mirror: false }), repeat(30, (i) => [hand(0.2 + 0.02 * i, 0.5, 'open'), hand(0.6 + 0.02 * i, 0.5, 'open')]))
  assert.equal(resets(moved.cmds), 0)
  assert.ok(!starts(moved.cmds).includes('explode'), 'éclaté')
  // La tenue se voit (de 0 à 1).
  const half = play(createGestures({ aspect: 1, mirror: false }), repeat(14, two))
  assert.ok(half.status.hold > 0.3 && half.status.hold < 0.8, `hold ${half.status.hold}`)
})

test('gestes : annuler arrête le geste, la pince doit être lâchée', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const a = play(g, repeat(4, () => [hand(0.5, 0.5, 'pinch')]))
  // Changed from Teardown: end commands now carry `actors` (hand + role), so only kind and mode are compared.
  assert.deepEqual(g.cancel().map((c) => ({ kind: c.kind, mode: (c as { mode?: string }).mode })), [{ kind: 'end', mode: 'rotate' }])
  const b = play(g, repeat(4, () => [hand(0.5, 0.5, 'pinch')]), a.t)
  assert.deepEqual(starts(b.cmds), [])
})

test('gestes : plus la main va vite, plus la vue bouge (le même chemin, lent ou vif)', () => {
  const move = (frames: number) => {
    const g = createGestures({ aspect: 1, mirror: false })
    const { cmds } = play(g, [
      ...repeat(4, () => [hand(0.4, 0.5, 'pinch')]),
      ...repeat(frames, (i) => [hand(0.4 + (0.2 * (i + 1)) / frames, 0.5, 'pinch')]),
      ...repeat(20, () => [hand(0.6, 0.5, 'pinch')]),
    ])
    return last(cmds, 'rotate')!.dx
  }
  const slow = move(20) // 0,2 h/s : précis
  const fast = move(4) // 1 h/s : vif
  assert.ok(slow > 0 && slow < 0.2, `lent ${slow}`)
  assert.ok(fast > 1.5 * slow, `vif ${fast} contre lent ${slow}`)
  // La prise à deux mains, non : ce qu'elle tient reste sous les mains, vite ou lentement.
  const spread = (frames: number) => {
    const g = createGestures({ aspect: 1, mirror: false })
    const { cmds } = play(g, [
      ...repeat(4, () => [hand(0.35, 0.5, 'pinch'), hand(0.65, 0.5, 'pinch')]),
      ...repeat(frames, (i) => [hand(0.35 - (0.1 * (i + 1)) / frames, 0.5, 'pinch'), hand(0.65 + (0.1 * (i + 1)) / frames, 0.5, 'pinch')]),
      ...repeat(20, () => [hand(0.25, 0.5, 'pinch'), hand(0.75, 0.5, 'pinch')]),
    ])
    return last(cmds, 'grab')!.scale
  }
  assert.ok(Math.abs(spread(4) - 0.6) < 0.01 && Math.abs(spread(20) - 0.6) < 0.01, `vif ${spread(4)}, lent ${spread(20)}`)
})

test('gestes : un poing qui file, perdu par le suivi et retrouvé plus loin : le chemin du trou compte', () => {
  const lost = (fast: boolean) => {
    const g = createGestures({ aspect: 1, mirror: false })
    return play(g, [
      ...repeat(4, () => [hand(0.3, 0.5, 'fist')]),
      ...repeat(3, (i) => [hand(0.3 + 0.02 * (i + 1), 0.5, 'fist')]),
      // Perdu 250 ms (flou), retrouvé 0,3 plus loin, toujours fermé.
      ...repeat(5, () => []),
      ...repeat(10, () => [hand(0.66, 0.5, 'fist')]),
    ]).cmds
  }
  const cmds = flat(() => lost(false))
  assert.deepEqual([starts(cmds), ends(cmds)], [['pan'], []])
  assert.ok(Math.abs(last(cmds, 'pan')!.dx - dead(0.36).dx) < 0.01, `dx ${last(cmds, 'pan')!.dx}`)
  // Avec l'accélération : 0,3 en 300 ms, un geste vif, il compte plus.
  assert.ok(last(lost(true), 'pan')!.dx > last(cmds, 'pan')!.dx, 'vif')
})

test('gestes : un saut impossible du suivi (trop loin pour le temps) ne bouge rien', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(4, () => [hand(0.3, 0.5, 'pinch')]),
    [],
    ...repeat(10, () => [hand(0.75, 0.5, 'pinch')]),
  ])
  assert.deepEqual(starts(cmds), ['rotate'])
  assert.ok(cmds.every((c) => c.kind !== 'rotate' || c.dx === 0), 'tourné')
})

test('gestes : un poing fermé qui bouge déplace la vue ; rouvert en revenant, la vue ne repart pas', () => flat(() => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(4, () => [hand(0.4, 0.5, 'fist')]),
    ...repeat(10, (i) => [hand(0.4 + 0.02 * (i + 1), 0.5 - 0.01 * (i + 1), 'fist')]),
    ...repeat(10, () => [hand(0.6, 0.4, 'fist')]),
    [hand(0.58, 0.42, 'relaxed')],
    ...repeat(6, (i) => [hand(0.55 - 0.02 * i, 0.45, 'open')]),
  ])
  assert.deepEqual([starts(cmds)[0], ends(cmds)[0]], ['pan', 'pan'])
  assert.ok(!cmds.some((c) => c.kind === 'rotate'))
  const p = last(cmds, 'pan')!
  const want = dead(0.2, -0.1)
  assert.ok(Math.abs(p.dx - want.dx) < 0.01 && Math.abs(p.dy - want.dy) < 0.01, `pan ${p.dx} ${p.dy}`)
}))

test('gestes : pendant qu’on tourne, la deuxième main qui saisit fait zoomer aussitôt', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(6, (i) => [hand(0.3 + 0.01 * i, 0.5, 'pinch')]),
    ...repeat(3, () => [hand(0.35, 0.5, 'pinch'), hand(0.7, 0.5, 'pinch')]),
    ...repeat(10, (i) => [hand(0.35 - 0.01 * (i + 1), 0.5, 'pinch'), hand(0.7 + 0.01 * (i + 1), 0.5, 'pinch')]),
  ])
  assert.deepEqual([starts(cmds), ends(cmds)], [['rotate', 'zoom'], ['rotate']])
  assert.ok(last(cmds, 'grab')!.scale < 0.9, `écart ${last(cmds, 'grab')!.scale}`)
})

test('gestes : deux poings, ou un poing et une pince, zooment aussi', () => {
  for (const [l, r] of [['fist', 'fist'], ['fist', 'pinch']] as const) {
    const g = createGestures({ aspect: 1, mirror: false })
    const { cmds } = play(g, [
      ...repeat(4, () => [hand(0.3, 0.5, l), hand(0.7, 0.5, r)]),
      ...repeat(10, (i) => [hand(0.3 - 0.01 * (i + 1), 0.5, l), hand(0.7 + 0.01 * (i + 1), 0.5, r)]),
    ])
    assert.deepEqual(starts(cmds), ['zoom'], `${l} + ${r}`)
    assert.ok(last(cmds, 'grab')!.scale < 0.9, `${l} + ${r} : écart ${last(cmds, 'grab')!.scale}`)
  }
})

test('gestes : la même main passe de la pince au poing, la rotation devient déplacement', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [...repeat(6, () => [hand(0.5, 0.5, 'pinch')]), ...repeat(6, () => [hand(0.5, 0.5, 'fist')])])
  assert.deepEqual([starts(cmds), ends(cmds)], [['rotate', 'pan'], ['rotate']])
})

test('gestes : pendant un zoom, une main sort de l’image ; le zoom attend, puis l’autre tourne', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(4, () => [hand(0.3, 0.5, 'pinch'), hand(0.7, 0.5, 'pinch')]),
    ...repeat(20, (i) => [hand(0.3 + 0.01 * (i + 1), 0.5, 'pinch')]),
  ])
  assert.deepEqual([starts(cmds), ends(cmds)], [['zoom', 'rotate'], ['zoom']])
  // Le temps de la grâce (la main perdue peut revenir), le zoom ne change pas avec une main seule.
  assert.ok(cmds.every((c) => c.kind !== 'grab' || (Math.abs(c.scale - 1) < 1e-9 && c.from.x === c.to.x)))
})

test('gestes : le L vise du milieu de l’écran ; tourner la main pointée vers l’écran fait aller le viseur', () => still(() => {
  const g = createGestures({ aspect: 1, mirror: false })
  const first = play(g, repeat(8, () => [aiming(hand(0.5, 0.5, 'L'))]))
  assert.deepEqual(starts(first.cmds), ['aim'])
  const a0 = last(first.cmds, 'aim')!
  assert.ok(Math.abs(a0.x - 0.5) < 1e-6 && Math.abs(a0.y - 0.5) < 1e-6, `départ ${a0.x}, ${a0.y}`)
  // 10° vers la droite, 6° vers le bas : la main ne quitte pas sa place dans l'image.
  const { cmds } = play(g, [
    ...repeat(6, (i) => [aiming(hand(0.5, 0.5, 'L'), (10 * (i + 1)) / 6, (6 * (i + 1)) / 6)]),
    ...repeat(20, () => [aiming(hand(0.5, 0.5, 'L'), 10, 6)]),
  ], first.t)
  const a = last(cmds, 'aim')!
  assert.ok(Math.abs(a.x - (0.5 + rad(10) / GESTURE.aimTurnX)) < 0.02, `x ${a.x}`)
  assert.ok(Math.abs(a.y - (0.5 + rad(6) / GESTURE.aimTurnY)) < 0.02, `y ${a.y}`)
  assert.equal(a.two, false)
  assert.ok(!cmds.some((c) => c.kind === 'click' || c.kind === 'rotate' || c.kind === 'pan' || c.kind === 'start'))
}))

test('gestes : le viseur suit aussi la main qui se déplace sans tourner, moins', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(6, () => [hand(0.5, 0.5, 'L')]),
    ...repeat(10, (i) => [hand(0.5 + 0.02 * (i + 1), 0.5, 'L')]),
    ...repeat(20, () => [hand(0.7, 0.5, 'L')]),
  ])
  const a = last(cmds, 'aim')!
  assert.ok(Math.abs(a.x - (0.5 + GESTURE.aimMove * 0.2)) < 0.02, `x ${a.x}`)
  assert.ok(Math.abs(a.y - 0.5) < 0.01, `y ${a.y}`)
})

test('gestes : en miroir (la caméra regarde la personne), la main tournée vers sa droite vise à droite', () => still(() => {
  const g = createGestures({ aspect: 1, mirror: true })
  // Vers la gauche de l'image : la droite de la personne.
  const { cmds } = play(g, [...repeat(6, () => [aiming(hand(0.5, 0.5, 'L'))]), ...repeat(20, () => [aiming(hand(0.5, 0.5, 'L'), -10)])])
  const a = last(cmds, 'aim')!
  assert.ok(Math.abs(a.x - (0.5 + rad(10) / GESTURE.aimTurnX)) < 0.02, `x ${a.x}`)
}))

test('gestes : poussé contre un bord, le viseur y reste et en repart dès que la main revient', () => still(() => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(6, () => [aiming(hand(0.5, 0.5, 'L'))]),
    ...repeat(20, () => [aiming(hand(0.5, 0.5, 'L'), 40)]),
    ...repeat(20, () => [aiming(hand(0.5, 0.5, 'L'), 30)]),
  ])
  const a = last(cmds, 'aim')!
  assert.ok(Math.abs(a.x - (1 - rad(10) / GESTURE.aimTurnX)) < 0.02, `x ${a.x}`)
}))

test('gestes : un L refait aussitôt repart de là où le viseur était ; plus tard, du milieu', () => still(() => {
  const g = createGestures({ aspect: 1, mirror: false })
  const L = (yaw: number) => [aiming(hand(0.5, 0.5, 'L'), yaw)]
  const one = play(g, [...repeat(6, () => L(0)), ...repeat(20, () => L(10))])
  const x1 = last(one.cmds, 'aim')!.x
  // La main part (perdue, le L fini), revient tout droit : le viseur n'a pas bougé.
  const two = play(g, [...repeat(16, () => []), ...repeat(8, () => L(0))], one.t)
  assert.deepEqual([starts(two.cmds), ends(two.cmds)], [['aim'], ['aim']])
  assert.ok(Math.abs(last(two.cmds, 'aim')!.x - x1) < 0.01, `x ${last(two.cmds, 'aim')!.x} (avant ${x1})`)
  const three = play(g, [...repeat(50, () => []), ...repeat(8, () => L(10))], two.t)
  assert.ok(Math.abs(last(three.cmds, 'aim')!.x - 0.5) < 1e-6)
}))

test('gestes : l’index du L se baisse, un clic là où on visait ; un seul tant qu’il ne remonte pas', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(10, () => [hand(0.5, 0.5, 'L')]),
    // La main « tire » : elle descend un peu en même temps que le doigt.
    ...repeat(6, (i) => [hand(0.5, 0.52 + 0.01 * i, 'Ldown')]),
    ...repeat(6, () => [hand(0.5, 0.5, 'L')]),
    ...repeat(4, () => [hand(0.5, 0.5, 'Ldown')]),
  ])
  const clicks = cmds.filter((c) => c.kind === 'click') as Extract<GestureCmd, { kind: 'click' }>[]
  assert.equal(clicks.length, 2)
  assert.ok(Math.abs(clicks[0].y - 0.5) < 0.01, `y ${clicks[0].y}`)
  assert.equal(clicks[0].two, false)
  // Le L baissé (pouce toujours écarté) n'est pas un poing : rien ne se déplace, on vise toujours.
  assert.deepEqual([starts(cmds), ends(cmds)], [['aim'], []])
})

test('gestes : la main pointée vers l’écran, l’index qui se plie ne fait pas bouger le viseur', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(6, () => [aiming(hand(0.5, 0.5, 'L'), 8)]),
    ...repeat(10, () => [aiming(hand(0.5, 0.5, 'L'), 8)]),
    ...repeat(3, () => [aiming(hand(0.5, 0.5, 'Lhalf'), 8)]),
    ...repeat(3, () => [aiming(hand(0.5, 0.5, 'Ldown'), 8)]),
  ])
  const aims = cmds.filter((c) => c.kind === 'aim') as Extract<GestureCmd, { kind: 'aim' }>[]
  const click = last(cmds, 'click')!
  assert.ok(click, 'un clic')
  assert.ok(aims.every((a) => Math.abs(a.x - 0.5) < 1e-6 && Math.abs(a.y - 0.5) < 1e-6))
  assert.ok(Math.abs(click.x - 0.5) < 1e-6 && Math.abs(click.y - 0.5) < 1e-6)
})

test('gestes : le L à deux doigts pointé vers l’écran vise pour désélectionner ; baissés, le clic le dit', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [...repeat(8, () => [aiming(hand(0.5, 0.5, 'L2'))]), ...repeat(4, () => [aiming(hand(0.5, 0.5, 'Ldown'))])])
  assert.equal(last(cmds, 'aim')!.two, true)
  assert.equal(last(cmds, 'click')!.two, true)
})

test('gestes : un doigt qui descend lentement (à mi-course quelques images) clique quand même', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(8, () => [hand(0.5, 0.5, 'L')]),
    ...repeat(4, () => [hand(0.5, 0.5, 'Lhalf')]),
    ...repeat(3, () => [hand(0.5, 0.5, 'Ldown')]),
  ])
  assert.equal(cmds.filter((c) => c.kind === 'click').length, 1)
  // À mi-course seulement, sans baisser : on vise toujours, pas de clic.
  const h = play(createGestures({ aspect: 1, mirror: false }), [...repeat(8, () => [hand(0.5, 0.5, 'L')]), ...repeat(4, () => [hand(0.5, 0.5, 'Lhalf')])])
  assert.equal(h.cmds.filter((c) => c.kind === 'click').length, 0)
  assert.equal(h.status.mode, 'aim')
})

test('gestes : une main qui saisit l’emporte sur le L de l’autre', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [...repeat(8, () => [hand(0.3, 0.5, 'pinch'), hand(0.7, 0.5, 'L')])])
  assert.deepEqual(starts(cmds), ['rotate'])
})

test('gestes : trois doigts levés zooment d’une main ; monter approche, descendre éloigne', () => {
  const zoom = (dy: number) => {
    const g = createGestures({ aspect: 1, mirror: false })
    const { cmds } = play(g, [
      ...repeat(5, () => [hand(0.5, 0.5, 'three')]),
      ...repeat(10, (i) => [hand(0.5 + 0.005 * i, 0.5 + (dy * (i + 1)) / 10, 'three')]),
      ...repeat(10, () => [hand(0.55, 0.5 + dy, 'three')]),
    ])
    assert.deepEqual(starts(cmds), ['dolly'])
    // Seulement le zoom : la main qui dérive sur le côté ne déplace rien.
    assert.ok(cmds.every((c) => c.kind !== 'zoom' || (c.dx === 0 && c.dy === 0)))
    assert.ok(!cmds.some((c) => c.kind === 'rotate' || c.kind === 'pan' || c.kind === 'aim'))
    return last(cmds, 'zoom')!.ratio
  }
  const up = zoom(-0.2)
  const down = zoom(0.2)
  assert.ok(up < 0.7, `monter ${up}`)
  assert.ok(down > 1.4, `descendre ${down}`)
})

test('gestes : trois doigts baissés en revenant, le zoom ne repart pas', () => flat(() => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(5, () => [hand(0.5, 0.6, 'three')]),
    ...repeat(10, (i) => [hand(0.5, 0.6 - 0.02 * (i + 1), 'three')]),
    ...repeat(10, () => [hand(0.5, 0.4, 'three')]),
    ...repeat(6, (i) => [hand(0.5, 0.42 + 0.03 * i, 'fist')]),
  ])
  const z = cmds.filter((c) => c.kind === 'zoom') as Extract<GestureCmd, { kind: 'zoom' }>[]
  const best = Math.min(...z.map((c) => c.ratio))
  assert.ok(Math.abs(z.at(-1)!.ratio - best) < 1e-9, `revenu à ${z.at(-1)!.ratio} (au plus près ${best})`)
  assert.ok(Math.abs(Math.log(best) - GESTURE.dolly * -dead(0.2).dx) < 0.03, `ratio ${best}`)
}))

test('gestes : trois doigts ne se confondent pas avec la main ouverte ni le L à deux doigts ; une prise de l’autre main l’emporte', () => {
  assert.ok(!starts(play(createGestures({ aspect: 1, mirror: false }), repeat(8, () => [hand(0.5, 0.5, 'open')])).cmds).includes('dolly'))
  assert.deepEqual(starts(play(createGestures({ aspect: 1, mirror: false }), repeat(8, () => [aiming(hand(0.5, 0.5, 'L2'))])).cmds), ['aim'])
  assert.deepEqual(starts(play(createGestures({ aspect: 1, mirror: false }), repeat(8, () => [hand(0.3, 0.5, 'pinch'), hand(0.7, 0.5, 'three')])).cmds), ['rotate'])
})

const picks = (cmds: GestureCmd[]) => cmds.filter((c) => c.kind === 'project').map((c) => (c as { n: number }).n)

test('gestes : une main ouverte, l’autre qui montre deux doigts, tenu un instant : le projet 2 s’ouvre, une fois', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds, status } = play(g, repeat(30, () => [hand(0.3, 0.5, 'open'), hand(0.7, 0.5, 'n2')]))
  assert.deepEqual(starts(cmds), ['project'])
  assert.deepEqual(picks(cmds), [2])
  assert.equal(status.pick, 2)
  assert.equal(status.hold, 1)
  // Le temps de le tenir : rien avant.
  const short = play(createGestures({ aspect: 1, mirror: false }), repeat(12, () => [hand(0.3, 0.5, 'open'), hand(0.7, 0.5, 'n2')]))
  assert.deepEqual(picks(short.cmds), [])
  assert.ok(short.status.hold > 0 && short.status.hold < 1, `tenue ${short.status.hold}`)
})

test('gestes : compter de 1 à 4 (trois : les doigts du zoom ; quatre : le pouce replié), de l’une ou l’autre main', () => {
  for (const [pose, n] of [['n1', 1], ['n2', 2], ['three', 3], ['n4', 4]] as const) {
    const right = play(createGestures({ aspect: 1, mirror: false }), repeat(30, () => [hand(0.3, 0.5, 'open'), hand(0.7, 0.5, pose)]))
    assert.deepEqual([starts(right.cmds), picks(right.cmds)], [['project'], [n]], pose)
    const left = play(createGestures({ aspect: 1, mirror: false }), repeat(30, () => [hand(0.3, 0.5, pose), hand(0.7, 0.5, 'open')]))
    assert.deepEqual(picks(left.cmds), [n], `${pose} à gauche`)
  }
})

test('gestes : un autre nombre recommence sa tenue ; montré après un projet ouvert, il ouvre le sien', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const { cmds } = play(g, [
    ...repeat(8, () => [hand(0.3, 0.5, 'open'), hand(0.7, 0.5, 'n1')]),
    ...repeat(30, () => [hand(0.3, 0.5, 'open'), hand(0.7, 0.5, 'n2')]),
    ...repeat(30, () => [hand(0.3, 0.5, 'open'), hand(0.7, 0.5, 'n4')]),
  ])
  assert.deepEqual(picks(cmds), [2, 4])
  assert.deepEqual(starts(cmds), ['project'])
})

test('gestes : après un projet ouvert, la main ouverte restée seule ne recentre pas', () => {
  const g = createGestures({ aspect: 1, mirror: false })
  const a = play(g, [...repeat(30, () => [hand(0.3, 0.5, 'open'), hand(0.7, 0.5, 'n2')]), ...repeat(40, () => [hand(0.3, 0.5, 'open')])])
  assert.deepEqual(picks(a.cmds), [2])
  assert.ok(!a.cmds.some((c) => c.kind === 'reset'), 'recentré')
})

test('gestes : avec une main ouverte, le L vise toujours ; deux mains ouvertes recentrent toujours', () => {
  const aim = play(createGestures({ aspect: 1, mirror: false }), repeat(20, () => [hand(0.3, 0.5, 'open'), hand(0.7, 0.5, 'L')]))
  assert.deepEqual([starts(aim.cmds), picks(aim.cmds)], [['aim'], []])
  const ex = play(createGestures({ aspect: 1, mirror: false }), repeat(20, () => [hand(0.3, 0.5, 'open'), hand(0.7, 0.5, 'open')]))
  assert.deepEqual(starts(ex.cmds), ['reset'])
})

/** La main en C de la photo (sa caméra, ses 21 points ; x et y à la même échelle, la paume face à la caméra) : le
 *  pouce le long du bas vers la droite, les doigts vers le haut et la droite, courbés de plus en plus de l'index à
 *  l'auriculaire. Chaque doigt pointe presque comme sa jointure : seule leur courbe la distingue d'une main ouverte. */
const PHOTO: Pt[] = [
  [178, 672], [313, 670], [428, 652], [530, 646], [622, 635],
  [393, 425], [463, 340], [523, 290], [578, 250],
  [340, 388], [390, 270], [455, 205], [517, 167],
  [283, 385], [298, 265], [363, 210], [430, 187],
  [225, 408], [210, 323], [255, 298], [310, 303],
].map(([x, y]) => ({ x: x / 930, y: y / 930 }))
/** Où pointent ses doigts (degrés, dans l'image : −90 vers le haut, 0 à droite, 90 vers le bas). */
const PHOTO_AT = (() => {
  const s = [5, 9, 13, 17].reduce((s, m) => ({ x: s.x + PHOTO[m + 3].x - PHOTO[m].x, y: s.y + PHOTO[m + 3].y - PHOTO[m].y }), { x: 0, y: 0 })
  return (Math.atan2(s.y, s.x) * 180) / Math.PI
})()
/** La même main, les doigts tendus dans le prolongement de leur jointure (une main ouverte, à plat). */
const FLAT: Pt[] = PHOTO.map((q, i) => {
  if (i < 5 || (i - 5) % 4 === 0) return q
  const m = 5 + 4 * Math.floor((i - 5) / 4)
  const w = PHOTO[0]
  const u = { x: PHOTO[m].x - w.x, y: PHOTO[m].y - w.y }
  const n = Math.hypot(u.x, u.y)
  let len = 0
  for (let j = m + 1; j <= i; j++) len += Math.hypot(PHOTO[j].x - PHOTO[j - 1].x, PHOTO[j].y - PHOTO[j - 1].y)
  return { x: PHOTO[m].x + (u.x / n) * len, y: PHOTO[m].y + (u.y / n) * len }
})
/** Une main tournée dans l'image autour du bout de son pouce, de `deg` degrés (dans le sens des aiguilles d'une
 *  montre, y vers le bas), et déplacée. */
function swung(P: Pt[], deg: number, dx = 0, dy = 0): Pt[] {
  const o = P[4]
  const r = rad(deg)
  return P.map((q) => ({ x: dx + o.x + (q.x - o.x) * Math.cos(r) - (q.y - o.y) * Math.sin(r), y: dy + o.y + (q.x - o.x) * Math.sin(r) + (q.y - o.y) * Math.cos(r) }))
}
/** Tourner la main de la photo pour que ses doigts pointent à `deg` degrés dans l'image. */
const toward = (deg: number) => deg - PHOTO_AT
/** La main de la photo tenue, puis tournée peu à peu (6° par image) de `deg`, puis tenue : toutes les commandes. */
function levering(deg: number, mirror = false) {
  const g = createGestures({ aspect: 1, mirror })
  const at = (d: number) => [swung(PHOTO, d)]
  const n = Math.max(1, Math.round(Math.abs(deg) / 6))
  return play(g, [...repeat(6, () => at(0)), ...repeat(n, (i) => at((deg * (i + 1)) / n)), ...repeat(15, () => at(deg))]).cmds
}
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.03, `${what} : ${a} (attendu ${b})`)

test('gestes : la main en C de la photo est une main en C, pas une main ouverte ; tendue, c’est une main ouverte', () => {
  const c = readHand(PHOTO, 1, false, GESTURE)
  assert.ok(c.crook, `courbée de ${c.curl.toFixed(0)}°`)
  assert.equal(c.aim, null)
  assert.equal(c.three, false)
  assert.equal(c.count, 0)
  const f = readHand(FLAT, 1, false, GESTURE)
  assert.ok(!f.crook && f.extended, `tendue, courbée de ${f.curl.toFixed(0)}°`)
  for (const pose of ['open', 'relaxed', 'fist', 'pinch', 'L', 'L2', 'Ldown', 'three', 'n1', 'n2', 'n4'] as const) {
    assert.ok(!readHand(hand(0.5, 0.5, pose), 1, false, GESTURE).crook, pose)
  }
})

test('gestes : la main en C qui tourne autour du pouce : les doigts vers le haut, rassemblé ; vers le bas, tout éclaté', () => {
  const up = levering(toward(-90))
  assert.deepEqual(starts(up), ['dial'])
  near(last(up, 'dial')!.at, 0, 'vers le haut')
  near(last(levering(toward(90)), 'dial')!.at, 1, 'vers le bas')
  near(last(levering(toward(0)), 'dial')!.at, 0.5, 'à l’horizontale')
  near(last(levering(toward(45)), 'dial')!.at, 0.8, '45° vers le bas (les bouts de course comptés)')
  // L'autre main, ou la caméra en miroir : les doigts vers l'autre côté, pareil.
  near(last(levering(toward(0), true), 'dial')!.at, 0.5, 'en miroir')
  near(last(levering(toward(90), true), 'dial')!.at, 1, 'en miroir, vers le bas')
  assert.ok(!up.some((c) => c.kind === 'aim' || c.kind === 'click' || c.kind === 'pan' || c.kind === 'rotate' || c.kind === 'reset'), 'un autre geste')
})

test('gestes : la main en C, tournée dans un sens ou dans l’autre : les doigts qui descendent éclatent, qui remontent rassemblent', () => {
  // Vers le bas, par le côté du pouce ou par l'autre : tout éclaté ; à l'horizontale, de l'autre côté : à moitié.
  const down = toward(90)
  near(last(levering(down), 'dial')!.at, 1, 'vers le bas, côté pouce')
  near(last(levering(down - 360), 'dial')!.at, 1, 'vers le bas, de l’autre côté')
  near(last(levering(toward(180)), 'dial')!.at, 0.5, 'à l’horizontale, de l’autre côté')
  near(last(levering(down - 360, true), 'dial')!.at, 1, 'vers le bas, de l’autre côté, en miroir')
  // Du haut au bas par l'autre côté, puis remontée : l'éclaté ne fait que monter, puis que descendre.
  const up = toward(-90)
  const { cmds } = play(createGestures({ aspect: 1, mirror: false }), [
    ...repeat(6, () => [PHOTO]),
    ...repeat(8, (i) => [swung(PHOTO, (up * (i + 1)) / 8)]),
    ...repeat(30, (i) => [swung(PHOTO, up - (180 * (i + 1)) / 30)]),
    ...repeat(30, (i) => [swung(PHOTO, up - 180 + (180 * (i + 1)) / 30)]),
  ])
  const ats = cmds.filter((c) => c.kind === 'dial').map((c) => (c as { at: number }).at)
  const peak = ats.indexOf(Math.max(...ats))
  const low = ats.slice(0, peak).lastIndexOf(Math.min(...ats.slice(0, peak)))
  assert.ok(ats[low] < 0.01, `en haut : ${ats[low]}`)
  const rise = ats.slice(low, peak + 1)
  const fall = ats.slice(peak)
  assert.ok(rise.every((a, i) => i === 0 || a >= rise[i - 1] - 1e-9) && fall.every((a, i) => i === 0 || a <= fall[i - 1] + 1e-9), ats.map((a) => a.toFixed(2)).join(' '))
  assert.ok(ats[peak] > 0.99 && ats.at(-1)! < 0.01, `${ats[peak]} → ${ats.at(-1)}`)
})

test('gestes : la main en C qui ne tourne pas (tenue, déplacée) ne fait rien, ne recentre pas ; elle part au-delà de quelques degrés', () => {
  const held = play(createGestures({ aspect: 1, mirror: false }), repeat(40, () => [PHOTO])).cmds
  assert.deepEqual(held, [])
  assert.deepEqual(starts(play(createGestures({ aspect: 1, mirror: false }), repeat(20, (i) => [swung(PHOTO, 0, 0.02 * i, -0.005 * i)])).cmds), [])
  assert.deepEqual(starts(levering(8)), [])
  assert.deepEqual(starts(levering(18)), ['dial'])
})

test('gestes : la main en C qui s’ouvre pour lâcher ne bouge pas l’éclaté', () => {
  const r = toward(0)
  const mix = (k: number) => [swung(PHOTO.map((q, i) => ({ x: q.x + (FLAT[i].x - q.x) * k, y: q.y + (FLAT[i].y - q.y) * k })), r)]
  const { cmds } = play(createGestures({ aspect: 1, mirror: false }), [
    ...repeat(6, () => [PHOTO]),
    ...repeat(10, (i) => [swung(PHOTO, (r * (i + 1)) / 10)]),
    ...repeat(15, () => mix(0)),
    ...repeat(6, (i) => mix((i + 1) / 6)),
    ...repeat(6, () => mix(1)),
  ])
  assert.deepEqual([starts(cmds), ends(cmds)], [['dial'], ['dial']])
  near(last(cmds, 'dial')!.at, 0.5, 'lâché')
})

test('gestes : pouce, index et majeur levés, c’est le L à deux doigts, même la main levée', () => {
  assert.deepEqual(starts(play(createGestures({ aspect: 1, mirror: false }), repeat(8, () => [hand(0.5, 0.5, 'L2')])).cmds), ['aim'])
})

// ── Rien ne part sans le vouloir ──────────────────────────────────────────────────────────────────────────────────────

const fresh = () => createGestures({ aspect: 1, mirror: false })

test('gestes : un poing bref (se gratter, poser la main) ne commence rien ; tenu un instant, il déplace', () => settling(() => {
  const brief = play(fresh(), [...repeat(3, () => [hand(0.5, 0.5, 'open')]), ...repeat(4, () => [hand(0.5, 0.5, 'fist')]), ...repeat(4, () => [hand(0.5, 0.5, 'open')])]).cmds
  assert.deepEqual(starts(brief), [])
  const held = play(fresh(), [...repeat(3, () => [hand(0.5, 0.5, 'open')]), ...repeat(8, () => [hand(0.5, 0.5, 'fist')]), ...repeat(8, (i) => [hand(0.5 + 0.02 * (i + 1), 0.5, 'fist')])]).cmds
  assert.deepEqual(starts(held), ['pan'])
  assert.ok(last(held, 'pan')!.dx > 0.05, `pan ${last(held, 'pan')!.dx}`)
}))

test('gestes : une main qui passe vite, fermée, ne commence rien ; ralentie et tenue, elle déplace', () => settling(() => {
  const by = (i: number) => [hand(0.2 + 0.04 * i, 0.5, 'fist')]
  assert.deepEqual(starts(play(fresh(), repeat(14, by)).cmds), [])
  const { cmds } = play(fresh(), [...repeat(14, by), ...repeat(8, () => by(13)), ...repeat(6, (i) => [hand(0.72 - 0.02 * (i + 1), 0.5, 'fist')])])
  assert.deepEqual(starts(cmds), ['pan'])
  assert.ok(last(cmds, 'pan')!.dx < -0.03, `pan ${last(cmds, 'pan')!.dx}`)
}))

test('gestes : une main coupée par le bord de l’image ne commence rien', () => settling(() => {
  assert.ok(!readHand(hand(0.98, 0.5, 'fist'), 1, false, GESTURE).framed)
  assert.deepEqual(starts(play(fresh(), repeat(20, () => [hand(0.98, 0.5, 'fist')])).cmds), [])
  assert.deepEqual(starts(play(fresh(), repeat(20, () => [hand(0.5, 0.95, 'L')])).cmds), [])
  assert.deepEqual(starts(play(fresh(), repeat(10, () => [hand(0.9, 0.5, 'fist')])).cmds), ['pan'])
}))

test('gestes : la main en C, tenue un instant, tourne toujours ; resserrée (le pouce près de l’index), ce n’en est pas une', () => {
  settling(() => assert.deepEqual(starts(levering(toward(90))), ['dial']))
  const narrow = PHOTO.map((q, i) => (i === 4 ? { x: q.x + (PHOTO[8].x - q.x) * 0.5, y: q.y + (PHOTO[8].y - q.y) * 0.5 } : q))
  const h = readHand(narrow, 1, false, GESTURE)
  assert.ok(h.ratio > GESTURE.pinchOut && h.ratio < GESTURE.crookOpen, `écart ${h.ratio.toFixed(2)}`)
  assert.ok(!h.crook)
})

// ── Pincer : le « OK » ────────────────────────────────────────────────────────────────────────────────────────────────

/** Les mains des deux photos (leurs 21 points, en pixels ; x et y à la même échelle) : le « OK » (pouce contre index, les
 *  trois autres doigts tendus) ; pouce et index qui se touchent, les trois autres repliés dans la paume. */
const OK: Pt[] = [
  [152, 248], [113, 238], [77, 218], [55, 198], [58, 183],
  [100, 157], [75, 133], [52, 150], [60, 170],
  [124, 150], [110, 104], [100, 78], [88, 57],
  [150, 148], [145, 107], [140, 80], [126, 55],
  [174, 158], [180, 128], [184, 100], [184, 78],
].map(([x, y]) => ({ x: x / 316, y: y / 316 }))
const CURLED: Pt[] = [
  [112, 180], [78, 158], [62, 128], [50, 100], [46, 75],
  [98, 95], [85, 68], [68, 58], [50, 60],
  [128, 82], [105, 88], [98, 108], [108, 118],
  [150, 95], [128, 100], [118, 120], [128, 130],
  [158, 105], [142, 112], [132, 128], [130, 133],
].map(([x, y]) => ({ x: x / 256, y: y / 256 }))
const moved = (P: Pt[], dx: number, dy = 0) => P.map((q) => ({ x: q.x + dx, y: q.y + dy }))

test('gestes : pincer, c’est le « OK » (les trois autres doigts tendus) ; les autres repliés, pouce et index qui se touchent ne pincent pas', () => {
  const ok = readHand(OK, 1, false, GESTURE)
  const curled = readHand(CURLED, 1, false, GESTURE)
  assert.ok(ok.ratio < GESTURE.pinchIn && curled.ratio < GESTURE.pinchIn, `écarts ${ok.ratio.toFixed(2)} ${curled.ratio.toFixed(2)}`)
  assert.ok(ok.others >= GESTURE.pinchOpen, `OK : ${ok.others.toFixed(2)}`)
  assert.ok(curled.others < GESTURE.pinchKeep, `repliés : ${curled.others.toFixed(2)}`)
  assert.ok(!curled.fist && !curled.crook && curled.aim === null)
  // Le « OK » qui bouge tourne ; l'autre ne fait rien.
  const turn = play(fresh(), [...repeat(4, () => [OK]), ...repeat(8, (i) => [moved(OK, 0.02 * (i + 1))])]).cmds
  assert.deepEqual(starts(turn), ['rotate'])
  assert.ok(last(turn, 'rotate')!.dx > 0.05)
  assert.deepEqual(play(fresh(), [...repeat(4, () => [CURLED]), ...repeat(8, (i) => [moved(CURLED, 0.02 * (i + 1))])]).cmds, [])
  // Les autres doigts qui se replient en pinçant : la pince lâche.
  const fold = play(fresh(), [...repeat(4, () => [OK]), ...repeat(4, (i) => [moved(OK, 0.02 * (i + 1))]), ...repeat(4, () => [moved(CURLED, 0.05, 0.25)])]).cmds
  assert.deepEqual([starts(fold), ends(fold)], [['rotate'], ['rotate']])
  // Un doigt qui se relâche un peu (entre les deux seuils) ne lâche pas : l'hystérésis.
  const soft = OK.map((q, i) => (i === 20 ? { x: OK[18].x + (q.x - OK[18].x) * 0.1, y: OK[18].y + (q.y - OK[18].y) * 0.1 } : q))
  const s = readHand(soft, 1, false, GESTURE).others
  assert.ok(s < GESTURE.pinchOpen && s >= GESTURE.pinchKeep, `relâché : ${s.toFixed(2)}`)
  const held = play(fresh(), [...repeat(4, () => [OK]), ...repeat(4, (i) => [moved(OK, 0.02 * (i + 1))]), ...repeat(4, (i) => [moved(soft, 0.08 + 0.02 * (i + 1))])]).cmds
  assert.deepEqual([starts(held), ends(held)], [['rotate'], []])
})

// ── Éclater à deux mains : revenues, rassemblé ──────────────────────────────────────────────────────────────────────

/** L'éclaté que la vue montre (comme hands-drive : chaque éclaté part de là où l'éclaté était, ses écarts × 1,25). */
function exploded(cmds: GestureCmd[]) {
  let e = 0
  let e0 = 0
  for (const c of cmds) {
    if (c.kind === 'start' && c.mode === 'explode') e0 = e
    if (c.kind === 'explode') e = Math.max(0, Math.min(1, e0 + c.ds * 1.25))
  }
  return e
}

test('gestes : deux mains écartées vite, arrêtées pour regarder, resserrées lentement à leur écart de départ : rassemblé', () => {
  // En bas de l'image, comme quand on les ramène.
  const at = (s: number) => [hand(0.5 - s / 2, 0.85, 'open'), hand(0.5 + s / 2, 0.85, 'open')]
  const out = [...repeat(4, () => at(0.3)), ...repeat(5, (i) => at(0.3 + 0.06 * (i + 1)))]
  const opened = exploded(play(fresh(), [...out, ...repeat(10, () => at(0.6))]).cmds)
  assert.ok(opened > 0.3, `éclaté ${opened}`)
  const { cmds } = play(fresh(), [...out, ...repeat(10, () => at(0.6)), ...repeat(60, (i) => at(0.6 - 0.005 * (i + 1)))])
  assert.ok(starts(cmds).filter((m) => m === 'explode').length >= 2, starts(cmds).join(' '))
  assert.ok(exploded(cmds) < 0.02, `resserrées : ${exploded(cmds)}`)
  // À mi-chemin, à peu près à moitié.
  const half = exploded(play(fresh(), [...out, ...repeat(10, () => at(0.6)), ...repeat(30, (i) => at(0.6 - 0.005 * (i + 1)))]).cmds)
  assert.ok(Math.abs(half - opened / 2) < 0.06, `à mi-chemin : ${half} (éclaté ${opened})`)
  // Écartées de nouveau, plus loin : l'éclaté repart de là, et va plus loin.
  const again = exploded(play(fresh(), [...out, ...repeat(10, () => at(0.6)), ...repeat(60, (i) => at(0.6 - 0.005 * (i + 1))), ...repeat(8, (i) => at(0.3 + 0.05 * (i + 1)))]).cmds)
  assert.ok(again > opened, `de nouveau : ${again}`)
})
