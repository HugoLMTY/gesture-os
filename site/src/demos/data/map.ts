/** Geometry of the made-up harbour town behind the windows, in a 1440 × 810 box. */
export const blocks = Array.from({ length: 20 * 12 }, (_, i) => {
  const col = i % 20
  const row = Math.floor(i / 20)
  return { x: col * 76 - 20 + (row % 3) * 9, y: row * 72 - 14, w: 52 + ((i * 7) % 4) * 4, h: 46 + ((i * 5) % 3) * 6 }
}).filter((_, i) => i % 7 !== 3)

export const water = [
  'M1440 470 C1290 455 1220 540 1100 560 C990 578 940 520 850 560 C760 600 790 690 700 720 C610 750 540 730 480 810 L1440 810 Z',
  'M520 0 C540 90 470 150 520 230 C575 320 700 300 730 390 C755 465 830 500 850 560 L905 548 C890 480 820 440 795 372 C762 275 630 290 585 210 C550 148 610 90 590 0 Z',
]

export const parks = [
  'M90 120 C170 80 300 100 330 170 C355 240 270 300 180 290 C90 280 40 170 90 120 Z',
  'M920 110 C1010 70 1120 110 1130 190 C1138 260 1040 290 970 260 C900 232 860 140 920 110 Z',
  'M330 520 C420 480 520 520 510 600 C500 670 400 690 340 650 C285 610 280 545 330 520 Z',
]

export const avenues = [
  'M-20 410 C200 380 330 420 520 390 S900 330 1100 360 S1350 320 1460 300',
  'M260 -20 C270 160 380 260 390 390 S330 640 300 830',
  'M1180 -20 C1150 150 1060 260 1080 360 S1180 470 1200 560',
]

export const streets = [
  'M-20 230 L520 190 L760 215 L1460 130',
  'M-20 600 L330 560 L620 610 L840 530 L1010 470 L1460 420',
  'M90 -20 L140 830',
  'M660 -20 L620 210 L640 390 L560 830',
  'M900 -20 L945 360 L920 500',
  'M1330 -20 L1300 500',
]

/** The route of the relay, from the start to the finish. */
export const route = 'M360 258 C385 290 392 340 390 390 C460 402 560 385 660 374 C780 355 880 335 990 352 C1040 358 1075 340 1080 300'

export const places = [
  { x: 215, y: 300, en: 'Linden Park', fr: 'Parc des Tilleuls' },
  { x: 1025, y: 178, en: 'Observatory Hill', fr: 'Butte de l’Observatoire' },
  { x: 415, y: 590, en: 'Orchard Gardens', fr: 'Jardins du Verger' },
  { x: 1090, y: 700, en: 'North Harbour', fr: 'Port du Nord' },
  { x: 690, y: 255, en: 'Aube River', fr: 'Rivière Aube' },
  { x: 640, y: 450, en: 'Old Market', fr: 'Vieux Marché' },
]

export const pins = [
  { x: 360, y: 258, mark: 'A' },
  { x: 660, y: 374, mark: 'B' },
  { x: 1080, y: 300, mark: 'C' },
]

export const teams = [
  { x: 520, y: 390, tone: 'var(--chart-4)' },
  { x: 432, y: 398, tone: 'var(--destructive)' },
]
