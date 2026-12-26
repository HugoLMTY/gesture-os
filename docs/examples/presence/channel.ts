import type { PlaceCanvas } from 'gesture-os/presence'
declare const bench: PlaceCanvas
declare function drawTrial(speed: number | undefined): void
declare function play(): void
// ---8<---
const trial = bench.channel<{ speed: number }>('trial')      // lives only among those who show the bench
trial.on('state', ({ state }) => drawTrial(state.speed))
trial.on('cmd', ({ type }) => { if (type === 'play') play() })

export const setSpeed = (speed: number) => trial.set({ speed })   // merged per key, at most 10 times a second
export const start = () => trial.send('play')                     // a command: delivered, never kept
