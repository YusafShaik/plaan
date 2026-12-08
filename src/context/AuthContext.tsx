import { useState, useEffect, useCallback, type ReactNode } from "react";
import type { Organization, User, LoginPayload } from "../types/auth";
import type { OrgConfig } from "../types/config";
import { authService } from "../services/authService";
import { orgConfigService } from "../services/orgConfigService";
import { AuthContext } from "./authContextDef";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem("plaan_user");
    return saved ? JSON.parse(saved) : null;
  });
  const [organization, setOrganization] = useState<Organization | null>(() => {
    const saved = localStorage.getItem("plaan_org");
    return saved ? JSON.parse(saved) : null;
  });
  const [orgConfig, setOrgConfig] = useState<OrgConfig | null>(() => {
    const saved = localStorage.getItem("plaan_org_config");
    return saved ? JSON.parse(saved) : null;
  });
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

  // Listen for session expiry from API client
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

  const login = async (credentials: LoginPayload) => {
    setIsLoading(true);
    try {
      const response = await authService.login(credentials);
      setToken(response.accessToken);
      setUser(response.user);
      setOrganization(response.organization);

      localStorage.setItem("plaan_token", response.accessToken);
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
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setOrganization(null);
    setOrgConfig(null);
    localStorage.removeItem("plaan_token");
    localStorage.removeItem("plaan_user");
    localStorage.removeItem("plaan_org");
    localStorage.removeItem("plaan_org_config");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        organization,
        orgConfig,
        refreshOrgConfig,
        token,
        isAuthenticated: !!token,
        isLoading,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
