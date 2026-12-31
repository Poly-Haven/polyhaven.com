import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'

import CountryFlag from 'components/UI/Icons/CountryFlag'
import { useAuthorName } from 'contexts/AuthorNamesContext'
import { useSiteImg } from 'contexts/ImageVersionsContext'
import { placeholderAvatar } from 'utils/placeholderAvatar'

import styles from './Avatar.module.scss'

const Staff = ({ id: writtenId, name: writtenName, role, country, link = null, mode }) => {
  const siteImg = useSiteImg()
  const authorName = useAuthorName()
  const id = authorName(writtenId)
  const name = authorName(writtenName)
  const size = 150
  const img = useRef<HTMLImageElement>(null)
  const [missing, setMissing] = useState(false)
  // This is in the page's HTML, so it can have failed to load before React was there to hear about it.
  useEffect(() => {
    if (img.current?.complete && !img.current.naturalWidth) setMissing(true)
  }, [])

  return (
    <div className={styles.staffAvatar}>
      <Link href={link || `/all?a=${id}`} target="_blank" rel={link ? 'noopener noreferrer' : undefined}>
        <img
          ref={img}
          src={missing ? placeholderAvatar(name, size) : siteImg(`people/${id}.jpg`, { width: size, quality: 95 })}
          onError={() => setMissing(true)}
          width={size}
          height={size}
          alt={name}
        />
      </Link>
      <div className={`${styles.staffInfo} ${mode === 'compact' ? styles.staffInfoCompact : null}`}>
        <span lang="en" dir="ltr">
          <CountryFlag code={country} />
          <strong>{name}</strong>
        </span>
        <br />
        <em>{role}</em>
      </div>
    </div>
  )
}

export default Staff
