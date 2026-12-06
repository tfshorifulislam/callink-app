import Constants from "expo-constants";
import { Platform } from "react-native";
import { io, type Socket } from "socket.io-client";
import type {
  ActiveGroupCallSummary,
  CallParticipantProfile,
  CallRecord,
  CallType,
  Chat,
  ConversationParticipant,
  ConversationRole,
  GroupCallConnectionStatus,
  GroupCallParticipant,
  Message,
  MessageRequestStatus,
  MessageStatus,
  RelationshipStatus,
} from "../types/chat";

function resolveSocketUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_SOCKET_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, "");
  }

  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.split(":")[0];
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return `http://${host}:8000`;
    }
  }

  if (Platform.OS === "android") {
    return "http://10.0.2.2:8000";
  }

  return "http://localhost:8000";
}

export const SOCKET_URL = resolveSocketUrl();

export const SOCKET_EVENTS = {
  CONVERSATION_JOIN: "conversation:join",
  CONVERSATION_LEAVE: "conversation:leave",
  CONVERSATION_READ: "conversation:read",
  CONVERSATION_DELETED: "conversation:deleted",
  CONVERSATION_REQUEST_UPDATED: "conversation:request_updated",
  CONVERSATION_MUTE_UPDATED: "conversation:mute_updated",
  RELATIONSHIP_UPDATED: "relationship:updated",
  GROUP_JOIN: "group:join",
  GROUP_LEAVE: "group:leave",
  GROUP_UPDATED: "group:updated",
  GROUP_MEMBER_ADDED: "group:member_added",
  GROUP_MEMBER_REMOVED: "group:member_removed",
  GROUP_MEMBER_ROLE_UPDATED: "group:member_role_updated",
  MESSAGE_SEND: "message:send",
  MESSAGE_NEW: "message:new",
  MESSAGE_UPDATED: "message:updated",
  MESSAGE_DELETED: "message:deleted",
  MESSAGE_READ: "message:read",
  MESSAGE_STATUS: "message:status",
  TYPING_START: "typing:start",
  TYPING_STOP: "typing:stop",
  USER_ONLINE: "user:online",
  USER_OFFLINE: "user:offline",
  CALL_INITIATE: "call:initiate",
  CALL_INCOMING: "call:incoming",
  CALL_OUTGOING: "call:outgoing",
  CALL_ACCEPT: "call:accept",
  CALL_ACCEPTED: "call:accepted",
  CALL_REJECT: "call:reject",
  CALL_REJECTED: "call:rejected",
  CALL_CANCEL: "call:cancel",
  CALL_CANCELLED: "call:cancelled",
  CALL_BUSY: "call:busy",
  CALL_END: "call:end",
  CALL_ENDED: "call:ended",
  CALL_OFFER: "call:offer",
  CALL_ANSWER: "call:answer",
  CALL_ICE_CANDIDATE: "call:ice-candidate",
  CALL_PARTICIPANT_DISCONNECTED: "call:participant-disconnected",
  GROUP_CALL_START: "group-call:start",
  GROUP_CALL_INCOMING: "group-call:incoming",
  GROUP_CALL_JOIN: "group-call:join",
  GROUP_CALL_LEAVE: "group-call:leave",
  GROUP_CALL_PARTICIPANT_JOINED: "group-call:participant-joined",
  GROUP_CALL_PARTICIPANT_LEFT: "group-call:participant-left",
  GROUP_CALL_MUTE: "group-call:mute",
  GROUP_CALL_CAMERA: "group-call:camera",
  GROUP_CALL_END: "group-call:end",
  GROUP_CALL_PARTICIPANT_UPDATE: "group-call:participant-update",
} as const;

export type SocketAck<T = unknown> = {
  ok: boolean;
  data?: T;
  error?: string;
};

export type MessageDeletedPayload = {
  id: string;
  conversationId: string;
  deletedAt: string | null;
};

export type MessageStatusPayload = {
  messageId: string;
  conversationId: string;
  userId: string;
  status: MessageStatus;
};

export type ConversationReadPayload = {
  conversationId: string;
  userId: string;
  messageIds: string[];
  status: MessageStatus;
};

export type ConversationDeletedPayload = {
  conversationId: string;
  deletedBy: string;
};

export type ConversationRequestUpdatedPayload = {
  conversationId: string;
  requestStatus: MessageRequestStatus;
  relationshipStatus?: RelationshipStatus;
  blockedBy?: string | null;
  updatedBy: string;
};

export type ConversationMuteUpdatedPayload = {
  conversationId: string;
  muted: boolean;
};

