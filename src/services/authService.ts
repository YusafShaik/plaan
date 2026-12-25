import { apiClient } from '../lib/api'
import type {
  AuthResponse,
  ForgotPasswordResponse,
  LoginPayload,
  MfaEnrollmentResponse,
  OrgSubscription,
  SignupPayload,
  User,
} from '../types/auth'

export const authService = {
  login: async (credentials: LoginPayload): Promise<AuthResponse> => {
    return apiClient<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    })
  },

  refresh: async (refreshToken: string): Promise<AuthResponse> => {
    return apiClient<AuthResponse>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    })
  },

  logout: async (refreshToken?: string | null): Promise<void> => {
    return apiClient<void>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    })
  },

  forgotPassword: async (email: string): Promise<ForgotPasswordResponse> => {
    return apiClient<ForgotPasswordResponse>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  resetPassword: async (token: string, newPassword: string): Promise<void> => {
    return apiClient<void>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    })
  },

  signup: async (payload: SignupPayload): Promise<AuthResponse> => {
    return apiClient<AuthResponse>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  enrollMfa: async (): Promise<MfaEnrollmentResponse> => {
    return apiClient<MfaEnrollmentResponse>('/auth/mfa/enroll', { method: 'POST' })
  },

  confirmMfa: async (secret: string, totpCode: string): Promise<MfaEnrollmentResponse> => {
    return apiClient<MfaEnrollmentResponse>('/auth/mfa/confirm', {
      method: 'POST',
      body: JSON.stringify({ secret, totpCode }),
    })
  },

  disableMfa: async (payload?: { currentPassword?: string; totpCode?: string }): Promise<void> => {
    return apiClient<void>('/auth/mfa/disable', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    })
  },

  getCurrentUser: async (): Promise<User> => {
    return apiClient<User>('/auth/me')
  },

  getSubscription: async (): Promise<OrgSubscription> => {
    return apiClient<OrgSubscription>('/org/subscription')
  },

  changePlan: async (planCode: string): Promise<OrgSubscription> => {
    return apiClient<OrgSubscription>('/org/subscription', {
      method: 'PUT',
      body: JSON.stringify({ planCode }),
    })
  },
}
