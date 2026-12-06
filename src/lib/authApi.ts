import type { AuthUser } from "../types/auth";
import { apiRequest, buildApiUrl } from "./apiClient";

type MeResponse = {
  success: boolean;
  data: AuthUser;
};

type SocketTokenResponse = {
  success: boolean;
  data: {
    token: string;
  };
};

export function buildMobileGoogleAuthUrl(redirectUri: string): string {
  return buildApiUrl("/auth/google", { redirectUri });
}

export async function getCurrentAuthUser(): Promise<{ user: AuthUser }> {
  const response = await apiRequest<MeResponse>("/auth/me", {
    method: "GET",
  });
  return { user: response.data };
}

export async function getSocketAuthToken(): Promise<string> {
  const response = await apiRequest<SocketTokenResponse>("/auth/socket-token", {
    method: "GET",
  });
  return response.data.token;
}

export async function logout(): Promise<void> {
  await apiRequest<{ success: boolean }>("/auth/logout", {
    method: "POST",
  });
}
