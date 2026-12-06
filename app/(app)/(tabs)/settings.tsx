import { useRouter } from "expo-router";
import {
  Ban,
  Bell,
  BellOff,
  ChevronRight,
  LogOut,
  Moon,
  Sun,
} from "lucide-react-native";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar } from "../../../src/components/Avatar";
import { updateMyProfile } from "../../../src/lib/api/usersApi";
import { useAuth } from "../../../src/providers/AuthProvider";
import { useChat } from "../../../src/providers/ChatProvider";
import {
  type ThemePreference,
  useTheme,
} from "../../../src/providers/ThemeProvider";

export default function SettingsScreen() {
  const router = useRouter();
  const { colors, preference, setPreference } = useTheme();
  const { user, setUser, logout } = useAuth();
  const { soundsMuted, toggleSoundsMuted, mutedConversationIds } = useChat();

  const [name, setName] = useState(user?.name ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setUsername(user.username);
      setBio(user.bio);
    }
  }, [user]);

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const updated = await updateMyProfile({
        name: name.trim(),
        username: username.trim(),
        bio: bio.trim(),
      });
      setUser(updated);
      setStatusMsg("Profile saved.");
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : "Failed to update profile"
      );
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.pageTitle, { color: colors.foreground }]}>
          Profile & Settings
        </Text>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.profileTop}>
            <Avatar uri={user.avatarUrl} name={user.name} size={64} />
            <View style={styles.profileInfo}>
              <Text style={[styles.profileName, { color: colors.foreground }]}>
                {user.name}
              </Text>
              <Text style={[styles.profileSub, { color: colors.mutedForeground }]}>
                @{user.username} · {user.email}
              </Text>
            </View>
          </View>

          <Text style={[styles.label, { color: colors.mutedForeground }]}>
            Name
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            style={[
              styles.input,
              {
                color: colors.foreground,
                borderColor: colors.border,
                backgroundColor: colors.background,
              },
            ]}
          />

          <Text style={[styles.label, { color: colors.mutedForeground }]}>
            Username
          </Text>
          <TextInput
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            style={[
              styles.input,
              {
                color: colors.foreground,
                borderColor: colors.border,
                backgroundColor: colors.background,
              },
            ]}
          />

          <Text style={[styles.label, { color: colors.mutedForeground }]}>
            Bio
          </Text>
          <TextInput
            value={bio}
            onChangeText={setBio}
            multiline
            style={[
              styles.input,
              styles.bioInput,
              {
                color: colors.foreground,
                borderColor: colors.border,
                backgroundColor: colors.background,
              },
            ]}
          />

          {statusMsg ? (
            <Text style={[styles.statusMsg, { color: colors.mutedForeground }]}>
              {statusMsg}
            </Text>
          ) : null}

          <Pressable
            onPress={() => void handleSave()}
            disabled={saving}
            style={[styles.saveBtn, { backgroundColor: colors.primary }]}
          >
            {saving ? (
              <ActivityIndicator size="small" color={colors.primaryForeground} />
            ) : (
              <Text
                style={[styles.saveBtnText, { color: colors.primaryForeground }]}
              >
                Save profile
              </Text>
            )}
          </Pressable>
        </View>

        {/* Appearance */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
            Appearance
          </Text>
          <View style={styles.themeRow}>
            {(["system", "light", "dark"] as ThemePreference[]).map((opt) => {
              const active = preference === opt;
              return (
                <Pressable
                  key={opt}
                  onPress={() => setPreference(opt)}
                  style={[
                    styles.themeChip,
                    {
                      backgroundColor: active
                        ? colors.primary
                        : colors.background,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  {opt === "dark" ? (
                    <Moon
                      size={14}
                      color={
                        active ? colors.primaryForeground : colors.foreground
                      }
                    />
                  ) : opt === "light" ? (
                    <Sun
                      size={14}
                      color={
                        active ? colors.primaryForeground : colors.foreground
                      }
                    />
                  ) : null}
                  <Text
                    style={[
                      styles.themeChipText,
                      {
                        color: active
                          ? colors.primaryForeground
                          : colors.foreground,
                      },
                    ]}
                  >
                    {opt.charAt(0).toUpperCase() + opt.slice(1)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Notifications & Privacy */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={styles.rowLeft}>
              {soundsMuted ? (
                <BellOff size={18} color={colors.mutedForeground} />
              ) : (
                <Bell size={18} color={colors.foreground} />
              )}
              <View>
                <Text style={[styles.rowTitle, { color: colors.foreground }]}>
                  Notification Sounds
                </Text>
                <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                  {mutedConversationIds.size} muted conversation
                  {mutedConversationIds.size === 1 ? "" : "s"}
                </Text>
              </View>
            </View>
            <Switch
              value={!soundsMuted}
              onValueChange={() => void toggleSoundsMuted()}
              trackColor={{ false: colors.border, true: colors.primary }}
            />
          </View>

          <View
            style={[styles.divider, { backgroundColor: colors.border }]}
          />

          <Pressable
            onPress={() => router.push("/(app)/blocked-users")}
            style={styles.rowBetween}
          >
            <View style={styles.rowLeft}>
              <Ban size={18} color={colors.destructive} />
              <Text style={[styles.rowTitle, { color: colors.foreground }]}>
                Blocked Users
              </Text>
            </View>
            <ChevronRight size={18} color={colors.mutedForeground} />
          </Pressable>
        </View>

        <Pressable
          onPress={() =>
            Alert.alert("Sign out?", "Are you sure you want to sign out?", [
              { text: "Cancel", style: "cancel" },
              {
                text: "Sign out",
                style: "destructive",
                onPress: () => void logout(),
              },
            ])
          }
          style={[
            styles.logoutBtn,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <LogOut size={18} color={colors.destructive} />
          <Text style={[styles.logoutText, { color: colors.destructive }]}>
            Sign out
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 36,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  profileTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 6,
  },
  profileInfo: { flex: 1 },
  profileName: { fontSize: 17, fontWeight: "700" },
  profileSub: { fontSize: 12, marginTop: 2 },
  label: { fontSize: 12, fontWeight: "600", marginTop: 2 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  bioInput: {
    minHeight: 70,
    textAlignVertical: "top",
  },
  statusMsg: { fontSize: 12, fontWeight: "500" },
  saveBtn: {
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  saveBtnText: { fontSize: 14, fontWeight: "700" },
  sectionTitle: { fontSize: 15, fontWeight: "700" },
  themeRow: { flexDirection: "row", gap: 8 },
  themeChip: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  themeChipText: { fontSize: 13, fontWeight: "600" },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  rowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rowTitle: { fontSize: 14, fontWeight: "600" },
  rowSub: { fontSize: 12, marginTop: 1 },
  divider: { height: 1, marginVertical: 4 },
  logoutBtn: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  logoutText: { fontSize: 14, fontWeight: "700" },
});
