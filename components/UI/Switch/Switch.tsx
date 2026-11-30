import { MdCheck, MdClose } from 'react-icons/md'

import styles from './Switch.module.scss'

const Switch = ({ on, onClick, labelOn, labelOff, title, ariaLabel, ariaLabelledby }) => {
  const onKeyDown = (e) => {
    if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault()
      onClick(e)
    }
  }
  return (
    <div
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={styles.wrapper}
      title={title}
      role="switch"
      aria-checked={!!on}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledby}
      tabIndex={0}
    >
      <div className={`${styles.toggle} ${on ? styles.on : ''}`} />
      <div className={`${styles.label} ${!on ? styles.sel : ''}`}>{labelOff}</div>
      <div className={`${styles.label} ${on ? styles.sel : ''}`}>{labelOn}</div>
    </div>
  )
}

Switch.defaultProps = {
  labelOn: <MdCheck />,
  labelOff: <MdClose />,
  title: null,
  ariaLabel: undefined,
  ariaLabelledby: undefined,
}

export default Switch
