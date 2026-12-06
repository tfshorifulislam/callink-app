export type ConversationRole = "admin" | "member";
export type MessageRequestStatus = "pending" | "accepted" | "rejected";
export type RelationshipStatus = "pending" | "accepted" | "blocked";
export type ConnectionStatus =
  | "connected"
  | "connecting"
  | "reconnecting"
  | "offline";

export type PublicUser = {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  bio: string;
  online: boolean;
  lastSeen: string | null;
  isBlocked?: boolean;
  blockedByMe?: boolean;
};

export type AuthUser = PublicUser & {
  email: string;
  createdAt: string;
};

export type ConversationParticipant = {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  role: ConversationRole;
  online: boolean;
  lastSeen: string | null;
  joinedAt: string;
  lastReadAt: string | null;
};

export type ChatParticipant = {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  online: boolean;
  lastSeen: string | null;
};

export type Chat = {
  id: string;
  type: "private" | "group";
  name: string;
  username: string;
  avatar: string | null;
  description: string;
  createdBy: string | null;
  memberCount: number;
  currentUserRole: ConversationRole | null;
  relationshipStatus?: RelationshipStatus;
  blockedBy?: string | null;
  requestStatus?: MessageRequestStatus;
  requestInitiatorId?: string | null;
  requestMessageCount?: number;
  requestCharCount?: number;
  lastMessage: string;
  lastMessageAt: string | null;
  unreadCount: number;
  online: boolean;
  pinned: boolean;
  muted?: boolean;
  participant: ChatParticipant | null;
  createdAt: string;
  updatedAt: string;
};

export type MessageStatus = "sending" | "sent" | "delivered" | "read";
export type MessageContentType = "text" | "image" | "file" | "voice" | "system";

export type VoiceMessageMetadata = {
  id: string;
  mimeType: string;
  durationMs: number;
  byteSize: number;
  waveform: number[];
  url: string;
};

export type MessageAttachmentMetadata = {
  id: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  url: string;
};

export type Message = {
  id: string;
  conversationId: string;
  senderId: string;
  replyToId: string | null;
  content: string;
  messageType: MessageContentType;
  voice?: VoiceMessageMetadata | null;
  attachment?: MessageAttachmentMetadata | null;
  localUri?: string;
  status: MessageStatus;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

export type VoiceDraftPayload = {
  uri: string;
  mimeType: string;
  durationMs: number;
  waveform: number[];
  byteSize?: number;
};

export type AttachmentDraftPayload = {
  uri: string;
  fileName: string;
  mimeType: string;
  byteSize?: number;
};

export type PaginationMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type SendMessageInput = {
  content: string;
  messageType?: MessageContentType;
  replyToId?: string;
};

export type CallType = "audio" | "video";

export type CallStatus =
  | "ringing"
  | "accepted"
  | "completed"
  | "missed"
  | "rejected"
  | "cancelled"
  | "failed"
  | "busy";

export type CallParticipantProfile = {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
};

export type CallRecord = {
  id: string;
  conversationId: string;
  callerId: string;
  receiverId: string | null;
  callType: CallType;
  status: CallStatus;
  isGroup: boolean;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number;
  createdAt: string;
  caller?: CallParticipantProfile;
  receiver?: CallParticipantProfile;
};

export type CallUiState =
  | "idle"
  | "calling"
  | "ringing"
  | "connecting"
  | "connected"
  | "ended";

export type GroupCallConnectionStatus =
  | "joining"
  | "connected"
  | "reconnecting"
  | "disconnected";

export type GroupCallParticipant = {
  userId: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeaking?: boolean;
  connectionStatus: GroupCallConnectionStatus;
  joinedAt: string;
};

export type ActiveGroupCallSummary = {
  callId: string;
  conversationId: string;
  conversationName: string;
  roomName: string;
  callType: CallType;
  hostUserId: string;
  startedAt: string;
  participantCount: number;
  participants: GroupCallParticipant[];
};

export type GroupCallUiState =
  | "idle"
  | "ringing"
  | "connecting"
  | "connected"
  | "ended";

export type IceServerConfig = {
  urls: string | string[];
  username?: string;
  credential?: string;
};
