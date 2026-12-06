import { useRouter } from "expo-router";
import { ArrowLeft, Search, Users } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar } from "../../src/components/Avatar";
import { createPrivateConversation } from "../../src/lib/api/conversationsApi";
import { getContacts, searchUsers } from "../../src/lib/api/usersApi";
import { useChat } from "../../src/providers/ChatProvider";
import { useTheme } from "../../src/providers/ThemeProvider";
import type { PublicUser } from "../../src/types/auth";

export default function NewChatScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { upsertConversation } = useChat();

  const [query, setQuery] = useState("");
  const [contacts, setContacts] = useState<PublicUser[]>([]);
  const [results, setResults] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [creatingId, setCreatingId] = useState<string | null>(null);

  useEffect(() => {
    void getContacts()
      .then((list) => setContacts(list))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      void searchUsers(trimmed, 25)
        .then((list) => {
          if (!cancelled) setResults(list);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const displayed = query.trim().length >= 2 ? results : contacts;

  const handleStartChat = async (target: PublicUser) => {
    if (creatingId) return;
    setCreatingId(target.id);
    try {
      const { conversation } = await createPrivateConversation({
        participantId: target.id,
      });
      upsertConversation(conversation);
      router.replace(`/(app)/chat/${conversation.id}`);
    } catch (err) {
      Alert.alert(
        "Unable to Start Chat",
        err instanceof Error ? err.message : "Please try again."
      );
    } finally {
      setCreatingId(null);
    }
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <View
        style={[
          styles.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}
      >
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <ArrowLeft size={22} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>
          New Chat
        </Text>
        <View style={styles.placeholder} />
      </View>

      <View style={styles.searchWrap}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Search size={17} color={colors.mutedForeground} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search users by name or username..."
            placeholderTextColor={colors.mutedForeground}
            style={[styles.searchInput, { color: colors.foreground }]}
            autoFocus
          />
        </View>

        <Pressable
          onPress={() => router.push("/(app)/create-group")}
          style={[
            styles.groupEntry,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={[styles.groupIcon, { backgroundColor: colors.brandSoft }]}>
            <Users size={18} color={colors.brandForeground} />
          </View>
          <Text style={[styles.groupText, { color: colors.foreground }]}>
            Create New Group
          </Text>
        </Pressable>
      </View>

      {loading && displayed.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : (
        <FlatList
          data={displayed}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => void handleStartChat(item)}
              style={[styles.row, { borderBottomColor: colors.border }]}
            >
              <Avatar
                uri={item.avatarUrl}
                name={item.name}
                size={46}
                online={Boolean(item.online)}
              />
              <View style={styles.rowInfo}>
                <Text style={[styles.name, { color: colors.foreground }]}>
                  {item.name}
                </Text>
                <Text
                  style={[styles.email, { color: colors.mutedForeground }]}
                  numberOfLines={1}
                >
                  @{item.username}
                </Text>
              </View>
              {creatingId === item.id ? (
                <ActivityIndicator size="small" color={colors.brand} />
              ) : null}
            </Pressable>
          )}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={{ color: colors.mutedForeground, marginTop: 32 }}>
                {query.trim().length >= 2
                  ? "No users found."
                  : "Type a name or username to find people."}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  iconBtn: { padding: 8 },
  placeholder: { width: 38 },
  headerTitle: { fontSize: 18, fontWeight: "700" },
  searchWrap: { padding: 14, gap: 10 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15 },
  groupEntry: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  groupIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  groupText: { fontSize: 15, fontWeight: "700" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  rowInfo: { flex: 1 },
  name: { fontSize: 16, fontWeight: "600" },
  email: { fontSize: 13, marginTop: 2 },
});
