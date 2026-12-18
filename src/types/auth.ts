export interface ApiResponse<T> {
  success: boolean
  message: string
  data: T
  timestamp: string
}

export interface User {
  id: number
  email: string
  fullName: string
  role: string
  organizationId: number
  orgRoleId?: number | null
  orgRoleName?: string | null
  allowedModules?: string[] | null
  mfaEnabled?: boolean
}

export interface Organization {
  id: number
  name: string
  slug: string
  baseCurrency?: string
  country?: string
}

export interface AuthResponse {
  accessToken: string | null
  refreshToken?: string | null
  tokenType: string
  expiresIn: number
  mfaRequired?: boolean
  user: User
  organization: Organization
}

export interface LoginPayload {
  email: string
  password: string
  totpCode?: string
}

export interface SignupPayload {
  organizationName: string
  fullName: string
  email: string
  password: string
  country?: string
  baseCurrency?: string
}

export interface ForgotPasswordResponse {
  accepted: boolean
  message: string
  devResetToken?: string | null
}

export interface MfaEnrollmentResponse {
  secret: string
  otpauthUri: string
  mfaEnabled: boolean
}

export interface SubscriptionPlanSummary {
  code: string
  name: string
  maxUsers: number
  maxWarehouses: number
  monthlyPriceInr: number
  featuresSummary: string | null
}

export interface OrgSubscription {
  planCode: string
  planName: string
  subscriptionStatus: string
  maxUsers: number
  usedUsers: number
  maxWarehouses: number
  usedWarehouses: number
  trialEndsAt: string | null
  availablePlans: SubscriptionPlanSummary[]
}
