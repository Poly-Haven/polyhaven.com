// Shares its styles with Switch, so that the two always look the same.
import styles from '../Switch/Switch.module.scss'

interface Option<T extends string> {
  value: T
  /** What's drawn on the switch, usually an icon. */
  label: React.ReactNode
  /** Says in words what the option does, for the tooltip and screen readers. */
  name: string
}

interface Props<T extends string> {
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
}

/** A Switch with any number of options. Each click moves on to the next one, and back to the first after the last. */
const MultiSwitch = <T extends string>({ options, value, onChange }: Props<T>) => {
  const index = options.findIndex((o) => o.value === value)
  const next = () => onChange(options[(index + 1) % options.length].value)

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault()
      next()
    }
  }

  return (
    <div
      onClick={next}
      onKeyDown={onKeyDown}
      className={styles.wrapper}
      title={options[index].name}
      role="button"
      aria-label={options[index].name}
      tabIndex={0}
    >
      <div
        className={styles.toggle}
        style={{
          left: `${(index / options.length) * 100}%`,
          right: `${((options.length - 1 - index) / options.length) * 100}%`,
        }}
      />
      {options.map((o, i) => (
        <div key={o.value} className={`${styles.label} ${i === index ? styles.sel : ''}`}>
          {o.label}
        </div>
      ))}
    </div>
  )
}

export default MultiSwitch
