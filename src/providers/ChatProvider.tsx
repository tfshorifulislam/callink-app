import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, type AppStateStatus } from "react-native";
import { getConversationCalls } from "../lib/api/callsApi";
import {
  acceptMessageRequest,
  deleteConversation,
  deleteGroup,
  getConversation,
  getConversationParticipants,
  leaveGroup,
  listConversations,
  muteConversation,
  pinConversation,
  rejectMessageRequest,
} from "../lib/api/conversationsApi";
import {
  deleteMessage,
  editMessage,
  getMessages,
  markConversationRead,
  sendAttachmentMessage,
  sendMessage,
  sendVoiceMessage,
} from "../lib/api/messagesApi";
import { blockUser, unblockUser } from "../lib/api/usersApi";
import { getSocketAuthToken } from "../lib/authApi";
import {
  getSoundsMutedPreference,
  setSoundsMutedPreference,
  triggerHapticFeedback,
} from "../lib/audioFeedback";
import {
  mergeMessagesWithServerPage,
  shouldResyncOnResume,
} from "../lib/helpers/connectionSync";
import {
  countMessageChars,
  getOutgoingRequestQuota,
  isIncomingMessageRequest,
  isOutgoingMessageRequest,
  MESSAGE_REQUEST_MAX_CHARS,
  MESSAGE_REQUEST_MAX_MESSAGES,
} from "../lib/helpers/messageRequest";
import { registerForPushNotificationsAsync } from "../lib/notifications";
import {
  connectSocket,
  type ConversationDeletedPayload,
  type ConversationMuteUpdatedPayload,
  type ConversationReadPayload,
  type ConversationRequestUpdatedPayload,
  disconnectSocket,
  emitMessageRead,
  emitMessageSend,
  emitTypingStart,
  emitTypingStop,
  getSocket,
  type GroupMemberAddedPayload,
  type GroupMemberRemovedPayload,
  type GroupMemberRoleUpdatedPayload,
  type GroupUpdatedPayload,
  joinConversationRoom,
  leaveConversationRoom,
  type MessageDeletedPayload,
  type MessageStatusPayload,
  type RelationshipUpdatedPayload,
  SOCKET_EVENTS,
  type TypingPayload,
  type UserOfflinePayload,
  type UserOnlinePayload,
} from "../lib/socket";
import type {
  AttachmentDraftPayload,
  CallRecord,
  Chat,
  ConnectionStatus,
  ConversationParticipant,
  Message,
  VoiceDraftPayload,
} from "../types/chat";
import { useAuth } from "./AuthProvider";

