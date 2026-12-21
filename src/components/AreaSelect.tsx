import { allAreas, citiesOf } from '../lib/areas'
import { useStore } from '../storeContext'

export function AreaSelect({ value, onChange, name }: { value?: string; onChange?(v: string | undefined): void; name?: string }) {
  const { data } = useStore()
  return (
    <select name={name} value={onChange ? (value ?? '') : undefined} defaultValue={onChange ? undefined : (value ?? '')}
      onChange={onChange && ((e) => onChange(e.target.value || undefined))}>
      <option value="">— Pilih daerah —</option>
      {citiesOf(allAreas(data)).map(([city, list]) => (
        <optgroup key={city} label={city}>
          {list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </optgroup>
      ))}
    </select>
  )
}
