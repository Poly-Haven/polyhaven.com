import { createContext, useContext } from 'react'

import type { AuthorNames } from 'utils/authorNames'

// Populated from pageProps by _app, for the pages whose getStaticProps fetched it.
const AuthorNamesContext = createContext<AuthorNames>({})

export const AuthorNamesProvider: React.FC<{ names?: AuthorNames; children: React.ReactNode }> = ({ names, children }) => (
  <AuthorNamesContext.Provider value={names || {}}>{children}</AuthorNamesContext.Provider>
)

/** What an author is called now, for a name that is written out in our code. */
export const useAuthorName = () => {
  const names = useContext(AuthorNamesContext)
  return (name: string) => names[name] ?? name
}