export type RelationshipUpdatedPayload = {
  userOneId: string;
  userTwoId: string;
  relationshipStatus: RelationshipStatus;
  requestStatus: MessageRequestStatus;
  blockedBy: string | null;
  conversationIds: string[];
};

export type TypingPayload = {
  conversationId: string;
  userId: string;
  userName?: string;
};

export type GroupUpdatedPayload = {
  conversationId: string;
  conversation: Chat;
};

export type GroupMemberAddedPayload = {
  conversationId: string;
  addedUserIds: string[];
  participants: ConversationParticipant[];
};

export type GroupMemberRemovedPayload = {
  conversationId: string;
  userId: string;
  groupDeleted?: boolean;
};

export type GroupMemberRoleUpdatedPayload = {
  conversationId: string;
  userId: string;
  role: ConversationRole;
};

export type UserOnlinePayload = { userId: string };
export type UserOfflinePayload = { userId: string; lastSeen: string };

export type CallIncomingPayload = {
  call: CallRecord;
  caller: CallParticipantProfile;
};

export type CallOutgoingPayload = {
  call: CallRecord;
  receiver: CallParticipantProfile;
};

export type CallStateEventPayload = {
  callId: string;
  conversationId: string;
  call: CallRecord;
  acceptedBy?: string;
  rejectedBy?: string;
  cancelledBy?: string;
  endedBy?: string;
  receiverId?: string;
};

export type CallSdpPayload = {
  callId: string;
  sdp: { type: "offer" | "answer"; sdp: string };
  fromUserId: string;
};

export type CallIceCandidatePayload = {
  callId: string;
  candidate: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null };
  fromUserId: string;
};

export type GroupCallStartAckData = {
  call: CallRecord;
  summary: ActiveGroupCallSummary;
  token?: string;
  livekitUrl?: string;
  roomName?: string;
};

export type GroupCallJoinAckData = {
  summary: ActiveGroupCallSummary;
  existingParticipants: GroupCallParticipant[];
  self: GroupCallParticipant;
  token?: string;
  livekitUrl?: string;
  roomName?: string;
};

export type GroupCallIncomingPayload = {
  call: CallRecord;
  summary: ActiveGroupCallSummary;
  startedBy: CallParticipantProfile;
};

export type GroupCallParticipantJoinedPayload = {
  callId: string;
  conversationId: string;
  participant: GroupCallParticipant;
  summary: ActiveGroupCallSummary;
};

export type GroupCallParticipantLeftPayload = {
  callId: string;
  conversationId: string;
  userId: string;
  participants: GroupCallParticipant[];
  summary: ActiveGroupCallSummary;
};

export type GroupCallParticipantUpdatePayload = {
  callId: string;
  conversationId: string;
  userId?: string;
  isMuted?: boolean;
  isCameraOff?: boolean;
  connectionStatus?: GroupCallConnectionStatus;
  summary: ActiveGroupCallSummary;
};

export type GroupCallEndPayload = {
  callId: string;
  conversationId: string;
  call: CallRecord;
  endedBy: string;
};

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      autoConnect: false,
      transports: ["websocket", "polling"],
    });
  }
  return socketInstance;
}

export function connectSocket(token?: string): Socket {
  const socket = getSocket();
  if (token) {
    socket.auth = { token };
  }
  if (!socket.connected) {
    socket.connect();
  }
  return socket;
}

export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.auth = {};
    socketInstance.disconnect();
    socketInstance = null;
  }
}

export function joinConversationRoom(conversationId: string): void {
  const socket = getSocket();
  if (socket.connected) {
    socket.emit(SOCKET_EVENTS.CONVERSATION_JOIN, { conversationId });
  }
}

export function leaveConversationRoom(conversationId: string): void {
  const socket = getSocket();
  if (socket.connected) {
    socket.emit(SOCKET_EVENTS.CONVERSATION_LEAVE, { conversationId });
  }
}

export function emitMessageSend(
  payload: { conversationId: string; content: string; replyToId?: string },
  ack?: (response: SocketAck<Message>) => void
): void {
  getSocket().emit(SOCKET_EVENTS.MESSAGE_SEND, payload, ack);
}

export function emitMessageRead(messageId: string): void {
  const socket = getSocket();
  if (socket.connected) {
    socket.emit(SOCKET_EVENTS.MESSAGE_READ, { messageId });
  }
}

export function emitTypingStart(conversationId: string): void {
  const socket = getSocket();
  if (socket.connected) {
    socket.emit(SOCKET_EVENTS.TYPING_START, { conversationId });
  }
}

export function emitTypingStop(conversationId: string): void {
  const socket = getSocket();
  if (socket.connected) {
    socket.emit(SOCKET_EVENTS.TYPING_STOP, { conversationId });
  }
}
