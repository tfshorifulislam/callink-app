import { useRouter } from "expo-router";
import { Check, Inbox, X } from "lucide-react-native";
import React, { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar } from "../../../src/components/Avatar";
import { isIncomingMessageRequest } from "../../../src/lib/helpers/messageRequest";
import { useAuth } from "../../../src/providers/AuthProvider";
import { useChat } from "../../../src/providers/ChatProvider";
import { useTheme } from "../../../src/providers/ThemeProvider";

export default function MessageRequestsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const {
    chats,
    isRefreshingChats,
    refreshConversations,
    acceptRequest,
    rejectRequest,
  } = useChat();
  const [busyId, setBusyId] = useState<string | null>(null);

  const requests = useMemo(() => {
    if (!user) return [];
    return chats.filter((c) => isIncomingMessageRequest(c, user.id));
  }, [chats, user]);

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.foreground }]}>
          Message Requests
        </Text>
      </View>

      <FlatList
        data={requests}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshingChats}
            onRefresh={() => void refreshConversations()}
            tintColor={colors.primary}
          />
        }
        contentContainerStyle={
          requests.length === 0 ? styles.emptyContainer : styles.listContent
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Inbox size={38} color={colors.mutedForeground} />
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              No message requests
            </Text>
            <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
              New requests from people you haven&apos;t chatted with yet appear
              here.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/chat/${item.id}`)}
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.cardTop}>
              <Avatar
                uri={item.avatar ?? item.participant?.avatarUrl}
                name={item.name}
                size={46}
              />
              <View style={styles.cardMeta}>
                <Text style={[styles.name, { color: colors.foreground }]}>
                  {item.name}
                </Text>
                <Text
                  numberOfLines={2}
                  style={[styles.preview, { color: colors.mutedForeground }]}
                >
                  {item.lastMessage || "Sent a message request"}
                </Text>
              </View>
            </View>

            <View style={styles.actions}>
              <Pressable
                disabled={busyId === item.id}
                onPress={async () => {
                  setBusyId(item.id);
                  try {
                    await rejectRequest(item.id);
                  } finally {
                    setBusyId(null);
                  }
                }}
                style={[styles.btn, { borderColor: colors.border, borderWidth: 1 }]}
              >
                <X size={15} color={colors.destructive} />
                <Text style={[styles.btnText, { color: colors.destructive }]}>
                  Reject
                </Text>
              </Pressable>

              <Pressable
                disabled={busyId === item.id}
                onPress={async () => {
                  setBusyId(item.id);
                  try {
                    await acceptRequest(item.id);
                    router.push(`/chat/${item.id}`);
                  } finally {
                    setBusyId(null);
                  }
                }}
                style={[styles.btn, { backgroundColor: colors.primary }]}
              >
                <Check size={15} color={colors.primaryForeground} />
                <Text
                  style={[styles.btnText, { color: colors.primaryForeground }]}
                >
                  Accept
                </Text>
              </Pressable>
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 12,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  emptyBox: {
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginTop: 6,
  },
  emptySub: {
    fontSize: 13,
    textAlign: "center",
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  cardMeta: {
    flex: 1,
  },
  name: {
    fontSize: 15,
    fontWeight: "700",
  },
  preview: {
    fontSize: 13,
    marginTop: 2,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
  },
  btn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  btnText: {
    fontSize: 13,
    fontWeight: "700",
  },
});
