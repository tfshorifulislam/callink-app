import type { AuthUser, PublicUser } from "../../types/auth";
import { apiRequest } from "../apiClient";

type DataResponse<T> = {
  success: boolean;
  data: T;
};

export type UpdateProfileInput = {
  name?: string;
  username?: string;
  bio?: string;
  avatarUrl?: string | null;
};

export type BlockRelationshipResult = {
  userId: string;
  targetUserId: string;
  relationshipStatus: "pending" | "accepted" | "blocked";
  requestStatus: "pending" | "accepted" | "rejected";
  blockedBy: string | null;
  conversationIds: string[];
};

export async function getMyProfile(): Promise<AuthUser> {
  const response = await apiRequest<DataResponse<AuthUser>>("/users/me", {
    method: "GET",
  });
  return response.data;
}

export async function updateMyProfile(
  input: UpdateProfileInput
): Promise<AuthUser> {
  const response = await apiRequest<DataResponse<AuthUser>>("/users/me", {
    method: "PATCH",
    body: input,
  });
  return response.data;
}

export async function searchUsers(
  query: string,
  limit = 20
): Promise<PublicUser[]> {
  const response = await apiRequest<DataResponse<PublicUser[]>>(
    "/users/search",
    {
      method: "GET",
      query: { q: query, limit },
    }
  );
  return response.data;
}

export async function getContacts(): Promise<PublicUser[]> {
  const response = await apiRequest<DataResponse<PublicUser[]>>(
    "/users/contacts",
    { method: "GET" }
  );
  return response.data;
}

export async function getBlockedUsers(): Promise<PublicUser[]> {
  const response = await apiRequest<DataResponse<PublicUser[]>>(
    "/users/blocked",
    { method: "GET" }
  );
  return response.data;
}

export async function blockUser(userId: string): Promise<BlockRelationshipResult> {
  const response = await apiRequest<DataResponse<BlockRelationshipResult>>(
    `/users/${encodeURIComponent(userId)}/block`,
    { method: "POST" }
  );
  return response.data;
}

export async function unblockUser(
  userId: string
): Promise<BlockRelationshipResult> {
  const response = await apiRequest<DataResponse<BlockRelationshipResult>>(
    `/users/${encodeURIComponent(userId)}/block`,
    { method: "DELETE" }
  );
  return response.data;
}

export async function registerPushToken(
  token: string,
  platform: "android" | "ios" | "web" = "android"
): Promise<void> {
  await apiRequest<{ success: boolean }>("/users/push-token", {
    method: "POST",
    body: { token, platform },
  });
}

export async function unregisterPushToken(token: string): Promise<void> {
  await apiRequest<{ success: boolean }>("/users/push-token", {
    method: "DELETE",
    body: { token },
  });
}
