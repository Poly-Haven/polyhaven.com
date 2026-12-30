import styles from './Avatar.module.scss'
import { placeholderAvatar } from 'utils/placeholderAvatar'
import { useSiteImg } from 'contexts/ImageVersionsContext'

// `avatar` is the field of an author in the api: the address of their picture, or an empty string if they have none.
// Without it we use the copy by name.
const Avatar = ({ id, size, avatar, alt = id }: { id: string; size: number; avatar?: string; alt?: string }) => {
  const siteImg = useSiteImg()
  const own = avatar ? `${avatar}?width=${size}&quality=95&format=jpeg` : placeholderAvatar(id, size)
  return (
    <img
      src={avatar === undefined ? siteImg(`people/${id}.jpg`, { width: size, quality: 95 }) : own}
      width={size}
      height={size}
      alt={alt}
      onError={(e) => {
        const target = e.target as HTMLImageElement
        // Once only: if the placeholder fails too (offline, or a blocker), setting it again would
        // retry forever - thousands of requests a second.
        target.onerror = null
        target.src = placeholderAvatar(id, size)
      }}
      className={styles.avatar}
    />
  )
}

export default Avatar
