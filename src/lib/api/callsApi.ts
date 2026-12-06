import type {
  ActiveGroupCallSummary,
  CallRecord,
  IceServerConfig,
  PaginationMeta,
} from "../../types/chat";
import { apiRequest } from "../apiClient";

type DataResponse<T> = {
  success: boolean;
  data: T;
};

type ListCallsResponse = {
  success: boolean;
  data: CallRecord[];
  pagination: PaginationMeta;
};

export async function getIceServers(): Promise<IceServerConfig[]> {
  const response = await apiRequest<
    DataResponse<{ iceServers: IceServerConfig[] }>
  >("/calls/ice-servers", { method: "GET" });
  return response.data.iceServers;
}

export async function getActiveGroupCalls(): Promise<ActiveGroupCallSummary[]> {
  const response = await apiRequest<DataResponse<ActiveGroupCallSummary[]>>(
    "/calls/group/active",
    { method: "GET" }
  );
  return response.data;
}

export async function getConversationCalls(
  conversationId: string,
  params?: { page?: number; limit?: number }
): Promise<{ items: CallRecord[]; pagination: PaginationMeta }> {
  const response = await apiRequest<ListCallsResponse>(
    `/conversations/${encodeURIComponent(conversationId)}/calls`,
    {
      method: "GET",
      query: { page: params?.page, limit: params?.limit },
    }
  );
  return { items: response.data, pagination: response.pagination };
}
