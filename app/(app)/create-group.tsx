import { useRouter } from "expo-router";
import { ArrowLeft, Check, Search } from "lucide-react-native";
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
import { createGroupConversation } from "../../src/lib/api/conversationsApi";
import { getContacts, searchUsers } from "../../src/lib/api/usersApi";
import { useChat } from "../../src/providers/ChatProvider";
import { useTheme } from "../../src/providers/ThemeProvider";
import type { PublicUser } from "../../src/types/auth";

export default function CreateGroupScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { upsertConversation } = useChat();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [query, setQuery] = useState("");
  const [contacts, setContacts] = useState<PublicUser[]>([]);
  const [results, setResults] = useState<PublicUser[]>([]);
  const [selected, setSelected] = useState<Record<string, PublicUser>>({});
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    void getContacts()
      .then(setContacts)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void searchUsers(trimmed, 25)
        .then((list) => {
          if (!cancelled) setResults(list);
        })
        .catch(() => {});
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const displayed = query.trim().length >= 2 ? results : contacts;
  const selectedIds = Object.keys(selected);

  const toggleUser = (u: PublicUser) => {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[u.id]) {
        delete next[u.id];
      } else {
        next[u.id] = u;
      }
      return next;
    });
  };

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert("Group Name Required", "Enter a name for your group.");
      return;
    }
    if (selectedIds.length === 0) {
      Alert.alert("Select Members", "Choose at least one member.");
      return;
    }
    setCreating(true);
    try {
      const chat = await createGroupConversation({
        name: trimmed,
        description: description.trim() || undefined,
        memberIds: selectedIds,
      });
      upsertConversation(chat);
      router.replace(`/(app)/chat/${chat.id}`);
    } catch (err) {
      Alert.alert(
        "Create Group Failed",
        err instanceof Error ? err.message : "Could not create group."
      );
    } finally {
      setCreating(false);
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
          Create Group
        </Text>
        <Pressable
          onPress={() => void handleCreate()}
          disabled={creating}
          style={[styles.createBtn, { backgroundColor: colors.brand }]}
        >
          {creating ? (
            <ActivityIndicator size="small" color="#101820" />
          ) : (
            <Text style={styles.createBtnText}>Create</Text>
          )}
        </Pressable>
      </View>

      <View style={styles.form}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Group name"
          placeholderTextColor={colors.mutedForeground}
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.foreground,
            },
          ]}
        />
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Description (optional)"
          placeholderTextColor={colors.mutedForeground}
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.foreground,
            },
          ]}
        />
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Search size={16} color={colors.mutedForeground} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={`Add members (${selectedIds.length} selected)`}
            placeholderTextColor={colors.mutedForeground}
            style={[styles.searchInput, { color: colors.foreground }]}
          />
        </View>
      </View>

      <FlatList
        data={displayed}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const isChecked = Boolean(selected[item.id]);
          return (
            <Pressable
              onPress={() => toggleUser(item)}
              style={[styles.row, { borderBottomColor: colors.border }]}
            >
              <Avatar uri={item.avatarUrl} name={item.name} size={42} />
              <View style={styles.rowInfo}>
                <Text style={[styles.name, { color: colors.foreground }]}>
                  {item.name}
                </Text>
                <Text style={[styles.email, { color: colors.mutedForeground }]}>
                  @{item.username}
                </Text>
              </View>
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: isChecked ? colors.brand : colors.border,
                    backgroundColor: isChecked ? colors.brand : "transparent",
                  },
                ]}
              >
                {isChecked ? <Check size={14} color="#101820" /> : null}
              </View>
            </Pressable>
          );
        }}
      />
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
  headerTitle: { fontSize: 18, fontWeight: "700" },
  createBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  createBtnText: { fontSize: 14, fontWeight: "700", color: "#101820" },
  form: { padding: 14, gap: 10 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  rowInfo: { flex: 1 },
  name: { fontSize: 15, fontWeight: "600" },
  email: { fontSize: 12, marginTop: 1 },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
