import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { ApiError } from "../lib/apiClient";
import {
  buildMobileGoogleAuthUrl,
  getCurrentAuthUser,
  logout as apiLogout,
} from "../lib/authApi";
import {
  clearStoredAuthToken,
  getStoredAuthToken,
  setStoredAuthToken,
} from "../lib/authStorage";
import { parseOAuthCallbackUrl } from "../lib/oauthCallback";
import { unregisterCurrentPushToken } from "../lib/notifications";
import { disconnectSocket } from "../lib/socket";
import type { AuthStatus, AuthUser } from "../types/auth";

WebBrowser.maybeCompleteAuthSession();

type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  error: string | null;
  isSigningIn: boolean;
  signInWithGoogle: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const inFlightRef = useRef<Promise<void> | null>(null);

  const verifySession = useCallback(async () => {
    if (inFlightRef.current) {
      return inFlightRef.current;
    }

    const promise = (async () => {
      try {
        const storedToken = await getStoredAuthToken();
        if (!storedToken) {
          setUser(null);
          setStatus("unauthenticated");
          setError(null);
          return;
        }

        const { user: authUser } = await getCurrentAuthUser();
        setUser(authUser);
        setStatus("authenticated");
        setError(null);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          await clearStoredAuthToken();
          setError(null);
        } else {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to verify authentication"
          );
        }
        setUser(null);
        setStatus("unauthenticated");
      } finally {
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    void verifySession();
  }, [verifySession]);

  const signInWithGoogle = useCallback(async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setError(null);

    try {
      const redirectUri = Linking.createURL("auth/callback");
      const authUrl = buildMobileGoogleAuthUrl(redirectUri);
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);

      if (result.type === "cancel" || result.type === "dismiss") {
        setError("Google sign-in was cancelled. Please try again.");
        return;
      }

      if (result.type !== "success" || !result.url) {
        setError("Google sign-in failed. Please try again.");
        return;
      }

      const parsed = parseOAuthCallbackUrl(result.url);
      if (parsed.errorMessage || !parsed.token) {
        setError(parsed.errorMessage ?? "Google sign-in failed.");
        return;
      }

      await setStoredAuthToken(parsed.token);
      await verifySession();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to open Google sign-in."
      );
    } finally {
      setIsSigningIn(false);
    }
  }, [isSigningIn, verifySession]);

  const logout = useCallback(async () => {
    try {
      await unregisterCurrentPushToken();
      await apiLogout().catch(() => {});
    } finally {
      disconnectSocket();
      await clearStoredAuthToken();
      setUser(null);
      setStatus("unauthenticated");
      setError(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        status,
        user,
        error,
        isSigningIn,
        signInWithGoogle,
        refreshAuth: verifySession,
        setUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
