import React, { createContext, useContext, useState, useEffect } from 'react'
import { useUser } from '@auth0/nextjs-auth0/client'
import { getPatronInfo } from 'utils/patronInfo'
import { getPatreonId, NOT_LINKED } from 'utils/patreonId'

interface PatronInfo {
  error?: string
  status?: string
  display_name?: string
  name?: string
  yearly_pledge?: boolean
  cents?: number
  rewards?: string[]
  [key: string]: any
}

interface UserPatronContextType {
  user: any
  isLoading: boolean
  uuid: string | null
  patron: PatronInfo
  earlyAccess: boolean
  spendSponsorToken: (assetID: string) => void
}

const UserPatronContext = createContext<UserPatronContextType | undefined>(undefined)

export const UserPatronProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useUser()
  const uuid = getPatreonId(user)
  const [patron, setPatron] = useState<PatronInfo>({})
  const [earlyAccess, setEarlyAccess] = useState(false)

  useEffect(() => {
    if (uuid) {
      getPatronInfo(uuid).then((resdata) => {
        setPatron(resdata)
        const hasEarlyAccess = resdata && resdata['rewards'] && resdata['rewards'].includes('Early Access')
        if (hasEarlyAccess) {
          localStorage.setItem('ea_validity', Date.now().toString())
          setEarlyAccess(true)
        } else {
          setEarlyAccess(false)
        }
      })
    } else {
      if (user) {
        setPatron({ ...NOT_LINKED, login: user.sub })
        setEarlyAccess(false)
      } else {
        // Check localStorage for persistent early access when no user (valid in last month, but not newer than tomorrow)
        if (typeof window !== 'undefined' && localStorage) {
          const msPerDay = 1000 * 60 * 60 * 24
          const earlyAccessValidity = JSON.parse(localStorage.getItem('ea_validity'))
          const isValid =
            earlyAccessValidity &&
            earlyAccessValidity > Date.now() - msPerDay * 30 &&
            earlyAccessValidity < Date.now() + msPerDay
          setEarlyAccess(isValid)
        }
      }
    }
  }, [user, uuid])

  // Patron info is only fetched on page load, so a token spent since then has to be marked as spent here too.
  const spendSponsorToken = (assetID: string) => {
    setPatron((current) => {
      const tokens = current.sponsor_tokens || {}
      const unspent = Object.keys(tokens).find((t) => !tokens[t])
      return unspent ? { ...current, sponsor_tokens: { ...tokens, [unspent]: assetID } } : current
    })
  }

  const value = {
    user,
    isLoading,
    uuid,
    patron,
    earlyAccess,
    spendSponsorToken,
  }

  return <UserPatronContext.Provider value={value}>{children}</UserPatronContext.Provider>
}

export const useUserPatron = () => {
  const context = useContext(UserPatronContext)
  if (context === undefined) {
    throw new Error('useUserPatron must be used within a UserPatronProvider')
  }
  return context
}
