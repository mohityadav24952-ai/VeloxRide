import { createContext, useContext } from 'react'

// { account, setAccount, logout } of the signed-in rider or captain
export const SessionContext = createContext(null)
export const useSession = () => useContext(SessionContext)
