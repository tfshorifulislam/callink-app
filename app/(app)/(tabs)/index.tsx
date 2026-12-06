import { useRouter } from "expo-router";
import {
  Bell,
  BellOff,
  CheckCheck,
  Pin,
  PinOff,
  Search,
  SquarePen,
  Trash2,
  Users,
  X,
} from "lucide-react-native";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar } from "../../../src/components/Avatar";
import { CallinkWordmark } from "../../../src/components/brand/CallinkLogo";
import { markConversationRead } from "../../../src/lib/api/messagesApi";
import { getConnectionBannerInfo } from "../../../src/lib/helpers/connectionSync";
import {
  isIncomingMessageRequest,
  isOutgoingMessageRequest,
  isPrivateChatBlocked,
} from "../../../src/lib/helpers/messageRequest";
import { useAuth } from "../../../src/providers/AuthProvider";
import { useChat } from "../../../src/providers/ChatProvider";
import { useTheme } from "../../../src/providers/ThemeProvider";
import type { Chat } from "../../../src/types/chat";

function formatListTime(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
  }
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function ChatsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const {
    chats,
    isLoadingChats,
    isRefreshingChats,
    connectionStatus,
    errorBanner,
    clearErrorBanner,
    refreshConversations,
    togglePin,
    toggleMute,
    deleteConversationForMe,
  } = useChat();

  const [search, setSearch] = useState("");
  const [selectedForMenu, setSelectedForMenu] = useState<Chat | null>(null);

  const connectionBanner = getConnectionBannerInfo(connectionStatus);

  const visibleChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chats
      .filter((c) => !(user && isIncomingMessageRequest(c, user.id)))
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.username.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const pinDiff = Number(b.pinned) - Number(a.pinned);
        if (pinDiff !== 0) return pinDiff;
        return (
          new Date(b.lastMessageAt || b.updatedAt).getTime() -
          new Date(a.lastMessageAt || a.updatedAt).getTime()
        );
      });
  }, [chats, search, user]);

  const handleDelete = (chat: Chat) => {
    setSelectedForMenu(null);
    Alert.alert(
      "Delete conversation?",
      `Clear chat history with ${chat.name}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => void deleteConversationForMe(chat.id),
        },
      ]
    );
  };

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <View style={styles.header}>
        <CallinkWordmark markSize={34} />
        <Pressable
          onPress={() => router.push("/(app)/create-group")}
          style={[
            styles.headerIconBtn,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
          accessibilityLabel="Create group"
        >
          <Users size={18} color={colors.foreground} />
        </Pressable>
      </View>

      {connectionBanner ? (
        <View
          style={[
            styles.statusBanner,
            {
              backgroundColor:
                connectionBanner.tone === "red"
                  ? "rgba(220,38,38,0.12)"
                  : "rgba(245,158,11,0.14)",
            },
          ]}
        >
          <Text
            style={[
              styles.statusBannerText,
              {
                color:
                  connectionBanner.tone === "red"
                    ? colors.destructive
                    : colors.foreground,
              },
            ]}
          >
            {connectionBanner.label}
          </Text>
        </View>
      ) : null}

      {errorBanner ? (
        <Pressable onPress={clearErrorBanner} style={styles.errorBanner}>
          <Text style={[styles.errorText, { color: colors.destructive }]}>
            {errorBanner}
          </Text>
          <X size={14} color={colors.destructive} />
        </Pressable>
      ) : null}

      <View
        style={[
          styles.searchBar,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Search size={17} color={colors.mutedForeground} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search chats..."
          placeholderTextColor={colors.mutedForeground}
          style={[styles.searchInput, { color: colors.foreground }]}
        />
        {search ? (
          <Pressable onPress={() => setSearch("")} hitSlop={8}>
            <X size={16} color={colors.mutedForeground} />
          </Pressable>
        ) : null}
      </View>

      {isLoadingChats ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={visibleChats}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshingChats}
              onRefresh={() => void refreshConversations()}
              tintColor={colors.primary}
            />
          }
          contentContainerStyle={
            visibleChats.length === 0 ? styles.emptyContainer : styles.listContent
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                {search ? "No matching chats" : "No conversations yet"}
              </Text>
              <Text
                style={[styles.emptySub, { color: colors.mutedForeground }]}
              >
                {search
                  ? "Try a different name or username."
                  : "Tap the compose button to start messaging."}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isBlocked = isPrivateChatBlocked(item);
            const isOnline =
              item.type === "private" && !isBlocked && item.online;
            const isOutgoingReq = Boolean(
              user && isOutgoingMessageRequest(item, user.id)
            );
            const hasUnread = item.unreadCount > 0;

            return (
              <Pressable
                onPress={() => router.push(`/chat/${item.id}`)}
                onLongPress={() => setSelectedForMenu(item)}
                style={({ pressed }) => [
                  styles.chatRow,
                  {
                    backgroundColor: pressed ? colors.muted : colors.background,
                  },
                ]}
              >
                <Avatar
                  uri={item.avatar ?? item.participant?.avatarUrl}
                  name={item.name}
                  size={50}
                  online={isOnline}
                  isGroup={item.type === "group"}
                />

                <View style={styles.chatBody}>
                  <View style={styles.topRow}>
                    <Text
                      numberOfLines={1}
                      style={[styles.chatName, { color: colors.foreground }]}
                    >
                      {item.name}
                    </Text>
                    {isBlocked ? (
                      <View style={styles.blockedBadge}>
                        <Text style={styles.blockedBadgeText}>Blocked</Text>
                      </View>
                    ) : isOutgoingReq ? (
                      <View style={styles.reqBadge}>
                        <Text style={styles.reqBadgeText}>Request</Text>
                      </View>
                    ) : null}
                    {item.muted ? (
                      <BellOff size={13} color={colors.mutedForeground} />
                    ) : null}
                    {item.pinned ? (
                      <Pin size={13} color={colors.mutedForeground} />
                    ) : null}
                    <Text
                      style={[
                        styles.timeText,
                        {
                          color: hasUnread
                            ? colors.foreground
                            : colors.mutedForeground,
                          fontWeight: hasUnread ? "700" : "400",
                        },
                      ]}
                    >
                      {formatListTime(item.lastMessageAt)}
                    </Text>
                  </View>

                  <View style={styles.bottomRow}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.previewText,
                        {
                          color: hasUnread
                            ? colors.foreground
                            : colors.mutedForeground,
                          fontWeight: hasUnread ? "600" : "400",
                        },
                      ]}
                    >
                      {item.lastMessage || "No messages yet"}
                    </Text>
                    {hasUnread ? (
                      <View
                        style={[
                          styles.unreadPill,
                          { backgroundColor: colors.primary },
                        ]}
                      >
                        <Text
                          style={[
                            styles.unreadText,
                            { color: colors.primaryForeground },
                          ]}
                        >
                          {item.unreadCount > 99 ? "99+" : item.unreadCount}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}

      <Pressable
        onPress={() => router.push("/(app)/new-chat")}
        style={[styles.fab, { backgroundColor: colors.primary }]}
        accessibilityLabel="New chat"
      >
        <SquarePen size={22} color={colors.primaryForeground} />
      </Pressable>

      <Modal
        visible={Boolean(selectedForMenu)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedForMenu(null)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setSelectedForMenu(null)}
        >
          {selectedForMenu ? (
            <View
              style={[
                styles.sheetCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.sheetTitle, { color: colors.foreground }]}>
                {selectedForMenu.name}
              </Text>

              <Pressable
                onPress={() => {
                  const target = selectedForMenu;
                  setSelectedForMenu(null);
                  void togglePin(target.id, !target.pinned);
                }}
                style={styles.sheetAction}
              >
                {selectedForMenu.pinned ? (
                  <PinOff size={18} color={colors.foreground} />
                ) : (
                  <Pin size={18} color={colors.foreground} />
                )}
                <Text style={[styles.sheetActionText, { color: colors.foreground }]}>
                  {selectedForMenu.pinned ? "Unpin conversation" : "Pin to top"}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  const target = selectedForMenu;
                  setSelectedForMenu(null);
                  void toggleMute(target.id, !target.muted);
                }}
                style={styles.sheetAction}
              >
                {selectedForMenu.muted ? (
                  <Bell size={18} color={colors.foreground} />
                ) : (
                  <BellOff size={18} color={colors.foreground} />
                )}
                <Text style={[styles.sheetActionText, { color: colors.foreground }]}>
                  {selectedForMenu.muted
                    ? "Unmute notifications"
                    : "Mute notifications"}
                </Text>
              </Pressable>

              {selectedForMenu.unreadCount > 0 ? (
                <Pressable
                  onPress={() => {
                    const target = selectedForMenu;
                    setSelectedForMenu(null);
                    void markConversationRead(target.id).then(
                      refreshConversations
                    );
                  }}
                  style={styles.sheetAction}
                >
                  <CheckCheck size={18} color={colors.foreground} />
                  <Text
                    style={[styles.sheetActionText, { color: colors.foreground }]}
                  >
                    Mark as read
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => handleDelete(selectedForMenu)}
                style={styles.sheetAction}
              >
                <Trash2 size={18} color={colors.destructive} />
                <Text
                  style={[styles.sheetActionText, { color: colors.destructive }]}
                >
                  Delete conversation
                </Text>
              </Pressable>
            </View>
          ) : null}
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  statusBanner: {
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: "center",
  },
  statusBannerText: {
    fontSize: 12,
    fontWeight: "600",
  },
  errorBanner: {
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "rgba(220,38,38,0.1)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  errorText: {
    fontSize: 12,
    flex: 1,
  },
  searchBar: {
    marginHorizontal: 16,
    marginBottom: 8,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    paddingBottom: 92,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  emptyBox: {
    alignItems: "center",
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  emptySub: {
    marginTop: 6,
    fontSize: 13,
    textAlign: "center",
  },
  chatRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  chatBody: {
    flex: 1,
    gap: 3,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  chatName: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
  },
  timeText: {
    fontSize: 11,
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  previewText: {
    flex: 1,
    fontSize: 13,
  },
  unreadPill: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadText: {
    fontSize: 10,
    fontWeight: "800",
  },
  blockedBadge: {
    backgroundColor: "rgba(220,38,38,0.14)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  blockedBadgeText: {
    color: "#dc2626",
    fontSize: 10,
    fontWeight: "700",
  },
  reqBadge: {
    backgroundColor: "rgba(245,158,11,0.16)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  reqBadgeText: {
    color: "#b45309",
    fontSize: 10,
    fontWeight: "700",
  },
  fab: {
    position: "absolute",
    right: 18,
    bottom: 18,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheetCard: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    padding: 20,
    paddingBottom: 32,
    gap: 6,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
  },
  sheetAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
  },
  sheetActionText: {
    fontSize: 15,
    fontWeight: "600",
  },
});