function upsertMessageList(list: Message[], incoming: Message): Message[] {
  const index = list.findIndex((item) => item.id === incoming.id);
  if (index >= 0) {
    const next = [...list];
    next[index] = incoming;
    return next;
  }
  return [...list, incoming].sort(
    (a, b) =>
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}

type ChatContextValue = {
  chats: Chat[];
  isLoadingChats: boolean;
  isRefreshingChats: boolean;
  messages: Record<string, Message[]>;
  messagePagination: Record<string, { page: number; totalPages: number }>;
  loadingMessagesFor: string | null;
  loadingOlderFor: string | null;
  participantsByConversation: Record<string, ConversationParticipant[]>;
  callsByConversation: Record<string, CallRecord[]>;
  typingByConversation: Record<string, Record<string, string>>;
  connectionStatus: ConnectionStatus;
  activeConversationId: string | null;
  mutedConversationIds: ReadonlySet<string>;
  soundsMuted: boolean;
  errorBanner: string | null;
  clearErrorBanner: () => void;
  setActiveConversationId: (id: string | null) => void;
  refreshConversations: () => Promise<void>;
  openConversation: (conversationId: string) => Promise<void>;
  loadOlderMessages: (conversationId: string) => Promise<void>;
  sendTextMessage: (
    conversationId: string,
    content: string,
    replyToId?: string
  ) => Promise<void>;
  sendVoiceNote: (
    conversationId: string,
    draft: VoiceDraftPayload,
    replyToId?: string
  ) => Promise<void>;
  sendAttachment: (
    conversationId: string,
    draft: AttachmentDraftPayload,
    replyToId?: string
  ) => Promise<void>;
  editMessageById: (messageId: string, content: string) => Promise<void>;
  deleteMessageById: (messageId: string) => Promise<void>;
  togglePin: (conversationId: string, pinned: boolean) => Promise<void>;
  toggleMute: (conversationId: string, muted: boolean) => Promise<void>;
  acceptRequest: (conversationId: string) => Promise<void>;
  rejectRequest: (conversationId: string) => Promise<void>;
  blockUserById: (userId: string) => Promise<void>;
  unblockUserById: (userId: string) => Promise<void>;
  deleteConversationForMe: (conversationId: string) => Promise<void>;
  leaveGroupById: (conversationId: string) => Promise<void>;
  deleteGroupById: (conversationId: string) => Promise<void>;
  upsertConversation: (chat: Chat) => void;
  setParticipantsForConversation: (
    conversationId: string,
    participants: ConversationParticipant[]
  ) => void;
  recordFinalizedCall: (call: CallRecord) => void;
  setTyping: (conversationId: string, isTyping: boolean) => void;
  toggleSoundsMuted: () => Promise<void>;
};

const ChatContext = createContext<ChatContextValue | null>(null);

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user: currentUser, status: authStatus } = useAuth();

  const [chats, setChats] = useState<Chat[]>([]);
  const [isLoadingChats, setIsLoadingChats] = useState(true);
  const [isRefreshingChats, setIsRefreshingChats] = useState(false);
  const [messages, setMessages] = useState<Record<string, Message[]>>({});
  const [messagePagination, setMessagePagination] = useState<
    Record<string, { page: number; totalPages: number }>
  >({});
  const [loadingMessagesFor, setLoadingMessagesFor] = useState<string | null>(
    null
  );
  const [loadingOlderFor, setLoadingOlderFor] = useState<string | null>(null);
  const [participantsByConversation, setParticipantsByConversation] = useState<
    Record<string, ConversationParticipant[]>
  >({});
  const [callsByConversation, setCallsByConversation] = useState<
    Record<string, CallRecord[]>
  >({});
  const [typingByConversation, setTypingByConversation] = useState<
    Record<string, Record<string, string>>
  >({});
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("connecting");
  const [activeConversationId, setActiveConversationIdState] = useState<
    string | null
  >(null);
  const [soundsMuted, setSoundsMuted] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const activeConversationIdRef = useRef<string | null>(null);
  const currentUserIdRef = useRef<string | null>(null);
  const chatsRef = useRef<Chat[]>([]);
  const messagesRef = useRef<Record<string, Message[]>>({});
  const hasConnectedOnceRef = useRef(false);
  const lastSyncAtRef = useRef(0);
  const syncInFlightRef = useRef(false);
  const countedRequestMsgIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    currentUserIdRef.current = currentUser?.id ?? null;
  }, [currentUser]);

  useEffect(() => {
    chatsRef.current = chats;
  }, [chats]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    void getSoundsMutedPreference().then(setSoundsMuted);
  }, []);

  const mutedConversationIds = useMemo(
    () => new Set(chats.filter((c) => c.muted).map((c) => c.id)),
    [chats]
  );

  const setActiveConversationId = useCallback((id: string | null) => {
    activeConversationIdRef.current = id;
    setActiveConversationIdState(id);
  }, []);

  const removeConversationFromState = useCallback((conversationId: string) => {
    leaveConversationRoom(conversationId);
    setChats((prev) => prev.filter((c) => c.id !== conversationId));
    setMessages((prev) => {
      const next = { ...prev };
      delete next[conversationId];
      return next;
    });
    setCallsByConversation((prev) => {
      const next = { ...prev };
      delete next[conversationId];
      return next;
    });
    setParticipantsByConversation((prev) => {
      const next = { ...prev };
      delete next[conversationId];
      return next;
    });
    setTypingByConversation((prev) => {
      const next = { ...prev };
      delete next[conversationId];
      return next;
    });
  }, []);

  const refreshConversations = useCallback(async () => {
    setIsRefreshingChats(true);
    try {
      const { items } = await listConversations({ limit: 50 });
      lastSyncAtRef.current = Date.now();
      const activeId = activeConversationIdRef.current;
      setChats(
        items.map((c) =>
          c.id === activeId ? { ...c, unreadCount: 0 } : c
        )
      );
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to load conversations"
      );
    } finally {
      setIsLoadingChats(false);
      setIsRefreshingChats(false);
    }
  }, []);

  const syncAfterReconnect = useCallback(async () => {
    if (syncInFlightRef.current || !currentUserIdRef.current) return;
    if (!shouldResyncOnResume(lastSyncAtRef.current, Date.now())) return;

    syncInFlightRef.current = true;
    lastSyncAtRef.current = Date.now();
    const activeId = activeConversationIdRef.current;

    try {
      const [{ items: freshChats }, activeMsgsRes, activeCallsRes] =
        await Promise.all([
          listConversations({ limit: 50 }),
          activeId
            ? getMessages(activeId, { limit: 50 }).catch(() => null)
            : Promise.resolve(null),
          activeId
            ? getConversationCalls(activeId, { limit: 50 }).catch(() => null)
            : Promise.resolve(null),
        ]);

      setChats(
        freshChats.map((c) =>
          c.id === activeId ? { ...c, unreadCount: 0 } : c
        )
      );

      if (activeId && activeMsgsRes) {
        for (const item of activeMsgsRes.items) {
          countedRequestMsgIdsRef.current.add(item.id);
        }
        setMessages((prev) => ({
          ...prev,
          [activeId]: mergeMessagesWithServerPage(
            prev[activeId] ?? [],
            activeMsgsRes.items
          ),
        }));
      }

      if (activeId && activeCallsRes) {
        setCallsByConversation((prev) => {
          const existing = prev[activeId] ?? [];
          const serverIds = new Set(activeCallsRes.items.map((c) => c.id));
          const pendingLocal = existing.filter((c) => !serverIds.has(c.id));
          return {
            ...prev,
            [activeId]: [...pendingLocal, ...activeCallsRes.items],
          };
        });
      }
    } catch {
      // Retry on next resume or reconnect
    } finally {
      syncInFlightRef.current = false;
    }
  }, []);

  // Load initial conversations when authenticated
  useEffect(() => {
    if (authStatus !== "authenticated" || !currentUser) {
      setChats([]);
      setMessages({});
      setIsLoadingChats(false);
      return;
    }

    setIsLoadingChats(true);
    void refreshConversations();
    void registerForPushNotificationsAsync();
  }, [authStatus, currentUser, refreshConversations]);

  // Handle notification taps
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const data = response.notification.request.content.data as
          | { conversationId?: string }
          | undefined;
        if (data?.conversationId) {
          router.push(`/chat/${data.conversationId}`);
        }
      }
    );
    return () => sub.remove();
  }, [router]);

  // Socket.IO connection & AppState lifecycle
  useEffect(() => {
    if (authStatus !== "authenticated" || !currentUser) return;

    let cancelled = false;
    const socket = getSocket();

    const connectWithToken = async () => {
      try {
        const token = await getSocketAuthToken();
        if (!cancelled) {
          connectSocket(token);
        }
      } catch {
        if (!cancelled) {
          setConnectionStatus("reconnecting");
        }
      }
    };

    const handleConnect = () => {
      setConnectionStatus("connected");
      if (activeConversationIdRef.current) {
        joinConversationRoom(activeConversationIdRef.current);
      }
      if (hasConnectedOnceRef.current) {
        void syncAfterReconnect();
      }
      hasConnectedOnceRef.current = true;
    };

    const handleDisconnect = () => {
      setConnectionStatus("reconnecting");
    };

    const handleConnectError = (err: Error) => {
      setConnectionStatus("reconnecting");
      const msg = err?.message?.toLowerCase() ?? "";
      if (!msg.includes("auth") && !msg.includes("token")) return;
      void getSocketAuthToken()
        .then((token) => {
          if (!cancelled) {
            socket.auth = { token };
            if (!socket.connected) {
              socket.connect();
            }
          }
        })
        .catch(() => {});
    };

    const handleNewMessage = (incoming: Message) => {
      setMessages((prev) => ({
        ...prev,
        [incoming.conversationId]: upsertMessageList(
          prev[incoming.conversationId] ?? [],
          incoming
        ),
      }));

      const isCurrentChat =
        activeConversationIdRef.current === incoming.conversationId;
      const isFromOther =
        Boolean(currentUserIdRef.current) &&
        incoming.senderId !== currentUserIdRef.current;

      const knownChat = chatsRef.current.find(
        (c) => c.id === incoming.conversationId
      );

      if (isFromOther && !incoming.deletedAt && !knownChat?.muted) {
        void triggerHapticFeedback("light");
      }

      if (isCurrentChat && isFromOther) {
        emitMessageRead(incoming.id);
      }

      const shouldCount = !countedRequestMsgIdsRef.current.has(incoming.id);
      if (shouldCount) {
        countedRequestMsgIdsRef.current.add(incoming.id);
      }
      const incomingCharCount =
        incoming.messageType === "voice" ||
        incoming.messageType === "image" ||
        incoming.messageType === "file"
          ? 0
          : countMessageChars(incoming.content);

      setChats((prev) => {
        const exists = prev.some((c) => c.id === incoming.conversationId);
        if (!exists) {
          void getConversation(incoming.conversationId)
            .then((conv) => {
              setChats((curr) =>
                curr.some((c) => c.id === conv.id) ? curr : [conv, ...curr]
              );
            })
            .catch(() => {});
          return prev;
        }

        return prev.map((chat) => {
          if (chat.id !== incoming.conversationId) return chat;
          const isPendingInitiator =
            shouldCount &&
            chat.type === "private" &&
            chat.requestStatus === "pending" &&
            incoming.senderId === chat.requestInitiatorId;
          return {
            ...chat,
            lastMessage: incoming.deletedAt
              ? "Message deleted"
              : incoming.content,
            lastMessageAt: incoming.createdAt,
            unreadCount:
              isCurrentChat || !isFromOther ? 0 : chat.unreadCount + 1,
            requestMessageCount: isPendingInitiator
              ? (chat.requestMessageCount ?? 0) + 1
              : chat.requestMessageCount,
            requestCharCount: isPendingInitiator
              ? (chat.requestCharCount ?? 0) + incomingCharCount
              : chat.requestCharCount,
          };
        });
      });
    };

    const handleMessageUpdated = (updated: Message) => {
      setMessages((prev) => {
        const list = prev[updated.conversationId];
        if (!list) return prev;
        return {
          ...prev,
          [updated.conversationId]: list.map((m) =>
            m.id === updated.id ? updated : m
          ),
        };
      });
    };

    const handleMessageDeleted = (payload: MessageDeletedPayload) => {
      setMessages((prev) => {
        const list = prev[payload.conversationId];
        if (!list) return prev;
        return {
          ...prev,
          [payload.conversationId]: list.map((m) =>
            m.id === payload.id
              ? {
                  ...m,
                  content: "This message was deleted",
                  deletedAt: payload.deletedAt,
                  voice: null,
                  attachment: null,
                }
              : m
          ),
        };
      });
    };

    const handleMessageStatus = (payload: MessageStatusPayload) => {
      setMessages((prev) => {
        const list = prev[payload.conversationId];
        if (!list) return prev;
        return {
          ...prev,
          [payload.conversationId]: list.map((m) =>
            m.id === payload.messageId ? { ...m, status: payload.status } : m
          ),
        };
      });
    };

    const handleConversationRead = (payload: ConversationReadPayload) => {
      const idSet = new Set(payload.messageIds);
      setMessages((prev) => {
        const list = prev[payload.conversationId];
        if (!list) return prev;
        return {
          ...prev,
          [payload.conversationId]: list.map((m) =>
            idSet.has(m.id) ? { ...m, status: "read" } : m
          ),
        };
      });
    };

    const handleConversationDeleted = (payload: ConversationDeletedPayload) => {
      removeConversationFromState(payload.conversationId);
    };

    const handleConversationRequestUpdated = (
      payload: ConversationRequestUpdatedPayload
    ) => {
      if (
        payload.requestStatus === "rejected" &&
        payload.updatedBy === currentUserIdRef.current
      ) {
        removeConversationFromState(payload.conversationId);
        return;
      }
      setChats((prev) =>
        prev.map((c) =>
          c.id === payload.conversationId
            ? {
                ...c,
                requestStatus: payload.requestStatus,
                relationshipStatus:
                  payload.relationshipStatus ??
                  (payload.requestStatus === "rejected"
                    ? "blocked"
                    : payload.requestStatus),
                blockedBy:
                  payload.blockedBy !== undefined
                    ? payload.blockedBy
                    : payload.requestStatus === "rejected"
                      ? payload.updatedBy
                      : null,
              }
            : c
        )
      );
    };

    const handleConversationMuteUpdated = (
      payload: ConversationMuteUpdatedPayload
    ) => {
      setChats((prev) =>
        prev.map((c) =>
          c.id === payload.conversationId ? { ...c, muted: payload.muted } : c
        )
      );
    };

    const handleRelationshipUpdated = (payload: RelationshipUpdatedPayload) => {
      const myId = currentUserIdRef.current;
      const otherId =
        payload.userOneId === myId
          ? payload.userTwoId
          : payload.userTwoId === myId
            ? payload.userOneId
            : null;
      const isBlocked = payload.relationshipStatus === "blocked";

      setChats((prev) =>
        prev.map((c) => {
          const matches =
            payload.conversationIds.includes(c.id) ||
            (c.type === "private" && otherId && c.participant?.id === otherId);
          if (!matches) return c;
          return {
            ...c,
            relationshipStatus: payload.relationshipStatus,
            requestStatus: payload.requestStatus,
            blockedBy: payload.blockedBy,
            online: isBlocked ? false : c.online,
            participant: c.participant
              ? {
                  ...c.participant,
                  online: isBlocked ? false : c.participant.online,
                  lastSeen: isBlocked ? null : c.participant.lastSeen,
                }
              : null,
          };
        })
      );

      if (!isBlocked) {
        for (const convId of payload.conversationIds) {
          void getConversation(convId)
            .then((refreshed) => {
              setChats((prev) =>
                prev.map((c) => (c.id === refreshed.id ? refreshed : c))
              );
            })
            .catch(() => {});
        }
      }
    };

    const handleTypingStart = (payload: TypingPayload) => {
      if (payload.userId === currentUserIdRef.current) return;
      setTypingByConversation((prev) => ({
        ...prev,
        [payload.conversationId]: {
          ...(prev[payload.conversationId] ?? {}),
          [payload.userId]: payload.userName || "Typing",
        },
      }));
    };

    const handleTypingStop = (payload: TypingPayload) => {
      setTypingByConversation((prev) => {
        const current = prev[payload.conversationId];
        if (!current || !(payload.userId in current)) return prev;
        const next = { ...current };
        delete next[payload.userId];
        return { ...prev, [payload.conversationId]: next };
      });
    };

    const handleUserOnline = (payload: UserOnlinePayload) => {
      setChats((prev) =>
        prev.map((c) =>
          c.participant?.id === payload.userId &&
          c.relationshipStatus !== "blocked"
            ? {
                ...c,
                online: true,
                participant: { ...c.participant, online: true },
              }
            : c
        )
      );
      setParticipantsByConversation((prev) => {
        const next: Record<string, ConversationParticipant[]> = {};
        for (const [cid, list] of Object.entries(prev)) {
          next[cid] = list.map((p) =>
            p.id === payload.userId ? { ...p, online: true } : p
          );
        }
        return next;
      });
    };

    const handleUserOffline = (payload: UserOfflinePayload) => {
      setChats((prev) =>
        prev.map((c) =>
          c.participant?.id === payload.userId &&
          c.relationshipStatus !== "blocked"
            ? {
                ...c,
                online: false,
                participant: {
                  ...c.participant,
                  online: false,
                  lastSeen: payload.lastSeen,
                },
              }
            : c
        )
      );
      setParticipantsByConversation((prev) => {
        const next: Record<string, ConversationParticipant[]> = {};
        for (const [cid, list] of Object.entries(prev)) {
          next[cid] = list.map((p) =>
            p.id === payload.userId
              ? { ...p, online: false, lastSeen: payload.lastSeen }
              : p
          );
        }
        return next;
      });
    };

    const handleGroupUpdated = (payload: GroupUpdatedPayload) => {
      setChats((prev) =>
        prev.map((c) =>
          c.id === payload.conversationId
            ? {
                ...c,
                ...payload.conversation,
                pinned: c.pinned,
                muted: c.muted,
              }
            : c
        )
      );
    };

    const handleGroupMemberAdded = (payload: GroupMemberAddedPayload) => {
      setParticipantsByConversation((prev) => ({
        ...prev,
        [payload.conversationId]: payload.participants,
      }));
      setChats((prev) =>
        prev.map((c) =>
          c.id === payload.conversationId
            ? { ...c, memberCount: payload.participants.length }
            : c
        )
      );
    };

    const handleGroupMemberRemoved = (payload: GroupMemberRemovedPayload) => {
      if (payload.userId === currentUserIdRef.current || payload.groupDeleted) {
        removeConversationFromState(payload.conversationId);
        return;
      }
      setParticipantsByConversation((prev) => {
        const list = prev[payload.conversationId];
        if (!list) return prev;
        return {
          ...prev,
          [payload.conversationId]: list.filter((p) => p.id !== payload.userId),
        };
      });
      setChats((prev) =>
        prev.map((c) =>
          c.id === payload.conversationId
            ? { ...c, memberCount: Math.max(0, c.memberCount - 1) }
            : c
        )
      );
    };

    const handleGroupMemberRoleUpdated = (
      payload: GroupMemberRoleUpdatedPayload
    ) => {
      setParticipantsByConversation((prev) => {
        const list = prev[payload.conversationId];
        if (!list) return prev;
        return {
          ...prev,
          [payload.conversationId]: list.map((p) =>
            p.id === payload.userId ? { ...p, role: payload.role } : p
          ),
        };
      });
      if (payload.userId === currentUserIdRef.current) {
        setChats((prev) =>
          prev.map((c) =>
            c.id === payload.conversationId
              ? { ...c, currentUserRole: payload.role }
              : c
          )
        );
      }
    };

    void connectWithToken();

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);
    socket.on(SOCKET_EVENTS.MESSAGE_NEW, handleNewMessage);
    socket.on(SOCKET_EVENTS.MESSAGE_UPDATED, handleMessageUpdated);
    socket.on(SOCKET_EVENTS.MESSAGE_DELETED, handleMessageDeleted);
    socket.on(SOCKET_EVENTS.MESSAGE_STATUS, handleMessageStatus);
    socket.on(SOCKET_EVENTS.CONVERSATION_READ, handleConversationRead);
    socket.on(SOCKET_EVENTS.CONVERSATION_DELETED, handleConversationDeleted);
    socket.on(
      SOCKET_EVENTS.CONVERSATION_REQUEST_UPDATED,
      handleConversationRequestUpdated
    );
    socket.on(
      SOCKET_EVENTS.CONVERSATION_MUTE_UPDATED,
      handleConversationMuteUpdated
    );
    socket.on(SOCKET_EVENTS.RELATIONSHIP_UPDATED, handleRelationshipUpdated);
    socket.on(SOCKET_EVENTS.TYPING_START, handleTypingStart);
    socket.on(SOCKET_EVENTS.TYPING_STOP, handleTypingStop);
    socket.on(SOCKET_EVENTS.USER_ONLINE, handleUserOnline);
    socket.on(SOCKET_EVENTS.USER_OFFLINE, handleUserOffline);
    socket.on(SOCKET_EVENTS.GROUP_UPDATED, handleGroupUpdated);
    socket.on(SOCKET_EVENTS.GROUP_MEMBER_ADDED, handleGroupMemberAdded);
    socket.on(SOCKET_EVENTS.GROUP_MEMBER_REMOVED, handleGroupMemberRemoved);
    socket.on(
      SOCKET_EVENTS.GROUP_MEMBER_ROLE_UPDATED,
      handleGroupMemberRoleUpdated
    );

    const appStateSub = AppState.addEventListener(
      "change",
      (nextState: AppStateStatus) => {
        if (nextState === "active") {
          if (!socket.connected) {
            setConnectionStatus("reconnecting");
            void connectWithToken();
          } else {
            void syncAfterReconnect();
          }
        }
      }
    );

    return () => {
      cancelled = true;
      appStateSub.remove();
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
      socket.off(SOCKET_EVENTS.MESSAGE_NEW, handleNewMessage);
      socket.off(SOCKET_EVENTS.MESSAGE_UPDATED, handleMessageUpdated);
      socket.off(SOCKET_EVENTS.MESSAGE_DELETED, handleMessageDeleted);
      socket.off(SOCKET_EVENTS.MESSAGE_STATUS, handleMessageStatus);
      socket.off(SOCKET_EVENTS.CONVERSATION_READ, handleConversationRead);
      socket.off(SOCKET_EVENTS.CONVERSATION_DELETED, handleConversationDeleted);
      socket.off(
        SOCKET_EVENTS.CONVERSATION_REQUEST_UPDATED,
        handleConversationRequestUpdated
      );
      socket.off(
        SOCKET_EVENTS.CONVERSATION_MUTE_UPDATED,
        handleConversationMuteUpdated
      );
      socket.off(SOCKET_EVENTS.RELATIONSHIP_UPDATED, handleRelationshipUpdated);
      socket.off(SOCKET_EVENTS.TYPING_START, handleTypingStart);
      socket.off(SOCKET_EVENTS.TYPING_STOP, handleTypingStop);
      socket.off(SOCKET_EVENTS.USER_ONLINE, handleUserOnline);
      socket.off(SOCKET_EVENTS.USER_OFFLINE, handleUserOffline);
      socket.off(SOCKET_EVENTS.GROUP_UPDATED, handleGroupUpdated);
      socket.off(SOCKET_EVENTS.GROUP_MEMBER_ADDED, handleGroupMemberAdded);
      socket.off(SOCKET_EVENTS.GROUP_MEMBER_REMOVED, handleGroupMemberRemoved);
      socket.off(
        SOCKET_EVENTS.GROUP_MEMBER_ROLE_UPDATED,
        handleGroupMemberRoleUpdated
      );
      disconnectSocket();
    };
  }, [authStatus, currentUser, removeConversationFromState, syncAfterReconnect]);

  const openConversation = useCallback(async (conversationId: string) => {
    setActiveConversationId(conversationId);
    joinConversationRoom(conversationId);

    const targetChat = chatsRef.current.find((c) => c.id === conversationId);
    setChats((prev) =>
      prev.map((c) =>
        c.id === conversationId ? { ...c, unreadCount: 0 } : c
      )
    );

    const hasCached = Boolean(messagesRef.current[conversationId]?.length);
    if (!hasCached) {
      setLoadingMessagesFor(conversationId);
    }

    try {
      const [{ items, pagination }, participants, callHistory] =
        await Promise.all([
          getMessages(conversationId, { limit: 50 }),
          targetChat?.type === "group"
            ? getConversationParticipants(conversationId).catch(() => null)
            : Promise.resolve(null),
          getConversationCalls(conversationId, { limit: 50 }).catch(() => null),
        ]);

      lastSyncAtRef.current = Date.now();
      for (const item of items) {
        countedRequestMsgIdsRef.current.add(item.id);
      }

      setMessages((prev) => ({
        ...prev,
        [conversationId]: mergeMessagesWithServerPage(
          prev[conversationId] ?? [],
          items
        ),
      }));

      setMessagePagination((prev) => ({
        ...prev,
        [conversationId]: {
          page: pagination.page,
          totalPages: pagination.totalPages,
        },
      }));

      if (participants) {
        setParticipantsByConversation((prev) => ({
          ...prev,
          [conversationId]: participants,
        }));
      }

      if (callHistory) {
        setCallsByConversation((prev) => {
          const existing = prev[conversationId] ?? [];
          const serverIds = new Set(callHistory.items.map((c) => c.id));
          const pendingLocal = existing.filter((c) => !serverIds.has(c.id));
          return {
            ...prev,
            [conversationId]: [...pendingLocal, ...callHistory.items],
          };
        });
      }

      if (targetChat && targetChat.unreadCount > 0) {
        await markConversationRead(conversationId).catch(() => {});
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to load conversation"
      );
    } finally {
      setLoadingMessagesFor((curr) =>
        curr === conversationId ? null : curr
      );
    }
  }, [setActiveConversationId]);

  const loadOlderMessages = useCallback(
    async (conversationId: string) => {
      const pag = messagePagination[conversationId];
      if (!pag || pag.page >= pag.totalPages || loadingOlderFor === conversationId) {
        return;
      }

      setLoadingOlderFor(conversationId);
      try {
        const nextPage = pag.page + 1;
        const { items, pagination } = await getMessages(conversationId, {
          page: nextPage,
          limit: 50,
        });

        setMessages((prev) => {
          const existing = prev[conversationId] ?? [];
          const existingIds = new Set(existing.map((m) => m.id));
          const older = items.filter((m) => !existingIds.has(m.id));
          return {
            ...prev,
            [conversationId]: [...older, ...existing],
          };
        });

        setMessagePagination((prev) => ({
          ...prev,
          [conversationId]: {
            page: pagination.page,
            totalPages: pagination.totalPages,
          },
        }));
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : "Failed to load older messages"
        );
      } finally {
        setLoadingOlderFor((curr) =>
          curr === conversationId ? null : curr
        );
      }
    },
    [loadingOlderFor, messagePagination]
  );

  const validateCanSend = (
    chat: Chat,
    charCount: number
  ): string | null => {
    if (!currentUser) return "Not signed in";
    if (chat.type !== "private") return null;

    if (
      chat.relationshipStatus === "blocked" ||
      chat.requestStatus === "rejected"
    ) {
      return "Messaging is disabled because this conversation is blocked.";
    }
    if (isIncomingMessageRequest(chat, currentUser.id)) {
      return "Accept the message request before replying.";
    }
    if (isOutgoingMessageRequest(chat, currentUser.id)) {
      const quota = getOutgoingRequestQuota(chat);
      if (quota.messagesRemaining <= 0) {
        return `Message request limit reached (max ${MESSAGE_REQUEST_MAX_MESSAGES} messages before acceptance).`;
      }
      if (charCount > quota.charsRemaining) {
        return `Message request limit reached (max ${MESSAGE_REQUEST_MAX_CHARS} combined characters before acceptance).`;
      }
    }
    return null;
  };

  const reconcileOptimisticMessage = (
    conversationId: string,
    tempId: string,
    saved: Message,
    charCount: number
  ) => {
    const shouldCount = !countedRequestMsgIdsRef.current.has(saved.id);
    if (shouldCount) {
      countedRequestMsgIdsRef.current.add(saved.id);
    }

    setMessages((prev) => {
      const withoutTemp = (prev[conversationId] ?? []).filter(
        (m) => m.id !== tempId
      );
      return {
        ...prev,
        [conversationId]: upsertMessageList(withoutTemp, saved),
      };
    });

    if (shouldCount) {
      setChats((prev) =>
        prev.map((c) => {
          if (
            c.id !== conversationId ||
            c.type !== "private" ||
            c.requestStatus !== "pending"
          ) {
            return c;
          }
          return {
            ...c,
            requestMessageCount: (c.requestMessageCount ?? 0) + 1,
            requestCharCount: (c.requestCharCount ?? 0) + charCount,
          };
        })
      );
    }
  };

  const sendTextMessage = useCallback(
    async (conversationId: string, content: string, replyToId?: string) => {
      const chat = chatsRef.current.find((c) => c.id === conversationId);
      if (!chat || !currentUser || !content.trim()) return;

      const trimmed = content.trim();
      const charCount = countMessageChars(trimmed);
      const errorMsg = validateCanSend(chat, charCount);
      if (errorMsg) {
        setErrorBanner(errorMsg);
        return;
      }

      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const now = new Date().toISOString();

      const optimistic: Message = {
        id: tempId,
        conversationId,
        senderId: currentUser.id,
        replyToId: replyToId ?? null,
        content: trimmed,
        messageType: "text",
        status: "sending",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      setMessages((prev) => ({
        ...prev,
        [conversationId]: [...(prev[conversationId] ?? []), optimistic],
      }));
      setChats((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? { ...c, lastMessage: trimmed, lastMessageAt: now, unreadCount: 0 }
            : c
        )
      );

      const socket = getSocket();
      if (socket.connected) {
        await new Promise<void>((resolve) => {
          emitMessageSend(
            { conversationId, content: trimmed, replyToId },
            (ack) => {
              if (ack.ok && ack.data) {
                reconcileOptimisticMessage(
                  conversationId,
                  tempId,
                  ack.data,
                  countMessageChars(ack.data.content)
                );
              } else {
                setMessages((prev) => ({
                  ...prev,
                  [conversationId]: (prev[conversationId] ?? []).filter(
                    (m) => m.id !== tempId
                  ),
                }));
                setErrorBanner(ack.error || "Failed to send message");
              }
              resolve();
            }
          );
        });
      } else {
        try {
          const saved = await sendMessage(conversationId, {
            content: trimmed,
            replyToId,
          });
          reconcileOptimisticMessage(
            conversationId,
            tempId,
            saved,
            countMessageChars(saved.content)
          );
        } catch (err) {
          setMessages((prev) => ({
            ...prev,
            [conversationId]: (prev[conversationId] ?? []).filter(
              (m) => m.id !== tempId
            ),
          }));
          setErrorBanner(
            err instanceof Error ? err.message : "Failed to send message"
          );
        }
      }
    },
    [currentUser]
  );

  const sendVoiceNote = useCallback(
    async (
      conversationId: string,
      draft: VoiceDraftPayload,
      replyToId?: string
    ) => {
      const chat = chatsRef.current.find((c) => c.id === conversationId);
      if (!chat || !currentUser) return;

      const errorMsg = validateCanSend(chat, 0);
      if (errorMsg) {
        setErrorBanner(errorMsg);
        throw new Error(errorMsg);
      }

      const tempId = `temp-voice-${Date.now()}`;
      const now = new Date().toISOString();
      const optimistic: Message = {
        id: tempId,
        conversationId,
        senderId: currentUser.id,
        replyToId: replyToId ?? null,
        content: "Voice message",
        messageType: "voice",
        localUri: draft.uri,
        voice: {
          id: tempId,
          mimeType: draft.mimeType,
          durationMs: draft.durationMs,
          byteSize: draft.byteSize ?? 0,
          waveform: draft.waveform,
          url: "",
        },
        status: "sending",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      setMessages((prev) => ({
        ...prev,
        [conversationId]: [...(prev[conversationId] ?? []), optimistic],
      }));
      setChats((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                lastMessage: "Voice message",
                lastMessageAt: now,
                unreadCount: 0,
              }
            : c
        )
      );

      try {
        const saved = await sendVoiceMessage(conversationId, {
          uri: draft.uri,
          mimeType: draft.mimeType,
          durationMs: draft.durationMs,
          waveform: draft.waveform,
          replyToId,
        });
        reconcileOptimisticMessage(conversationId, tempId, saved, 0);
      } catch (err) {
        setMessages((prev) => ({
          ...prev,
          [conversationId]: (prev[conversationId] ?? []).filter(
            (m) => m.id !== tempId
          ),
        }));
        const msg =
          err instanceof Error ? err.message : "Failed to send voice message";
        setErrorBanner(msg);
        throw err;
      }
    },
    [currentUser]
  );

  const sendAttachment = useCallback(
    async (
      conversationId: string,
      draft: AttachmentDraftPayload,
      replyToId?: string
    ) => {
      const chat = chatsRef.current.find((c) => c.id === conversationId);
      if (!chat || !currentUser) return;

      const errorMsg = validateCanSend(chat, 0);
      if (errorMsg) {
        setErrorBanner(errorMsg);
        throw new Error(errorMsg);
      }

      const isImage = draft.mimeType.startsWith("image/");
      const tempId = `temp-att-${Date.now()}`;
      const now = new Date().toISOString();
      const optimistic: Message = {
        id: tempId,
        conversationId,
        senderId: currentUser.id,
        replyToId: replyToId ?? null,
        content: draft.fileName,
        messageType: isImage ? "image" : "file",
        localUri: draft.uri,
        attachment: {
          id: tempId,
          fileName: draft.fileName,
          mimeType: draft.mimeType,
          byteSize: draft.byteSize ?? 0,
          url: "",
        },
        status: "sending",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      setMessages((prev) => ({
        ...prev,
        [conversationId]: [...(prev[conversationId] ?? []), optimistic],
      }));
      setChats((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                lastMessage: draft.fileName,
                lastMessageAt: now,
                unreadCount: 0,
              }
            : c
        )
      );

      try {
        const saved = await sendAttachmentMessage(conversationId, {
          uri: draft.uri,
          fileName: draft.fileName,
          mimeType: draft.mimeType,
          replyToId,
        });
        reconcileOptimisticMessage(conversationId, tempId, saved, 0);
      } catch (err) {
        setMessages((prev) => ({
          ...prev,
          [conversationId]: (prev[conversationId] ?? []).filter(
            (m) => m.id !== tempId
          ),
        }));
        const msg =
          err instanceof Error ? err.message : "Failed to send attachment";
        setErrorBanner(msg);
        throw err;
      }
    },
    [currentUser]
  );

  const editMessageById = useCallback(
    async (messageId: string, content: string) => {
      const updated = await editMessage(messageId, content);
      setMessages((prev) => ({
        ...prev,
        [updated.conversationId]: (prev[updated.conversationId] ?? []).map((m) =>
          m.id === updated.id ? updated : m
        ),
      }));
    },
    []
  );

  const deleteMessageById = useCallback(async (messageId: string) => {
    const deleted = await deleteMessage(messageId);
    setMessages((prev) => ({
      ...prev,
      [deleted.conversationId]: (prev[deleted.conversationId] ?? []).map((m) =>
        m.id === deleted.id ? deleted : m
      ),
    }));
  }, []);

  const togglePin = useCallback(
    async (conversationId: string, pinned: boolean) => {
      await pinConversation(conversationId, pinned);
      setChats((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, pinned } : c))
      );
    },
    []
  );

  const toggleMute = useCallback(
    async (conversationId: string, muted: boolean) => {
      await muteConversation(conversationId, muted);
      setChats((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, muted } : c))
      );
    },
    []
  );

  const acceptRequest = useCallback(async (conversationId: string) => {
    const updated = await acceptMessageRequest(conversationId);
    setChats((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c))
    );
  }, []);

  const rejectRequest = useCallback(
    async (conversationId: string) => {
      await rejectMessageRequest(conversationId);
      removeConversationFromState(conversationId);
    },
    [removeConversationFromState]
  );

  const blockUserById = useCallback(async (targetUserId: string) => {
    const result = await blockUser(targetUserId);
    setChats((prev) =>
      prev.map((c) =>
        result.conversationIds.includes(c.id) ||
        (c.type === "private" && c.participant?.id === targetUserId)
          ? {
              ...c,
              relationshipStatus: result.relationshipStatus,
              requestStatus: result.requestStatus,
              blockedBy: result.blockedBy,
              online: false,
              participant: c.participant
                ? { ...c.participant, online: false, lastSeen: null }
                : null,
            }
          : c
      )
    );
  }, []);

  const unblockUserById = useCallback(async (targetUserId: string) => {
    const result = await unblockUser(targetUserId);
    setChats((prev) =>
      prev.map((c) =>
        result.conversationIds.includes(c.id) ||
        (c.type === "private" && c.participant?.id === targetUserId)
          ? {
              ...c,
              relationshipStatus: result.relationshipStatus,
              requestStatus: result.requestStatus,
              blockedBy: null,
            }
          : c
      )
    );
    for (const convId of result.conversationIds) {
      void getConversation(convId)
        .then((refreshed) => {
          setChats((prev) =>
            prev.map((c) => (c.id === refreshed.id ? refreshed : c))
          );
        })
        .catch(() => {});
    }
  }, []);

  const deleteConversationForMe = useCallback(
    async (conversationId: string) => {
      await deleteConversation(conversationId);
      removeConversationFromState(conversationId);
    },
    [removeConversationFromState]
  );

  const leaveGroupById = useCallback(
    async (conversationId: string) => {
      await leaveGroup(conversationId);
      removeConversationFromState(conversationId);
    },
    [removeConversationFromState]
  );

  const deleteGroupById = useCallback(
    async (conversationId: string) => {
      await deleteGroup(conversationId);
      removeConversationFromState(conversationId);
    },
    [removeConversationFromState]
  );

  const upsertConversation = useCallback((chat: Chat) => {
    setChats((prev) => {
      const exists = prev.some((c) => c.id === chat.id);
      if (exists) {
        return prev.map((c) => (c.id === chat.id ? chat : c));
      }
      return [chat, ...prev];
    });
  }, []);

  const setParticipantsForConversation = useCallback(
    (conversationId: string, participants: ConversationParticipant[]) => {
      setParticipantsByConversation((prev) => ({
        ...prev,
        [conversationId]: participants,
      }));
    },
    []
  );

  const recordFinalizedCall = useCallback((call: CallRecord) => {
    setCallsByConversation((prev) => {
      const existing = prev[call.conversationId] ?? [];
      const filtered = existing.filter((c) => c.id !== call.id);
      return {
        ...prev,
        [call.conversationId]: [call, ...filtered],
      };
    });
  }, []);

  const setTyping = useCallback((conversationId: string, isTyping: boolean) => {
    if (isTyping) {
      emitTypingStart(conversationId);
    } else {
      emitTypingStop(conversationId);
    }
  }, []);

  const toggleSoundsMuted = useCallback(async () => {
    const next = !soundsMuted;
    setSoundsMuted(next);
    await setSoundsMutedPreference(next);
  }, [soundsMuted]);

  return (
    <ChatContext.Provider
      value={{
        chats,
        isLoadingChats,
        isRefreshingChats,
        messages,
        messagePagination,
        loadingMessagesFor,
        loadingOlderFor,
        participantsByConversation,
        callsByConversation,
        typingByConversation,
        connectionStatus,
        activeConversationId,
        mutedConversationIds,
        soundsMuted,
        errorBanner,
        clearErrorBanner: () => setErrorBanner(null),
        setActiveConversationId,
        refreshConversations,
        openConversation,
        loadOlderMessages,
        sendTextMessage,
        sendVoiceNote,
        sendAttachment,
        editMessageById,
        deleteMessageById,
        togglePin,
        toggleMute,
        acceptRequest,
        rejectRequest,
        blockUserById,
        unblockUserById,
        deleteConversationForMe,
        leaveGroupById,
        deleteGroupById,
        upsertConversation,
        setParticipantsForConversation,
        recordFinalizedCall,
        setTyping,
        toggleSoundsMuted,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error("useChat must be used within a ChatProvider");
  }
  return ctx;
}
