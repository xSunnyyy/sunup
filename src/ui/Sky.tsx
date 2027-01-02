/** The hills behind the sentence. The sun crosses them with the day: up at 6, down at 8, and then it is the moon. */
export function Sky({ N }: { N: number }) {
  const day = N >= 6 && N < 20, t = day ? (N - 6) / 14 : ((N + 4) % 24) / 10
  const x = 150 + t * 400, y = 190 - Math.sin(Math.PI * t) * 135
  return (
    <svg id="scene" viewBox="0 0 640 260" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <circle className={day ? 'sun' : 'moon'} cx={x} cy={y} r={day ? 34 : 24} />
      <path className="h1" d="M0 260C90 250 130 150 215 148S340 205 400 176 520 92 640 128V260Z" />
      <path className="h2" d="M60 260C170 250 230 196 320 200S450 232 520 198 600 168 640 172V260Z" />
      <path className="h3" d="M180 260C280 254 360 226 450 234S580 232 640 214V260Z" />
    </svg>
  )
}
