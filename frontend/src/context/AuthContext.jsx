/**
 * ---------------------------------------------------------------------------
 * TrustLens — authentication context (real backend)
 * ---------------------------------------------------------------------------
 * The session is exactly what the backend returned: JWT + profile + settings.
 * There is no offline/"health-verified" fallback — if the backend can't
 * authenticate you, you are not signed in.
 *
 * Sign-in has two shapes:
 *   • normal         login()      → session opened
 *   • two-factor on  login()      → { requiresOtp, … }, then verifyOtp() opens the session
 *
 * If the server ends the session (expired, revoked from another device, idle
 * time-out) every API call gets a 401 and httpClient fires UNAUTHORIZED_EVENT;
 * we then sign out locally and remember why, so the login page can say so.
 * ---------------------------------------------------------------------------
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import * as api from "../services/fraudApi";
import { UNAUTHORIZED_EVENT } from "../services/httpClient";

const AuthContext = createContext(null);
const STORAGE_KEY = "trustlens.session";
export const LOGOUT_REASON_KEY = "trustlens.logoutReason";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);

  const persist = useCallback((next) => {
    setUser(next);
    try {
      if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* storage full / blocked: keep the in-memory session */
    }
  }, []);

  const clearSession = useCallback(
    (reason) => {
      if (reason) {
        try {
          sessionStorage.setItem(LOGOUT_REASON_KEY, reason);
        } catch {
          /* ignore */
        }
      }
      persist(null);
    },
    [persist]
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) : null;
      // Sessions saved by the old "health-verified" mode have no token and are not valid logins.
      if (saved?.token) setUser(saved);
      else if (raw) localStorage.removeItem(STORAGE_KEY);
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
    setBooting(false);
  }, []);

  // Server says this session is over.
  useEffect(() => {
    const onUnauthorized = (e) => {
      if (!localStorage.getItem(STORAGE_KEY)) return;
      clearSession(e.detail?.message || "Your session has ended. Please sign in again.");
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [clearSession]);

  const open = useCallback(
    ({ token, user: backendUser }) => {
      if (!token || !backendUser) throw new Error("The server did not return a valid session.");
      const next = { ...backendUser, token };
      persist(next);
      return next;
    },
    [persist]
  );

  const login = useCallback(
    async ({ email, password }) => {
      const result = await api.login({ email, password });
      if (result.requiresOtp) return result; // caller shows the code screen
      return open(result);
    },
    [open]
  );

  const verifyOtp = useCallback(
    async ({ challengeToken, code }) => open(await api.verifyOtp({ challengeToken, code })),
    [open]
  );

  const signup = useCallback(
    async ({ fullName, email, password }) => open(await api.register({ fullName, email, password })),
    [open]
  );

  const logout = useCallback(() => {
    api.logoutRequest(); // revoke the session server-side (best effort)
    persist(null);
  }, [persist]);

  /** Merge fields into the signed-in user (profile edits, settings, avatar) and persist. */
  const updateProfile = useCallback(
    (patch) => {
      setUser((current) => {
        if (!current) return current;
        const next = { ...current, ...patch };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          /* ignore */
        }
        return next;
      });
    },
    []
  );

  const value = useMemo(
    () => ({ user, booting, isAuthenticated: Boolean(user?.token), login, verifyOtp, signup, logout, updateProfile, clearSession }),
    [user, booting, login, verifyOtp, signup, logout, updateProfile, clearSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
