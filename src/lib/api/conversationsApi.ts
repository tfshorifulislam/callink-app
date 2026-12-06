import type {
  Chat,
  ConversationParticipant,
  ConversationRole,
  PaginationMeta,
} from "../../types/chat";
import { apiRequest } from "../apiClient";

type DataResponse<T> = {
  success: boolean;
  data: T;
};

type ListConversationsResponse = {
  success: boolean;
  data: Chat[];
  pagination: PaginationMeta;
};

type CreateConversationResponse = {
  success: boolean;
  created: boolean;
  data: Chat;
};

export async function listConversations(params?: {
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ items: Chat[]; pagination: PaginationMeta }> {
  const response = await apiRequest<ListConversationsResponse>("/conversations", {
    method: "GET",
    query: {
      search: params?.search,
      page: params?.page,
      limit: params?.limit,
    },
  });
  return { items: response.data, pagination: response.pagination };
}

export async function createPrivateConversation(input: {
  participantId?: string;
  username?: string;
}): Promise<{ conversation: Chat; created: boolean }> {
  const response = await apiRequest<CreateConversationResponse>(
    "/conversations",
    {
      method: "POST",
      body: { type: "private", ...input },
    }
  );
  return { conversation: response.data, created: response.created };
}

export async function createGroupConversation(input: {
  name: string;
  description?: string;
  memberIds: string[];
}): Promise<Chat> {
  const response = await apiRequest<CreateConversationResponse>(
    "/conversations",
    {
      method: "POST",
      body: { type: "group", ...input },
    }
  );
  return response.data;
}

export async function getConversation(conversationId: string): Promise<Chat> {
  const response = await apiRequest<DataResponse<Chat>>(
    `/conversations/${encodeURIComponent(conversationId)}`,
    { method: "GET" }
  );
  return response.data;
}

export async function getConversationParticipants(
  conversationId: string
): Promise<ConversationParticipant[]> {
  const response = await apiRequest<DataResponse<ConversationParticipant[]>>(
    `/conversations/${encodeURIComponent(conversationId)}/participants`,
    { method: "GET" }
  );
  return response.data;
}

export async function pinConversation(
  conversationId: string,
  pinned: boolean
): Promise<void> {
  await apiRequest<{ success: boolean }>(
    `/conversations/${encodeURIComponent(conversationId)}/pin`,
    { method: "PATCH", body: { pinned } }
  );
}

export async function muteConversation(
  conversationId: string,
  muted: boolean
): Promise<void> {
  await apiRequest<{ success: boolean }>(
    `/conversations/${encodeURIComponent(conversationId)}/mute`,
    { method: "PATCH", body: { muted } }
  );
}

export async function deleteConversation(conversationId: string): Promise<void> {
  await apiRequest<{ success: boolean }>(
    `/conversations/${encodeURIComponent(conversationId)}/for-me`,
    { method: "DELETE" }
  );
}

export async function acceptMessageRequest(
  conversationId: string
): Promise<Chat> {
  const response = await apiRequest<DataResponse<Chat>>(
    `/conversations/${encodeURIComponent(conversationId)}/request/accept`,
    { method: "POST" }
  );
  return response.data;
}

export async function rejectMessageRequest(
  conversationId: string
): Promise<void> {
  await apiRequest<{ success: boolean }>(
    `/conversations/${encodeURIComponent(conversationId)}/request/reject`,
    { method: "POST" }
  );
}

export async function updateGroup(
  conversationId: string,
  input: { name?: string; description?: string; avatarUrl?: string | null }
): Promise<Chat> {
  const response = await apiRequest<DataResponse<Chat>>(
    `/conversations/${encodeURIComponent(conversationId)}`,
    { method: "PATCH", body: input }
  );
  return response.data;
}

export async function leaveGroup(conversationId: string): Promise<void> {
  await apiRequest<{ success: boolean }>(
    `/conversations/${encodeURIComponent(conversationId)}/leave`,
    { method: "POST" }
  );
}

export async function deleteGroup(conversationId: string): Promise<void> {
  await apiRequest<{ success: boolean }>(
    `/conversations/${encodeURIComponent(conversationId)}`,
    { method: "DELETE" }
  );
}

export async function addGroupMembers(
  conversationId: string,
  memberIds: string[]
): Promise<ConversationParticipant[]> {
  const response = await apiRequest<DataResponse<ConversationParticipant[]>>(
    `/conversations/${encodeURIComponent(conversationId)}/participants`,
    { method: "POST", body: { memberIds } }
  );
  return response.data;
}

export async function removeGroupMember(
  conversationId: string,
  userId: string
): Promise<void> {
  await apiRequest<{ success: boolean }>(
    `/conversations/${encodeURIComponent(conversationId)}/participants/${encodeURIComponent(userId)}`,
    { method: "DELETE" }
  );
}

export async function updateGroupMemberRole(
  conversationId: string,
  userId: string,
  role: ConversationRole
): Promise<ConversationParticipant[]> {
  const response = await apiRequest<DataResponse<ConversationParticipant[]>>(
    `/conversations/${encodeURIComponent(conversationId)}/participants/${encodeURIComponent(userId)}/role`,
    { method: "PATCH", body: { role } }
  );
  return response.data;
}
