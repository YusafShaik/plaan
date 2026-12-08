import { createContext } from 'react'
import type { Organization, User, LoginPayload } from '../types/auth'
import type { OrgConfig } from '../types/config'

export interface AuthContextType {
  user: User | null
  organization: Organization | null
  orgConfig: OrgConfig | null
  refreshOrgConfig: () => Promise<void>
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (credentials: LoginPayload) => Promise<void>
  logout: () => void
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined)
