import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Edit3,
  LogOut,
  Phone,
  Pin,
  PinOff,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
  Video,
  X,
} from "lucide-react-native";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar } from "../../../../src/components/Avatar";
import {
  addGroupMembers,
  removeGroupMember,
  updateGroup,
  updateGroupMemberRole,
} from "../../../../src/lib/api/conversationsApi";
import { searchUsers } from "../../../../src/lib/api/usersApi";
import { getCallDisabledReasonForChat } from "../../../../src/lib/helpers/messageRequest";
import { useAuth } from "../../../../src/providers/AuthProvider";
import { useCall } from "../../../../src/providers/CallProvider";
import { useChat } from "../../../../src/providers/ChatProvider";
import { useTheme } from "../../../../src/providers/ThemeProvider";
import type { PublicUser } from "../../../../src/types/auth";
import type { ConversationParticipant } from "../../../../src/types/chat";

export default function ChatDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversationId = typeof id === "string" ? id : "";
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const {
    chats,
    participantsByConversation,
    togglePin,
    toggleMute,
    blockUserById,
    unblockUserById,
    deleteConversationForMe,
    leaveGroupById,
    deleteGroupById,
    upsertConversation,
    setParticipantsForConversation,
  } = useChat();
  const { startDirectCall, startGroupCall } = useCall();

  const chat = useMemo(
    () => chats.find((c) => c.id === conversationId) ?? null,
    [chats, conversationId]
  );
  const participants = participantsByConversation[conversationId] ?? [];
  const currentUserId = user?.id ?? "";
  const myMember = participants.find((p) => p.id === currentUserId);
  const isAdmin =
    chat?.type === "group" &&
    (myMember?.role === "admin" || chat.createdBy === currentUserId);
  const callDisabledReason = chat ? getCallDisabledReasonForChat(chat) : null;
  const blockedByMe = Boolean(chat?.blockedBy && chat.blockedBy === currentUserId);

  const [editOpen, setEditOpen] = useState(false);
  const [groupName, setGroupName] = useState(chat?.name ?? "");
  const [groupDesc, setGroupDesc] = useState(chat?.description ?? "");
  const [savingGroup, setSavingGroup] = useState(false);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [searchResults, setSearchResults] = useState<PublicUser[]>([]);
  const [searching, setSearching] = useState(false);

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
            Details
          </Text>
        </View>
        <View style={styles.center}>
          <Text style={{ color: colors.mutedForeground }}>
            Conversation not found.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const handleCall = (type: "audio" | "video") => {
    if (callDisabledReason) {
      Alert.alert("Call Unavailable", callDisabledReason);
      return;
    }
    if (chat.type === "group") {
      void startGroupCall(chat.id, type);
      return;
    }
    if (!chat.participant) return;
    void startDirectCall(chat.id, type, {
      id: chat.participant.id,
      name: chat.participant.name,
      username: chat.participant.username,
      avatarUrl: chat.participant.avatarUrl,
    });
  };

  const handleSaveGroup = async () => {
    const trimmed = groupName.trim();
    if (!trimmed) {
      Alert.alert("Validation", "Group name cannot be empty.");
      return;
    }
    setSavingGroup(true);
    try {
      const updated = await updateGroup(chat.id, {
        name: trimmed,
        description: groupDesc.trim() || undefined,
      });
      upsertConversation(updated);
      setEditOpen(false);
    } catch (err) {
      Alert.alert(
        "Update Failed",
        err instanceof Error ? err.message : "Could not update group."
      );
    } finally {
      setSavingGroup(false);
    }
  };

  const handleSearchMembers = async (q: string) => {
    setMemberSearch(q);
    if (q.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const users = await searchUsers(q.trim(), 20);
      const existingIds = new Set(participants.map((p) => p.id));
      setSearchResults(users.filter((u) => !existingIds.has(u.id)));
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleAddMember = async (target: PublicUser) => {
    try {
      const updatedMembers = await addGroupMembers(chat.id, [target.id]);
      setParticipantsForConversation(chat.id, updatedMembers);
      setSearchResults((prev) => prev.filter((u) => u.id !== target.id));
    } catch (err) {
      Alert.alert(
        "Failed to Add",
        err instanceof Error ? err.message : "Could not add member."
      );
    }
  };

  const handleMemberPress = (member: ConversationParticipant) => {
    if (!isAdmin || member.id === currentUserId) return;
    const isMemberAdmin = member.role === "admin";
    Alert.alert(member.name, `@${member.username}`, [
      {
        text: isMemberAdmin ? "Demote to Member" : "Make Admin",
        onPress: () => {
          void updateGroupMemberRole(
            chat.id,
            member.id,
            isMemberAdmin ? "member" : "admin"
          )
            .then(() => {
              setParticipantsForConversation(
                chat.id,
                participants.map((p) =>
                  p.id === member.id
                    ? { ...p, role: isMemberAdmin ? "member" : "admin" }
                    : p
                )
              );
            })
            .catch((err) => {
              Alert.alert(
                "Error",
                err instanceof Error ? err.message : "Action failed."
              );
            });
        },
      },
      {
        text: "Remove from Group",
        style: "destructive",
        onPress: () => {
          void removeGroupMember(chat.id, member.id)
            .then(() => {
              setParticipantsForConversation(
                chat.id,
                participants.filter((p) => p.id !== member.id)
              );
            })
            .catch((err) => {
              Alert.alert(
                "Error",
                err instanceof Error ? err.message : "Could not remove member."
              );
            });
        },
      },
      { text: "Cancel", style: "cancel" },
    ]);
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
          {chat.type === "group" ? "Group Info" : "Contact Info"}
        </Text>
        {isAdmin ? (
          <Pressable
            onPress={() => {
              setGroupName(chat.name);
              setGroupDesc(chat.description ?? "");
              setEditOpen(true);
            }}
            style={styles.iconBtn}
          >
            <Edit3 size={19} color={colors.foreground} />
          </Pressable>
        ) : (
          <View style={styles.placeholder} />
        )}
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View
          style={[
            styles.profileCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Avatar
            uri={chat.avatar}
            name={chat.name}
            size={84}
            online={chat.type === "private" && Boolean(chat.online)}
            isGroup={chat.type === "group"}
          />
          <Text style={[styles.name, { color: colors.foreground }]}>
            {chat.name}
          </Text>
          {chat.description ? (
            <Text style={[styles.sub, { color: colors.mutedForeground }]}>
              {chat.description}
            </Text>
          ) : (
            <Text style={[styles.sub, { color: colors.mutedForeground }]}>
              {chat.type === "group"
                ? `${participants.length || chat.memberCount || 0} members`
                : chat.online
                  ? "Online"
                  : "Offline"}
            </Text>
          )}

          <View style={styles.quickRow}>
            <Pressable
              onPress={() => handleCall("audio")}
              style={[
                styles.quickBtn,
                { backgroundColor: colors.muted },
                callDisabledReason ? styles.dimmed : null,
              ]}
            >
              <Phone size={18} color={colors.foreground} />
              <Text style={[styles.quickLabel, { color: colors.foreground }]}>
                Audio
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleCall("video")}
              style={[
                styles.quickBtn,
                { backgroundColor: colors.muted },
                callDisabledReason ? styles.dimmed : null,
              ]}
            >
              <Video size={18} color={colors.foreground} />
              <Text style={[styles.quickLabel, { color: colors.foreground }]}>
                Video
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void togglePin(chat.id, !chat.pinned)}
              style={[styles.quickBtn, { backgroundColor: colors.muted }]}
            >
              {chat.pinned ? (
                <PinOff size={18} color={colors.foreground} />
              ) : (
                <Pin size={18} color={colors.foreground} />
              )}
              <Text style={[styles.quickLabel, { color: colors.foreground }]}>
                {chat.pinned ? "Unpin" : "Pin"}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void toggleMute(chat.id, !Boolean(chat.muted))}
              style={[styles.quickBtn, { backgroundColor: colors.muted }]}
            >
              {chat.muted ? (
                <BellOff size={18} color={colors.foreground} />
              ) : (
                <Bell size={18} color={colors.foreground} />
              )}
              <Text style={[styles.quickLabel, { color: colors.foreground }]}>
                {chat.muted ? "Unmute" : "Mute"}
              </Text>
            </Pressable>
          </View>
        </View>

        {chat.type === "group" ? (
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                Members ({participants.length})
              </Text>
              {isAdmin ? (
                <Pressable
                  onPress={() => setAddModalOpen(true)}
                  style={[styles.addBtn, { backgroundColor: colors.brand }]}
                >
                  <UserPlus size={15} color="#101820" />
                  <Text style={styles.addBtnText}>Add</Text>
                </Pressable>
              ) : null}
            </View>

            {participants.map((member) => (
              <Pressable
                key={member.id}
                onPress={() => handleMemberPress(member)}
                style={[styles.memberRow, { borderTopColor: colors.border }]}
              >
                <Avatar
                  uri={member.avatarUrl}
                  name={member.name}
                  size={40}
                  online={Boolean(member.online)}
                />
                <View style={styles.memberInfo}>
                  <Text
                    style={[styles.memberName, { color: colors.foreground }]}
                  >
                    {member.name}
                    {member.id === currentUserId ? " (You)" : ""}
                  </Text>
                  <Text
                    style={[
                      styles.memberRole,
                      { color: colors.mutedForeground },
                    ]}
                  >
                    {member.role === "admin" ? "Admin" : "Member"}
                  </Text>
                </View>
                {isAdmin && member.id !== currentUserId ? (
                  <UserMinus size={16} color={colors.mutedForeground} />
                ) : null}
              </Pressable>
            ))}
          </View>
        ) : null}

        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {chat.type === "private" && chat.participant ? (
            <Pressable
              onPress={() => {
                const targetId = chat.participant?.id;
                if (!targetId) return;
                if (blockedByMe) {
                  void unblockUserById(targetId);
                } else {
                  Alert.alert(
                    `Block ${chat.name}?`,
                    "They will not be able to message or call you.",
                    [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Block",
                        style: "destructive",
                        onPress: () => {
                          void blockUserById(targetId);
                        },
                      },
                    ]
                  );
                }
              }}
              style={styles.dangerRow}
            >
              {blockedByMe ? (
                <ShieldCheck size={19} color={colors.primary} />
              ) : (
                <ShieldAlert size={19} color={colors.destructive} />
              )}
              <Text
                style={[
                  styles.dangerText,
                  {
                    color: blockedByMe ? colors.primary : colors.destructive,
                  },
                ]}
              >
                {blockedByMe ? `Unblock ${chat.name}` : `Block ${chat.name}`}
              </Text>
            </Pressable>
          ) : null}

          {chat.type === "group" ? (
            <Pressable
              onPress={() => {
                Alert.alert("Leave Group?", "You will stop receiving messages.", [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Leave",
                    style: "destructive",
                    onPress: () => {
                      void leaveGroupById(chat.id).then(() => {
                        router.replace("/(app)/(tabs)");
                      });
                    },
                  },
                ]);
              }}
              style={[styles.dangerRow, { borderTopColor: colors.border }]}
            >
              <LogOut size={19} color={colors.destructive} />
              <Text style={[styles.dangerText, { color: colors.destructive }]}>
                Leave Group
              </Text>
            </Pressable>
          ) : null}

          {chat.type === "group" && isAdmin ? (
            <Pressable
              onPress={() => {
                Alert.alert(
                  "Delete Group?",
                  "This permanently deletes the group for everyone.",
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Delete",
                      style: "destructive",
                      onPress: () => {
                        void deleteGroupById(chat.id).then(() => {
                          router.replace("/(app)/(tabs)");
                        });
                      },
                    },
                  ]
                );
              }}
              style={[styles.dangerRow, { borderTopColor: colors.border }]}
            >
              <Trash2 size={19} color={colors.destructive} />
              <Text style={[styles.dangerText, { color: colors.destructive }]}>
                Delete Group
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => {
                Alert.alert(
                  "Delete Conversation?",
                  "This removes your chat history from your device and account.",
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Delete",
                      style: "destructive",
                      onPress: () => {
                        void deleteConversationForMe(chat.id).then(() => {
                          router.replace("/(app)/(tabs)");
                        });
                      },
                    },
                  ]
                );
              }}
              style={[styles.dangerRow, { borderTopColor: colors.border }]}
            >
              <Trash2 size={19} color={colors.destructive} />
              <Text style={[styles.dangerText, { color: colors.destructive }]}>
                Delete Conversation
              </Text>
            </Pressable>
          )}
        </View>
      </ScrollView>

      <Modal visible={editOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>
                Edit Group
              </Text>
              <Pressable onPress={() => setEditOpen(false)}>
                <X size={20} color={colors.mutedForeground} />
              </Pressable>
            </View>
            <TextInput
              value={groupName}
              onChangeText={setGroupName}
              placeholder="Group name"
              placeholderTextColor={colors.mutedForeground}
              style={[
                styles.input,
                {
                  color: colors.foreground,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                },
              ]}
            />
            <TextInput
              value={groupDesc}
              onChangeText={setGroupDesc}
              placeholder="Description (optional)"
              placeholderTextColor={colors.mutedForeground}
              multiline
              style={[
                styles.input,
                styles.multilineInput,
                {
                  color: colors.foreground,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                },
              ]}
            />
            <Pressable
              onPress={() => void handleSaveGroup()}
              disabled={savingGroup}
              style={[styles.primaryBtn, { backgroundColor: colors.brand }]}
            >
              {savingGroup ? (
                <ActivityIndicator color="#101820" />
              ) : (
                <Text style={styles.primaryBtnText}>Save Changes</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={addModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>
                Add Members
              </Text>
              <Pressable onPress={() => setAddModalOpen(false)}>
                <X size={20} color={colors.mutedForeground} />
              </Pressable>
            </View>
            <TextInput
              value={memberSearch}
              onChangeText={(text) => void handleSearchMembers(text)}
              placeholder="Search people by name or username..."
              placeholderTextColor={colors.mutedForeground}
              style={[
                styles.input,
                {
                  color: colors.foreground,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                },
              ]}
            />
            {searching ? (
              <ActivityIndicator
                color={colors.brand}
                style={{ marginVertical: 16 }}
              />
            ) : (
              <ScrollView style={{ maxHeight: 260 }}>
                {searchResults.map((u) => (
                  <Pressable
                    key={u.id}
                    onPress={() => void handleAddMember(u)}
                    style={[styles.memberRow, { borderTopColor: colors.border }]}
                  >
                    <Avatar uri={u.avatarUrl} name={u.name} size={36} />
                    <View style={styles.memberInfo}>
                      <Text
                        style={[styles.memberName, { color: colors.foreground }]}
                      >
                        {u.name}
                      </Text>
                      <Text
                        style={[
                          styles.memberRole,
                          { color: colors.mutedForeground },
                        ]}
                      >
                        @{u.username}
                      </Text>
                    </View>
                    <Plus size={18} color={colors.primary} />
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  iconBtn: { padding: 8 },
  placeholder: { width: 35 },
  headerTitle: { fontSize: 17, fontWeight: "700" },
  content: { padding: 16, gap: 14 },
  profileCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
  },
  name: { fontSize: 20, fontWeight: "700", marginTop: 12 },
  sub: { fontSize: 13, marginTop: 4, textAlign: "center" },
  quickRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
    width: "100%",
  },
  quickBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 12,
    gap: 4,
  },
  dimmed: { opacity: 0.4 },
  quickLabel: { fontSize: 12, fontWeight: "600" },
  sectionCard: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  sectionTitle: { fontSize: 15, fontWeight: "700" },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  addBtnText: { fontSize: 12, fontWeight: "700", color: "#101820" },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderTopWidth: 1,
  },
  memberInfo: { flex: 1 },
  memberName: { fontSize: 15, fontWeight: "600" },
  memberRole: { fontSize: 12, marginTop: 1 },
  dangerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderTopWidth: 1,
  },
  dangerText: { fontSize: 15, fontWeight: "600" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: { fontSize: 17, fontWeight: "700" },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  multilineInput: { minHeight: 80, textAlignVertical: "top" },
  primaryBtn: {
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  primaryBtnText: { fontSize: 15, fontWeight: "700", color: "#101820" },
});
