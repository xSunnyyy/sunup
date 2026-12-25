import { useApp } from '../app'
import { MKT } from '../logic/market'
import { clearSamples } from '../store'

export function Status() {
  const { b, toast } = useApp(), next = +b.T.slice(0, 4) + 1
  const stale = b.T.slice(5, 7) === '12' && !Object.keys(MKT).some((d) => d.startsWith(`${next}`))
  const clear = () => {
    const back = clearSamples()
    toast(back ? 'Examples cleared' : 'Not saved. This browser’s storage is full or blocked.', back ?? undefined)
  }
  return (
    <div id="stat" role="status">
      <span>Saving on this device only.</span>
      {stale && <span>Market dates need updating for next year.</span>}
      {b.sample && <span>Showing examples. <button className="lk" onClick={clear}>Clear them</button></span>}
    </div>
  )
}
