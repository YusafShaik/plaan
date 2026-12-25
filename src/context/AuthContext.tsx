import { useState, useEffect, useCallback, type ReactNode } from "react";
import type { Organization, User, LoginPayload, SignupPayload, AuthResponse } from "../types/auth";
import type { OrgConfig } from "../types/config";
import { authService } from "../services/authService";
import { orgConfigService } from "../services/orgConfigService";
import { clearKioskQueue } from "../lib/kioskOfflineQueue";
import { AuthContext } from "./authContextDef";

function safeParseJson<T>(key: string): T | null {
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : null;
  } catch {
    localStorage.removeItem(key);
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => safeParseJson<User>("plaan_user"));
  const [organization, setOrganization] = useState<Organization | null>(() =>
    safeParseJson<Organization>("plaan_org"),
  );
  const [orgConfig, setOrgConfig] = useState<OrgConfig | null>(() =>
    safeParseJson<OrgConfig>("plaan_org_config"),
  );
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem("plaan_token"),
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const refreshOrgConfig = useCallback(async () => {
    if (!token || user?.role === "ROLE_PLATFORM_ADMIN") return;
    try {
      const cfg = await orgConfigService.getOwnConfig();
      setOrgConfig(cfg);
      localStorage.setItem("plaan_org_config", JSON.stringify(cfg));
    } catch {
      // Keep cached config if offline/transient failure
    }
  }, [token, user?.role]);

  const refreshCurrentUser = useCallback(async () => {
    if (!token) return;
    try {
      const freshUser = await authService.getCurrentUser();
      setUser(freshUser);
      localStorage.setItem("plaan_user", JSON.stringify(freshUser));
    } catch {
      // Ignore transient refresh failure
    }
  }, [token]);

  useEffect(() => {
    if (!token || user?.role === "ROLE_PLATFORM_ADMIN") return;
    let active = true;
    Promise.all([orgConfigService.getOwnConfig(), authService.getCurrentUser()])
      .then(([cfg, freshUser]) => {
        if (!active) return;
        setOrgConfig(cfg);
        setUser(freshUser);
        localStorage.setItem("plaan_org_config", JSON.stringify(cfg));
        localStorage.setItem("plaan_user", JSON.stringify(freshUser));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, user?.role]);

  useEffect(() => {
    const handleAuthExpired = () => {
      setToken(null);
      setUser(null);
      setOrganization(null);
      setOrgConfig(null);
    };

    window.addEventListener("plaan_auth_expired", handleAuthExpired);
    return () => {
      window.removeEventListener("plaan_auth_expired", handleAuthExpired);
    };
  }, []);

  const persistSession = async (response: AuthResponse) => {
    if (!response.accessToken) return;
    setToken(response.accessToken);
    setUser(response.user);
    setOrganization(response.organization);

    localStorage.setItem("plaan_token", response.accessToken);
    if (response.refreshToken) {
      localStorage.setItem("plaan_refresh_token", response.refreshToken);
    }
    localStorage.setItem("plaan_user", JSON.stringify(response.user));
    localStorage.setItem("plaan_org", JSON.stringify(response.organization));

    if (response.user.role !== "ROLE_PLATFORM_ADMIN") {
      try {
        const cfg = await orgConfigService.getOwnConfig();
        setOrgConfig(cfg);
        localStorage.setItem("plaan_org_config", JSON.stringify(cfg));
      } catch {
        // Optional fallback
      }
    }
  };

  const login = async (credentials: LoginPayload): Promise<AuthResponse> => {
    setIsLoading(true);
    try {
      const response = await authService.login(credentials);
      if (response.mfaRequired || !response.accessToken) {
        return response;
      }
      await persistSession(response);
      return response;
    } finally {
      setIsLoading(false);
    }
  };

  const signup = async (payload: SignupPayload): Promise<void> => {
    setIsLoading(true);
    try {
      const response = await authService.signup(payload);
      await persistSession(response);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    const rt = localStorage.getItem("plaan_refresh_token");
    if (rt) {
      void authService.logout(rt).catch(() => {});
    }
    setToken(null);
    setUser(null);
    setOrganization(null);
    setOrgConfig(null);
    localStorage.removeItem("plaan_token");
    localStorage.removeItem("plaan_refresh_token");
    localStorage.removeItem("plaan_user");
    localStorage.removeItem("plaan_org");
    localStorage.removeItem("plaan_org_config");
    clearKioskQueue();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        organization,
        orgConfig,
        refreshOrgConfig,
        refreshCurrentUser,
        token,
        isAuthenticated: !!token,
        isLoading,
        login,
        signup,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
