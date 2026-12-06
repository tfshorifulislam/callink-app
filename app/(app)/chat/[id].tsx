import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Edit3,
  Info,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Search,
  Share2,
  Trash2,
  UserCheck,
  UserX,
  Video,
  X,
} from "lucide-react-native";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AttachmentBubble } from "../../../src/components/AttachmentBubble";
import { Avatar } from "../../../src/components/Avatar";
import { ChatWallpaper } from "../../../src/components/ChatWallpaper";
import { MessageComposer } from "../../../src/components/MessageComposer";
import { VoiceMessageBubble } from "../../../src/components/VoiceMessageBubble";
import {
  getCallTimelineTimestamp,
  getTimelineCallPresentation,
  isFinalizedCall,
} from "../../../src/lib/helpers/callDisplay";
import {
  getCallDisabledReasonForChat,
  isIncomingMessageRequest,
  isOutgoingMessageRequest,
  isPrivateChatBlocked,
  MESSAGE_REQUEST_MAX_CHARS,
  MESSAGE_REQUEST_MAX_MESSAGES,
} from "../../../src/lib/helpers/messageRequest";
import { useAuth } from "../../../src/providers/AuthProvider";
import { useCall } from "../../../src/providers/CallProvider";
import { useChat } from "../../../src/providers/ChatProvider";
import { useTheme } from "../../../src/providers/ThemeProvider";
import type { CallRecord, Message } from "../../../src/types/chat";

type TimelineItem =
  | { kind: "message"; id: string; timestamp: string; message: Message }
  | { kind: "call"; id: string; timestamp: string; call: CallRecord };

function formatBubbleTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatLastSeen(iso?: string | null): string {
  if (!iso) return "Offline";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Offline";
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (diffMin < 1) return "Last seen just now";
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;
  return `Last seen ${date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  })} ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversationId = typeof id === "string" ? id : "";
  const router = useRouter();
  const { colors, resolvedTheme } = useTheme();
  const { user } = useAuth();
  const {
    chats,
    messages,
    messagePagination,
    loadingMessagesFor,
    loadingOlderFor,
    participantsByConversation,
    callsByConversation,
    typingByConversation,
    openConversation,
    loadOlderMessages,
    sendTextMessage,
    sendVoiceNote,
    sendAttachment,
    editMessageById,
    deleteMessageById,
    acceptRequest,
    rejectRequest,
    unblockUserById,
    setTyping,
  } = useChat();
  const {
    startDirectCall,
    startGroupCall,
    joinGroupCall,
    activeCallsByConversation,
  } = useCall();

  const chat = useMemo(
    () => chats.find((c) => c.id === conversationId) ?? null,
    [chats, conversationId]
  );

  const listRef = useRef<FlatList<TimelineItem>>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    if (conversationId) {
      void openConversation(conversationId);
    }
  }, [conversationId, openConversation]);

  const currentUserId = user?.id ?? "";
  const conversationMessages = messages[conversationId] ?? [];
  const conversationCalls = callsByConversation[conversationId] ?? [];
  const participants = participantsByConversation[conversationId] ?? [];
  const typingNames = useMemo(
    () => Object.values(typingByConversation[conversationId] ?? {}),
    [typingByConversation, conversationId]
  );
  const pagination = messagePagination[conversationId];
  const hasMore = Boolean(pagination && pagination.page < pagination.totalPages);
  const isLoadingMessages = loadingMessagesFor === conversationId;
  const isLoadingOlder = loadingOlderFor === conversationId;
  const activeGroupCall = activeCallsByConversation[conversationId] ?? null;

  const participantMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of participants) {
      map.set(p.id, p.name);
    }
    if (chat?.type === "private" && chat.participant) {
      map.set(chat.participant.id, chat.participant.name);
    }
    if (user) {
      map.set(user.id, user.name);
    }
    return map;
  }, [participants, chat, user]);

  const messageMap = useMemo(() => {
    const map = new Map<string, Message>();
    for (const m of conversationMessages) {
      map.set(m.id, m);
    }
    return map;
  }, [conversationMessages]);

  const timeline = useMemo<TimelineItem[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const msgItems: TimelineItem[] = conversationMessages
      .filter((m) => {
        if (!q) return true;
        return (
          (m.content ?? "").toLowerCase().includes(q) ||
          (m.attachment?.fileName ?? "").toLowerCase().includes(q)
        );
      })
      .map((m) => ({
        kind: "message",
        id: `m_${m.id}`,
        timestamp: m.createdAt,
        message: m,
      }));

    const callItems: TimelineItem[] = q
      ? []
      : conversationCalls
          .filter(isFinalizedCall)
          .map((c) => ({
            kind: "call",
            id: `c_${c.id}`,
            timestamp: getCallTimelineTimestamp(c),
            call: c,
          }));

    return [...msgItems, ...callItems].sort(
      (a, b) =>
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
  }, [conversationMessages, conversationCalls, searchQuery]);

  const incomingRequest = chat
    ? isIncomingMessageRequest(chat, currentUserId)
    : false;
  const outgoingRequest = chat
    ? isOutgoingMessageRequest(chat, currentUserId)
    : false;
  const isBlocked = chat ? isPrivateChatBlocked(chat) : false;
  const blockedByMe = Boolean(chat?.blockedBy && chat.blockedBy === currentUserId);
  const callDisabledReason = chat ? getCallDisabledReasonForChat(chat) : null;

  const requestMessagesUsed = chat?.requestMessageCount ?? 0;
  const requestCharsUsed = chat?.requestCharCount ?? 0;
  const outgoingLimitReached =
    outgoingRequest &&
    (requestMessagesUsed >= MESSAGE_REQUEST_MAX_MESSAGES ||
      requestCharsUsed >= MESSAGE_REQUEST_MAX_CHARS);

  const composerDisabled = incomingRequest || isBlocked || outgoingLimitReached;
  const composerDisabledReason = incomingRequest
    ? "Accept or reject this message request first."
    : isBlocked
      ? "Messaging is disabled for this conversation."
      : outgoingLimitReached
        ? "Message request limit reached. Wait for acceptance."
        : null;

  const headerSubtitle = useMemo(() => {
    if (!chat) return "";
    if (typingNames.length > 0) {
      if (chat.type === "group") {
        return `${typingNames.slice(0, 2).join(", ")} typing...`;
      }
      return "typing...";
    }
    if (chat.type === "group") {
      const count = participants.length || chat.memberCount || 0;
      return count > 0 ? `${count} members` : "Group chat";
    }
    if (chat.online || chat.participant?.online) return "Online";
    return formatLastSeen(chat.participant?.lastSeen);
  }, [chat, typingNames, participants.length]);

  const handleStartCall = (callType: "audio" | "video") => {
    if (!chat) return;
    if (callDisabledReason) {
      Alert.alert("Call Unavailable", callDisabledReason);
      return;
    }
    if (chat.type === "group") {
      if (activeGroupCall) {
        void joinGroupCall({
          callId: activeGroupCall.callId,
          conversationId: chat.id,
        });
      } else {
        void startGroupCall(chat.id, callType);
      }
      return;
    }
    if (!chat.participant) {
      Alert.alert("Call Unavailable", "Recipient details are not loaded yet.");
      return;
    }
    void startDirectCall(chat.id, callType, {
      id: chat.participant.id,
      name: chat.participant.name,
      username: chat.participant.username,
      avatarUrl: chat.participant.avatarUrl,
    });
  };

  const handleAcceptRequest = async () => {
    if (!chat || actionBusy) return;
    setActionBusy(true);
    try {
      await acceptRequest(chat.id);
    } catch (err) {
      Alert.alert(
        "Unable to Accept",
        err instanceof Error ? err.message : "Please try again."
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleRejectRequest = () => {
    if (!chat || actionBusy) return;
    Alert.alert(
      "Reject Message Request",
      `Rejecting will block ${chat.name} from messaging or calling you.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reject",
          style: "destructive",
          onPress: () => {
            setActionBusy(true);
            void rejectRequest(chat.id)
              .then(() => {
                router.back();
              })
              .catch((err) => {
                Alert.alert(
                  "Error",
                  err instanceof Error ? err.message : "Failed to reject request."
                );
              })
              .finally(() => setActionBusy(false));
          },
        },
      ]
    );
  };

  const handleUnblock = async () => {
    if (!chat?.participant?.id || actionBusy) return;
    setActionBusy(true);
    try {
      await unblockUserById(chat.participant.id);
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Failed to unblock user."
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingMessage) return;
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    try {
      await editMessageById(editingMessage.id, trimmed);
      setEditingMessage(null);
      setEditDraft("");
    } catch (err) {
      Alert.alert(
        "Edit Failed",
        err instanceof Error ? err.message : "Could not edit message."
      );
    }
  };

  const renderMessageBubble = (msg: Message) => {
    const isMine = msg.senderId === currentUserId;
    const isDeleted = Boolean(msg.deletedAt);
    const senderName = participantMap.get(msg.senderId) ?? "Member";
    const repliedMsg = msg.replyToId ? messageMap.get(msg.replyToId) : undefined;
    const isVoice = msg.messageType === "voice" || Boolean(msg.voice);
    const hasAttachment = Boolean(msg.attachment);
    const isImage =
      msg.messageType === "image" ||
      Boolean(msg.attachment?.mimeType?.startsWith("image/"));

    const bubbleBg = isMine
      ? colors.brand
      : resolvedTheme === "dark"
        ? colors.surface
        : "#FFFFFF";
    const textColor = isMine ? "#101820" : colors.foreground;
    const metaColor = isMine ? "rgba(16,24,32,0.72)" : colors.mutedForeground;
    const wasEdited =
      !isDeleted && msg.updatedAt && msg.updatedAt !== msg.createdAt;

    return (
      <View
        style={[
          styles.bubbleRow,
          isMine ? styles.bubbleRowMine : styles.bubbleRowTheirs,
        ]}
      >
        <Pressable
          onLongPress={() => {
            if (!isDeleted) setSelectedMessage(msg);
          }}
          style={[
            styles.bubble,
            {
              backgroundColor: bubbleBg,
              borderColor: isMine ? "transparent" : colors.border,
              borderWidth: isMine ? 0 : 1,
            },
          ]}
        >
          {chat?.type === "group" && !isMine ? (
            <Text style={[styles.senderLabel, { color: colors.primary }]}>
              {senderName}
            </Text>
          ) : null}

          {repliedMsg ? (
            <View
              style={[
                styles.replyBox,
                {
                  backgroundColor: isMine
                    ? "rgba(16,24,32,0.08)"
                    : colors.muted,
                  borderLeftColor: colors.primary,
                },
              ]}
            >
              <Text
                style={[styles.replyAuthor, { color: textColor }]}
                numberOfLines={1}
              >
                {participantMap.get(repliedMsg.senderId) ?? "Message"}
              </Text>
              <Text
                style={[styles.replySnippet, { color: metaColor }]}
                numberOfLines={1}
              >
                {repliedMsg.content || repliedMsg.attachment?.fileName || "Media"}
              </Text>
            </View>
          ) : null}

          {isDeleted ? (
            <Text style={[styles.deletedText, { color: metaColor }]}>
              This message was deleted
            </Text>
          ) : isVoice ? (
            <VoiceMessageBubble
              messageId={msg.id}
              voiceUrl={msg.voice?.url}
              localUri={msg.localUri}
              durationMs={msg.voice?.durationMs ?? 0}
              waveform={msg.voice?.waveform}
              isMine={isMine}
              isSending={msg.status === "sending"}
            />
          ) : hasAttachment && msg.attachment ? (
            <View>
              <AttachmentBubble
                attachment={msg.attachment}
                localUri={msg.localUri}
                isImage={isImage}
                isSending={msg.status === "sending"}
              />
              {msg.content && msg.content !== msg.attachment.fileName ? (
                <Text
                  style={[styles.messageText, { color: textColor, marginTop: 6 }]}
                >
                  {msg.content}
                </Text>
              ) : null}
            </View>
          ) : (
            <Text style={[styles.messageText, { color: textColor }]}>
              {msg.content}
            </Text>
          )}

          <View style={styles.metaRow}>
            {wasEdited ? (
              <Text style={[styles.metaText, { color: metaColor }]}>
                edited{" "}
              </Text>
            ) : null}
            <Text style={[styles.metaText, { color: metaColor }]}>
              {formatBubbleTime(msg.createdAt)}
            </Text>
            {isMine ? (
              <View style={styles.statusIcon}>
                {msg.status === "read" ? (
                  <CheckCheck size={13} color="#1E3A8A" />
                ) : msg.status === "delivered" ? (
                  <CheckCheck size={13} color={metaColor} />
                ) : (
                  <Check size={13} color={metaColor} />
                )}
              </View>
            ) : null}
          </View>
        </Pressable>
      </View>
    );
  };

  const renderCallEvent = (call: CallRecord) => {
    const info = getTimelineCallPresentation(call, currentUserId);
    const IconComp = info.isMissed
      ? PhoneMissed
      : info.direction === "outgoing"
        ? PhoneOutgoing
        : PhoneIncoming;

    return (
      <View style={styles.callEventWrap}>
        <View
          style={[
            styles.callEventPill,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <IconComp
            size={15}
            color={info.isMissed ? colors.destructive : colors.primary}
          />
          <View>
            <Text style={[styles.callEventTitle, { color: colors.foreground }]}>
              {info.title}
            </Text>
            <Text
              style={[
                styles.callEventSub,
                {
                  color: info.isMissed
                    ? colors.destructive
                    : colors.mutedForeground,
                },
              ]}
            >
              {info.subtitle} • {formatBubbleTime(getCallTimelineTimestamp(call))}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  if (!chat) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
      >
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Pressable onPress={() => router.back()} style={styles.iconBtn}>
            <ArrowLeft size={22} color={colors.foreground} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>
            Conversation
          </Text>
        </View>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={["top", "bottom"]}
    >
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <ArrowLeft size={22} color={colors.foreground} />
        </Pressable>

        <Pressable
          onPress={() => router.push(`/(app)/chat/details/${chat.id}`)}
          style={styles.headerIdentity}
        >
          <Avatar
            uri={chat.avatar}
            name={chat.name}
            size={40}
            online={chat.type === "private" && Boolean(chat.online)}
            isGroup={chat.type === "group"}
          />
          <View style={styles.headerTextCol}>
            <Text
              style={[styles.headerTitle, { color: colors.foreground }]}
              numberOfLines={1}
            >
              {chat.name}
            </Text>
            <Text
              style={[
                styles.headerSubtitle,
                {
                  color:
                    typingNames.length > 0 || chat.online
                      ? colors.primary
                      : colors.mutedForeground,
                },
              ]}
              numberOfLines={1}
            >
              {headerSubtitle}
            </Text>
          </View>
        </Pressable>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setSearchOpen((prev) => !prev)}
            style={styles.iconBtn}
          >
            <Search size={19} color={colors.foreground} />
          </Pressable>
          <Pressable
            onPress={() => handleStartCall("audio")}
            style={[styles.iconBtn, callDisabledReason ? styles.dimmed : null]}
          >
            <Phone size={19} color={colors.foreground} />
          </Pressable>
          <Pressable
            onPress={() => handleStartCall("video")}
            style={[styles.iconBtn, callDisabledReason ? styles.dimmed : null]}
          >
            <Video size={20} color={colors.foreground} />
          </Pressable>
          <Pressable
            onPress={() => router.push(`/(app)/chat/details/${chat.id}`)}
            style={styles.iconBtn}
          >
            <Info size={19} color={colors.foreground} />
          </Pressable>
        </View>
      </View>

      {searchOpen ? (
        <View
          style={[
            styles.searchBar,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}
        >
          <Search size={16} color={colors.mutedForeground} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search in conversation..."
            placeholderTextColor={colors.mutedForeground}
            style={[styles.searchInput, { color: colors.foreground }]}
            autoFocus
          />
          <Pressable
            onPress={() => {
              setSearchQuery("");
              setSearchOpen(false);
            }}
          >
            <X size={18} color={colors.mutedForeground} />
          </Pressable>
        </View>
      ) : null}

      {activeGroupCall ? (
        <Pressable
          onPress={() =>
            void joinGroupCall({
              callId: activeGroupCall.callId,
              conversationId: chat.id,
            })
          }
          style={[styles.activeCallBanner, { backgroundColor: colors.brand }]}
        >
          <Video size={16} color="#101820" />
          <Text style={styles.activeCallText}>
            Active group {activeGroupCall.callType} call • Tap to join
          </Text>
        </Pressable>
      ) : null}

      {outgoingRequest ? (
        <View
          style={[
            styles.requestStatusBanner,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}
        >
          <Text style={[styles.requestStatusText, { color: colors.foreground }]}>
            Message Request • {requestMessagesUsed}/{MESSAGE_REQUEST_MAX_MESSAGES}{" "}
            messages • {requestCharsUsed}/{MESSAGE_REQUEST_MAX_CHARS} chars
          </Text>
        </View>
      ) : null}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
      >
        <ChatWallpaper style={styles.flex}>
          {isLoadingMessages && timeline.length === 0 ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={colors.brand} />
            </View>
          ) : (
            <FlatList
              ref={listRef}
              data={timeline}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              onContentSizeChange={() => {
                if (!searchQuery && timeline.length > 0) {
                  listRef.current?.scrollToEnd({ animated: false });
                }
              }}
              ListHeaderComponent={
                hasMore ? (
                  <Pressable
                    onPress={() => void loadOlderMessages(conversationId)}
                    style={[
                      styles.loadOlderBtn,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                      },
                    ]}
                    disabled={isLoadingOlder}
                  >
                    {isLoadingOlder ? (
                      <ActivityIndicator size="small" color={colors.brand} />
                    ) : (
                      <Text
                        style={[
                          styles.loadOlderText,
                          { color: colors.foreground },
                        ]}
                      >
                        Load older messages
                      </Text>
                    )}
                  </Pressable>
                ) : null
              }
              renderItem={({ item }) =>
                item.kind === "message"
                  ? renderMessageBubble(item.message)
                  : renderCallEvent(item.call)
              }
              ListEmptyComponent={
                <View style={styles.emptyTimeline}>
                  <Text
                    style={[
                      styles.emptyTimelineText,
                      { color: colors.mutedForeground },
                    ]}
                  >
                    No messages yet. Say hello!
                  </Text>
                </View>
              }
            />
          )}
        </ChatWallpaper>

        {incomingRequest ? (
          <View
            style={[
              styles.incomingRequestCard,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.incomingTitle, { color: colors.foreground }]}>
              {chat.name} wants to message you
            </Text>
            <Text
              style={[styles.incomingSub, { color: colors.mutedForeground }]}
            >
              Accept to unlock unlimited messaging and audio/video calls.
            </Text>
            <View style={styles.incomingActions}>
              <Pressable
                onPress={handleRejectRequest}
                disabled={actionBusy}
                style={[
                  styles.requestBtn,
                  { backgroundColor: colors.muted, borderColor: colors.border },
                ]}
              >
                <UserX size={16} color={colors.destructive} />
                <Text
                  style={[styles.requestBtnText, { color: colors.destructive }]}
                >
                  Reject
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void handleAcceptRequest()}
                disabled={actionBusy}
                style={[styles.requestBtn, { backgroundColor: colors.brand }]}
              >
                <UserCheck size={16} color="#101820" />
                <Text style={[styles.requestBtnText, { color: "#101820" }]}>
                  Accept
                </Text>
              </Pressable>
            </View>
          </View>
        ) : isBlocked ? (
          <View
            style={[
              styles.blockedBanner,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.blockedText, { color: colors.mutedForeground }]}>
              {blockedByMe
                ? `You blocked ${chat.name}.`
                : "You cannot reply to this conversation."}
            </Text>
            {blockedByMe ? (
              <Pressable
                onPress={() => void handleUnblock()}
                disabled={actionBusy}
                style={[styles.unblockBtn, { backgroundColor: colors.brand }]}
              >
                <Text style={styles.unblockBtnText}>Unblock</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {editingMessage ? (
          <View
            style={[
              styles.editBar,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
              },
            ]}
          >
            <View style={styles.flex}>
              <Text style={[styles.editLabel, { color: colors.primary }]}>
                Editing message
              </Text>
              <TextInput
                value={editDraft}
                onChangeText={setEditDraft}
                style={[
                  styles.editInput,
                  { color: colors.foreground, borderColor: colors.border },
                ]}
                autoFocus
              />
            </View>
            <Pressable
              onPress={() => {
                setEditingMessage(null);
                setEditDraft("");
              }}
              style={styles.iconBtn}
            >
              <X size={18} color={colors.mutedForeground} />
            </Pressable>
            <Pressable
              onPress={() => void handleSaveEdit()}
              style={[styles.saveEditBtn, { backgroundColor: colors.brand }]}
            >
              <Check size={18} color="#101820" />
            </Pressable>
          </View>
        ) : (
          <MessageComposer
            onSendText={async (text) => {
              await sendTextMessage(conversationId, text, replyingTo?.id);
              setReplyingTo(null);
            }}
            onSendVoice={async (draft) => {
              await sendVoiceNote(conversationId, draft, replyingTo?.id);
              setReplyingTo(null);
            }}
            onSendAttachment={async (draft) => {
              await sendAttachment(conversationId, draft, replyingTo?.id);
              setReplyingTo(null);
            }}
            onTypingChange={(typing) => setTyping(conversationId, typing)}
            replyingTo={replyingTo}
            replySenderName={
              replyingTo
                ? participantMap.get(replyingTo.senderId) ?? "Message"
                : null
            }
            onCancelReply={() => setReplyingTo(null)}
            disabled={composerDisabled}
            disabledReason={composerDisabledReason}
            maxMessages={outgoingRequest ? MESSAGE_REQUEST_MAX_MESSAGES : null}
            usedMessages={requestMessagesUsed}
            maxCharacters={outgoingRequest ? MESSAGE_REQUEST_MAX_CHARS : null}
            usedCharacters={requestCharsUsed}
          />
        )}
      </KeyboardAvoidingView>

      <Modal
        visible={Boolean(selectedMessage)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedMessage(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setSelectedMessage(null)}
        >
          <View
            style={[
              styles.actionSheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <Pressable
              style={styles.sheetRow}
              onPress={() => {
                if (selectedMessage) setReplyingTo(selectedMessage);
                setSelectedMessage(null);
              }}
            >
              <Text style={[styles.sheetText, { color: colors.foreground }]}>
                Reply
              </Text>
            </Pressable>

            {selectedMessage?.content ? (
              <Pressable
                style={styles.sheetRow}
                onPress={() => {
                  const text = selectedMessage?.content;
                  setSelectedMessage(null);
                  if (text) {
                    void Share.share({ message: text }).catch(() => {});
                  }
                }}
              >
                <Share2 size={17} color={colors.foreground} />
                <Text style={[styles.sheetText, { color: colors.foreground }]}>
                  Share Text
                </Text>
              </Pressable>
            ) : null}

            {selectedMessage?.senderId === currentUserId &&
            selectedMessage.messageType === "text" ? (
              <Pressable
                style={styles.sheetRow}
                onPress={() => {
                  setEditingMessage(selectedMessage);
                  setEditDraft(selectedMessage.content ?? "");
                  setSelectedMessage(null);
                }}
              >
                <Edit3 size={17} color={colors.foreground} />
                <Text style={[styles.sheetText, { color: colors.foreground }]}>
                  Edit
                </Text>
              </Pressable>
            ) : null}

            {selectedMessage?.senderId === currentUserId ? (
              <Pressable
                style={styles.sheetRow}
                onPress={() => {
                  const target = selectedMessage;
                  setSelectedMessage(null);
                  if (!target) return;
                  void deleteMessageById(target.id).catch((err) => {
                    Alert.alert(
                      "Delete Failed",
                      err instanceof Error
                        ? err.message
                        : "Could not delete message."
                    );
                  });
                }}
              >
                <Trash2 size={17} color={colors.destructive} />
                <Text style={[styles.sheetText, { color: colors.destructive }]}>
                  Delete
                </Text>
              </Pressable>
            ) : null}
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 6,
  },
  iconBtn: {
    padding: 8,
    borderRadius: 10,
  },
  dimmed: { opacity: 0.4 },
  headerIdentity: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerTextCol: { flex: 1 },
  headerTitle: { fontSize: 16, fontWeight: "700" },
  headerSubtitle: { fontSize: 12, marginTop: 1 },
  headerActions: { flexDirection: "row", alignItems: "center" },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 4 },
  activeCallBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    gap: 8,
  },
  activeCallText: { fontSize: 13, fontWeight: "700", color: "#101820" },
  requestStatusBanner: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderBottomWidth: 1,
    alignItems: "center",
  },
  requestStatusText: { fontSize: 12, fontWeight: "600" },
  listContent: { paddingHorizontal: 12, paddingVertical: 14, gap: 8 },
  loadOlderBtn: {
    alignSelf: "center",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
  },
  loadOlderText: { fontSize: 12, fontWeight: "600" },
  emptyTimeline: { paddingTop: 48, alignItems: "center" },
  emptyTimelineText: { fontSize: 14 },
  bubbleRow: { flexDirection: "row", marginVertical: 2 },
  bubbleRowMine: { justifyContent: "flex-end" },
  bubbleRowTheirs: { justifyContent: "flex-start" },
  bubble: {
    maxWidth: "82%",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  senderLabel: { fontSize: 12, fontWeight: "700", marginBottom: 3 },
  replyBox: {
    borderLeftWidth: 3,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginBottom: 6,
  },
  replyAuthor: { fontSize: 11, fontWeight: "700" },
  replySnippet: { fontSize: 12 },
  messageText: { fontSize: 15, lineHeight: 20 },
  deletedText: { fontSize: 13, fontStyle: "italic" },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 4,
    gap: 3,
  },
  metaText: { fontSize: 10 },
  statusIcon: { marginLeft: 2 },
  callEventWrap: { alignItems: "center", marginVertical: 6 },
  callEventPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  callEventTitle: { fontSize: 13, fontWeight: "700" },
  callEventSub: { fontSize: 11 },
  incomingRequestCard: {
    padding: 14,
    borderTopWidth: 1,
    gap: 8,
  },
  incomingTitle: { fontSize: 15, fontWeight: "700" },
  incomingSub: { fontSize: 13 },
  incomingActions: { flexDirection: "row", gap: 10, marginTop: 4 },
  requestBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "transparent",
  },
  requestBtnText: { fontSize: 14, fontWeight: "700" },
  blockedBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  blockedText: { fontSize: 13, flex: 1 },
  unblockBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  unblockBtnText: { fontSize: 13, fontWeight: "700", color: "#101820" },
  editBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  editLabel: { fontSize: 11, fontWeight: "700", marginBottom: 4 },
  editInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 14,
  },
  saveEditBtn: {
    padding: 10,
    borderRadius: 12,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
    padding: 16,
  },
  actionSheet: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
  },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 15,
  },
  sheetText: { fontSize: 15, fontWeight: "600" },
});
