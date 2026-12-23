import { useEffect, useRef, useState } from 'preact/hooks'

interface NumberFieldProps {
  label: string
  value: number | null
  placeholder?: string
  /** Receives the raw text, so the simulation can refuse anything that is not a whole number. */
  commit(text: string): boolean
  allowEmpty?: boolean
  width?: number
}
/** Saves on Enter or when leaving the field. A refused value goes back to the last good one. */
export function NumberField({ label, value, placeholder, commit, allowEmpty, width = 64 }: NumberFieldProps) {
  const shown = value === null ? '' : String(value)
  const [text, setText] = useState(shown)
  const editing = useRef(false)
  useEffect(() => { if (!editing.current) setText(shown) }, [shown])
  const finish = () => {
    if (!editing.current) return
    editing.current = false
    if (text.trim() === shown) { setText(shown); return }
    if ((text.trim() === '' && !allowEmpty) || !commit(text.trim())) { if (text.trim() === '') commit(''); setText(shown) }
  }
  return (
    <input class="num" aria-label={label} inputMode="numeric" style={{ width: `${width}px` }} value={text} placeholder={placeholder}
      onFocus={e => { editing.current = true; e.currentTarget.select() }}
      onInput={e => { editing.current = true; setText(e.currentTarget.value) }}
      onBlur={finish}
      onKeyDown={e => {
        if (e.key === 'Enter') { finish(); e.currentTarget.blur() }
        if (e.key === 'Escape') { editing.current = false; setText(shown); e.currentTarget.blur() }
      }} />
  )
}

/** A number the player is about to use, such as a bid. */
export function Draft({ label, value, set, enter, width = 76, placeholder }: { placeholder?: string; label: string; value: string; set(v: string): void; enter?(): void; width?: number }) {
  return <input class="num" aria-label={label} inputMode="numeric" placeholder={placeholder} style={{ width: `${width}px` }} value={value} onFocus={e => e.currentTarget.select()} onInput={e => set(e.currentTarget.value)} onKeyDown={e => { if (e.key === "Enter" && enter) { enter(); e.currentTarget.blur() } }} />
}
