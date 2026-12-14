// Shared types of gesture-os/hands. Pure declarations, no runtime code, no DOM.

/** A landmark in normalised image coordinates (0..1, origin top left); `z` is the depth relative to the wrist, same scale as x. */
export interface Landmark { x: number; y: number; z?: number }
/** The user's own hand, after the camera mirror is accounted for. `null`: the source does not know. */
export type Handedness = 'left' | 'right'
/** `hand` = the main hand, `offhand` = the other one, `hands` = both. Roles never say left or right. */
export type Role = 'hand' | 'offhand' | 'hands'
export type HandRole = Exclude<Role, 'hands'>
export type Dominant = 'auto' | 'left' | 'right' | 'nearest'

/** Shared poses, read from the 21 landmarks by one classifier (`classifyHand`), the same for every source. */
export type HandPose = 'open' | 'fist' | 'pinch' | 'L' | 'point' | 'thumbup' | 'victory' | 'other'

/** One tracked hand: MediaPipe order, 0 wrist, 1-4 thumb, 5-8 index, 9-12 middle, 13-16 ring, 17-20 little. */
export interface Hand {
  points: Landmark[]
  /** The user's actual hand (left / right), corrected for the camera by the source; null when unknown. */
  handedness: Handedness | null
  /** Distance of the wrist from the sensor in metres, when it is known (an iPhone's LiDAR). */
  depth?: number | null
  /** Detector confidence of the hand or of its handedness, 0..1. */
  score?: number
  /** Per-point confidence, 0..1, when the source gives it (Vision). */
  confidence?: number[]
  /** A gesture label from MediaPipe's GestureRecognizer (`Open_Palm`, `Closed_Fist`…), only when that option is on. */
  category?: { name: string; score: number }
}

/** What every source produces and `hands.push` takes: the same path for MediaPipe, an MJPEG stream and points received from the network. */
export interface HandFrame {
  /** ms, increasing (the source's clock; the recognizers only use differences). */
  t: number
  /** Width / height of the image the points come from. */
  aspect: number
  /** The camera faces the person, so x is flipped to make the user's right the larger x (default true). */
  mirror?: boolean
  hands: Hand[]
  /** A free label of the source (`camera`, `mjpeg`, `network`, `phone`…). */
  source?: string
}

/** The summary of one hand, computed by GestureOS from its landmarks (HomeSku's `HandSample`, per hand). */
export interface HandSummary {
  /** Palm centre, 0..1, already mirrored when the frame says so: x grows to the user's right, y grows down. */
  x: number
  y: number
  /** Wrist to middle knuckle, as a fraction of the image height (x corrected by the aspect). */
  size: number
  pose: HandPose
  /** Confidence of `pose`, 0..1. */
  score: number
  /** Thumb tip to index tip over `size`. */
  pinch: number
  /** The index finger is not folded (otherwise a fist brings the thumb close to the index and is not a pinch). */
  indexOut: boolean
  handedness: Handedness | null
  depth: number | null
}

/** A second hand in a `HandSample`. */
export interface HandPoint { x: number; y: number; size: number; pose: HandPose; score: number; pinch: number }

/** HomeSku's per-frame sample: one main hand and, when seen, the other. The wall recognizer reads it. */
export interface HandSample {
  t: number
  /** A hand is seen; otherwise the other fields are ignored. */
  hand: boolean
  x: number
  y: number
  size: number
  pose: HandPose
  score: number
  pinch: number
  indexOut?: boolean
  other?: HandPoint
  /** Width / height of the image behind x and y when it is not the reader's own (an iPhone in portrait: 0.75). */
  aspect?: number
}
