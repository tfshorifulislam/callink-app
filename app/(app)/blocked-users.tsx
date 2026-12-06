import { useRouter } from "expo-router";
import { ArrowLeft, ShieldCheck } from "lucide-react-native";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar } from "../../src/components/Avatar";
import { getBlockedUsers } from "../../src/lib/api/usersApi";
import { useChat } from "../../src/providers/ChatProvider";
import { useTheme } from "../../src/providers/ThemeProvider";
import type { PublicUser } from "../../src/types/auth";

export default function BlockedUsersScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { unblockUserById } = useChat();

  const [blocked, setBlocked] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await getBlockedUsers();
      setBlocked(list);
    } catch {
      setBlocked([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUnblock = async (target: PublicUser) => {
    setBusyId(target.id);
    try {
      await unblockUserById(target.id);
      setBlocked((prev) => prev.filter((u) => u.id !== target.id));
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not unblock user."
      );
    } finally {
      setBusyId(null);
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
          Blocked Users
        </Text>
        <View style={styles.placeholder} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : (
        <FlatList
          data={blocked}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={[styles.row, { borderBottomColor: colors.border }]}>
              <Avatar uri={item.avatarUrl} name={item.name} size={44} />
              <View style={styles.rowInfo}>
                <Text style={[styles.name, { color: colors.foreground }]}>
                  {item.name}
                </Text>
                <Text style={[styles.email, { color: colors.mutedForeground }]}>
                  @{item.username}
                </Text>
              </View>
              <Pressable
                onPress={() => void handleUnblock(item)}
                disabled={busyId === item.id}
                style={[styles.unblockBtn, { backgroundColor: colors.brand }]}
              >
                {busyId === item.id ? (
                  <ActivityIndicator size="small" color="#101820" />
                ) : (
                  <Text style={styles.unblockText}>Unblock</Text>
                )}
              </Pressable>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <ShieldCheck size={40} color={colors.primary} />
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                No blocked users
              </Text>
              <Text
                style={[styles.emptySub, { color: colors.mutedForeground }]}
              >
                Users you block will appear here.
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
  name: { fontSize: 15, fontWeight: "600" },
  email: { fontSize: 12, marginTop: 2 },
  unblockBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  unblockText: { fontSize: 13, fontWeight: "700", color: "#101820" },
  empty: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 96,
    gap: 8,
  },
  emptyTitle: { fontSize: 17, fontWeight: "700" },
  emptySub: { fontSize: 13 },
});
