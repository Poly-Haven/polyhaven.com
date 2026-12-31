import { apiFetch } from 'utils/apiFetch'

// The staff are written out in Home, AboutContact and Slider. When one of them changes their name, admin changes it on
// their assets and leaves the old one in `formerly` of the author, so that nobody has to change it here too. That is
// only done for the names listed in admin's utils/authorRename/deps.ts: add new staff there as well.

/** The name in our code -> the name now. Empty as long as they are the same. */
export type AuthorNames = Record<string, string>

const apiBase = process.env.NEXT_PUBLIC_API_URL || 'https://api.polyhaven.com'

/** Throws when the api doesn't answer, because on revalidation that keeps the last good page in place. */
export const getAuthorNames = async (): Promise<AuthorNames> => {
  const response = await apiFetch(`${apiBase}/authors`)
  if (!response.ok) throw new Error(`HTTP error! (${response.url}) Status: ${response.status}`)
  const authors: Record<string, { formerly?: string[] }> = await response.json()
  return Object.fromEntries(
    Object.entries(authors).flatMap(([name, { formerly = [] }]) =>
      formerly.filter((old) => old !== name).map((old) => [old, name])
    )
  )
}
