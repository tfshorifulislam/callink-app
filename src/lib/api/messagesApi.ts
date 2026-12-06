import * as FileSystem from "expo-file-system";
import type {
  Message,
  MessageStatus,
  PaginationMeta,
  SendMessageInput,
} from "../../types/chat";
import { API_BASE_URL, ApiError, apiRequest, buildApiUrl } from "../apiClient";
import { getStoredAuthToken } from "../authStorage";

type DataResponse<T> = {
  success: boolean;
  data: T;
};

type ListMessagesResponse = {
  success: boolean;
  data: Message[];
  pagination: PaginationMeta;
};

export async function getMessages(
  conversationId: string,
  params?: { page?: number; limit?: number }
): Promise<{ items: Message[]; pagination: PaginationMeta }> {
  const response = await apiRequest<ListMessagesResponse>(
    `/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: "GET",
      query: { page: params?.page, limit: params?.limit },
    }
  );
  return { items: response.data, pagination: response.pagination };
}

export async function sendMessage(
  conversationId: string,
  input: SendMessageInput
): Promise<Message> {
  const response = await apiRequest<DataResponse<Message>>(
    `/conversations/${encodeURIComponent(conversationId)}/messages`,
    { method: "POST", body: input }
  );
  return response.data;
}

export async function editMessage(
  messageId: string,
  content: string
): Promise<Message> {
  const response = await apiRequest<DataResponse<Message>>(
    `/messages/${encodeURIComponent(messageId)}`,
    { method: "PATCH", body: { content } }
  );
  return response.data;
}

export async function deleteMessage(messageId: string): Promise<Message> {
  const response = await apiRequest<DataResponse<Message>>(
    `/messages/${encodeURIComponent(messageId)}`,
    { method: "DELETE" }
  );
  return response.data;
}

export async function markMessageRead(
  messageId: string
): Promise<{ messageId: string; conversationId: string; status: MessageStatus }> {
  const response = await apiRequest<
    DataResponse<{
      messageId: string;
      conversationId: string;
      status: MessageStatus;
    }>
  >(`/messages/${encodeURIComponent(messageId)}/read`, { method: "PATCH" });
  return response.data;
}

export async function markConversationRead(
  conversationId: string
): Promise<{ conversationId: string; updatedMessageIds: string[] }> {
  const response = await apiRequest<
    DataResponse<{ conversationId: string; updatedMessageIds: string[] }>
  >(`/conversations/${encodeURIComponent(conversationId)}/read`, {
    method: "PATCH",
  });
  return response.data;
}

async function uploadBinaryToEndpoint(
  url: string,
  fileUri: string,
  contentType: string
): Promise<Message> {
  const token = await getStoredAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": contentType,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const result = await FileSystem.uploadAsync(url, fileUri, {
    httpMethod: "POST",
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers,
  });

  let parsed: {
    success?: boolean;
    data?: Message;
    error?: { message?: string; code?: string };
    message?: string;
  } | null = null;
  try {
    parsed = JSON.parse(result.body);
  } catch {
    parsed = null;
  }

  if (result.status < 200 || result.status >= 300 || !parsed?.data) {
    throw new ApiError(
      parsed?.error?.message || parsed?.message || `Upload failed (${result.status})`,
      result.status,
      parsed?.error?.code
    );
  }

  return parsed.data;
}

export async function sendVoiceMessage(
  conversationId: string,
  input: {
    uri: string;
    mimeType: string;
    durationMs: number;
    waveform: number[];
    replyToId?: string;
  }
): Promise<Message> {
  const url = buildApiUrl(
    `/conversations/${encodeURIComponent(conversationId)}/voice`,
    {
      durationMs: Math.max(0, Math.round(input.durationMs)),
      waveform: JSON.stringify(input.waveform),
      replyToId: input.replyToId,
    }
  );
  const contentType = input.mimeType.split(";")[0]?.trim() || "audio/mp4";
  return uploadBinaryToEndpoint(url, input.uri, contentType);
}

export async function sendAttachmentMessage(
  conversationId: string,
  input: {
    uri: string;
    fileName: string;
    mimeType: string;
    replyToId?: string;
  }
): Promise<Message> {
  const url = buildApiUrl(
    `/conversations/${encodeURIComponent(conversationId)}/attachments`,
    {
      fileName: input.fileName,
      replyToId: input.replyToId,
    }
  );
  const contentType =
    input.mimeType.split(";")[0]?.trim() || "application/octet-stream";
  return uploadBinaryToEndpoint(url, input.uri, contentType);
}

export function resolveAuthorizedMediaUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

export async function getAuthorizedMediaHeaders(): Promise<Record<string, string>> {
  const token = await getStoredAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
