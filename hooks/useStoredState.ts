import { useState, useEffect } from 'react'

export default function useStoredState(key: string, defaultValue, options: { sync?: boolean } = {}) {
  /*
    An alternative to useState that remembers the value for next time using localStorage.
    With `sync`, every mounted user of the same key follows changes made by the others, in this tab
    and in other tabs.
  */

  const [val, setVal] = useState(defaultValue)

  const extSetVal = (v) => {
    setVal(v)
    localStorage.setItem(key, JSON.stringify(v))
    if (options.sync) {
      window.dispatchEvent(new CustomEvent('storedstate', { detail: { key, value: v } }))
    }
  }

  useEffect(() => {
    const storedValue = JSON.parse(localStorage.getItem(key))
    const v = storedValue !== null ? storedValue : defaultValue
    setVal(v)

    if (!options.sync) return
    const onLocal = (e: CustomEvent) => {
      if (e.detail.key === key) setVal(e.detail.value)
    }
    const onOtherTab = (e: StorageEvent) => {
      if (e.key === key) setVal(e.newValue !== null ? JSON.parse(e.newValue) : defaultValue)
    }
    window.addEventListener('storedstate', onLocal)
    window.addEventListener('storage', onOtherTab)
    return () => {
      window.removeEventListener('storedstate', onLocal)
      window.removeEventListener('storage', onOtherTab)
    }
  }, [])

  return [val, extSetVal]
}
