/** A ridge: a line of peaks, rough in the same way every time. `k` picks the ridge, `tall` how high it stands. */
function ridge(k: number, base: number, tall: number) {
  const noise = (i: number, s: number) => { const v = Math.sin(i * 127.1 + s * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v) }
  const at = (x: number) => {
    let y = 0, size = 1, step = 400
    for (let o = 0; o < 6; o++) { const i = Math.floor(x / step), t = x / step - i; y += size * (noise(i, o) * (1 - t) + noise(i + 1, o) * t); size *= 0.48; step /= 2.1 }
    return base - (y / 1.9) * tall
  }
  return `M0 900${Array.from({ length: 136 }, (_, i) => `L${i * 12} ${at(i * 12).toFixed(1)}`).join('')}L1600 900Z`
}
const RIDGES: [number, number, number][] = [[3, 640, 560], [8, 720, 470], [14, 800, 380], [21, 900, 300]]
const paths = RIDGES.map((r) => ridge(...r))

/** Mountains in the mist, behind the home page. */
export const Scene = () => (
  <svg id="scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <radialGradient id="glow" cx=".72" cy=".16" r=".55"><stop offset="0" className="lit" /><stop offset="1" className="lit off" /></radialGradient>
      {paths.map((_, i) => <linearGradient key={i} id={'mist' + i} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className={'r' + i} /><stop offset="1" className={'m' + i} /></linearGradient>)}
    </defs>
    <rect width="1600" height="900" fill="url(#glow)" />
    {paths.map((d, i) => <path key={i} d={d} fill={`url(#mist${i})`} />)}
  </svg>
)
