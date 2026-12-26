import { bubbleOf, normalize, orbit, polarOf, sub, twoFingerPose, pickPlane, zoomAbout, type ViewPose } from 'gesture-os/view'
// ---8<---
const pose: ViewPose = { pos: [0, 10, 10], target: [0, 0, 0] }

// a quarter turn about the target, for a button
const turned = orbit(pose, pose.target, Math.PI / 2, 0)

// the tilt is kept between the bounds
const flat = orbit(pose, pose.target, 0, 10, { maxPolar: Math.PI / 2 })
polarOf(flat)                                           // 1.5707…

// one zoom step toward a point, which stays where it is on screen
const [pos, target] = zoomAbout(pose.pos, pose.target, [2, 0, 0], -25)

// two points of the scene held at a and b are now under ha and hb
const plane = pickPlane(normalize(sub(pose.target, pose.pos)), [0, 0, 0])
const next = twoFingerPose(pose, { a: [-1, 0, 0], b: [1, 0, 0] }, { ha: [-2, 0, 0], hb: [2, 0, 0] }, plane)
next?.pos                                               // [0, 5, 5]: fingers twice as far apart, twice as close

// a sphere around what is shown
const bubble = bubbleOf([{ min: [-1, 0, -1], max: [1, 2, 1] }], { grow: 1, pad: 0 })
bubble?.c                                               // [0, 1, 0]
