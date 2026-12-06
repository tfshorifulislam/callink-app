import { Audio, type AVPlaybackStatus } from "expo-av";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import {
  Camera,
  CornerUpLeft,
  FileText,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Pause,
  Play,
  Send,
  Smile,
  Square,
  Trash2,
  X,
} from "lucide-react-native";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  configurePlaybackAudioMode,
  configureRecordingAudioMode,
  triggerHapticFeedback,
} from "../lib/audioFeedback";
import { countMessageChars } from "../lib/helpers/messageRequest";
import {
  downsampleWaveform,
  formatVoiceDuration,
} from "../lib/helpers/voiceHelpers";
import { useTheme } from "../providers/ThemeProvider";
import type {
  AttachmentDraftPayload,
  Message,
  VoiceDraftPayload,
} from "../types/chat";

const QUICK_EMOJIS = [
  "😀",
  "😂",
  "😍",
  "🥰",
  "👍",
  "🙏",
  "🔥",
  "🎉",
  "❤️",
  "👏",
  "😎",
  "🤔",
];

type MessageComposerProps = {
  onSendText: (content: string) => Promise<void>;
  onSendVoice: (draft: VoiceDraftPayload) => Promise<void>;
  onSendAttachment: (draft: AttachmentDraftPayload) => Promise<void>;
  onTypingChange?: (isTyping: boolean) => void;
  replyingTo?: Message | null;
  replySenderName?: string | null;
  onCancelReply?: () => void;
  disabled?: boolean;
  disabledReason?: string | null;
  maxMessages?: number | null;
  usedMessages?: number;
  maxCharacters?: number | null;
  usedCharacters?: number;
};

export function MessageComposer({
  onSendText,
  onSendVoice,
  onSendAttachment,
  onTypingChange,
  replyingTo = null,
  replySenderName = null,
  onCancelReply,
  disabled = false,
  disabledReason = null,
  maxMessages = null,
  usedMessages = 0,
  maxCharacters = null,
  usedCharacters = 0,
}: MessageComposerProps) {
  const { colors } = useTheme();
  const [text, setText] = useState("");
  const [showEmoji, setShowEmoji] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingMs, setRecordingMs] = useState(0);
  const [liveLevels, setLiveLevels] = useState<number[]>(() =>
    Array(16).fill(0.18)
  );
  const [voiceDraft, setVoiceDraft] = useState<VoiceDraftPayload | null>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [previewPosMs, setPreviewPosMs] = useState(0);
  const [sendingMedia, setSendingMedia] = useState(false);

  const isTypingRef = useRef(false);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const samplesRef = useRef<number[]>([]);
  const previewSoundRef = useRef<Audio.Sound | null>(null);

  const stopTyping = useCallback(() => {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange?.(false);
    }
  }, [onTypingChange]);

  const cleanupPreviewSound = useCallback(async () => {
    if (previewSoundRef.current) {
      await previewSoundRef.current.unloadAsync().catch(() => {});
      previewSoundRef.current = null;
    }
    setIsPlayingPreview(false);
    setPreviewPosMs(0);
  }, []);

  useEffect(() => {
    return () => {
      stopTyping();
      if (recordingRef.current) {
        void recordingRef.current.stopAndUnloadAsync().catch(() => {});
        recordingRef.current = null;
      }
      void cleanupPreviewSound();
    };
  }, [cleanupPreviewSound, stopTyping]);

  const trimmed = text.trim();
  const hasText = Boolean(trimmed);
  const charCount = countMessageChars(trimmed);
  const projectedTotalChars = usedCharacters + charCount;
  const messageQuotaReached =
    maxMessages !== null && usedMessages >= maxMessages;
  const charQuotaReached =
    maxCharacters !== null && usedCharacters >= maxCharacters;
  const exceedsCharQuota =
    maxCharacters !== null && projectedTotalChars > maxCharacters;
  const sendBlocked =
    disabled || messageQuotaReached || charQuotaReached || exceedsCharQuota;
  const mediaDisabled = disabled || messageQuotaReached || sendingMedia;

  const handleTextChange = (value: string) => {
    setText(value);
    if (notice) setNotice(null);
    if (!onTypingChange) return;

    if (!value.trim()) {
      stopTyping();
      return;
    }

    if (!isTypingRef.current) {
      isTypingRef.current = true;
      onTypingChange(true);
    }
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      isTypingRef.current = false;
      onTypingChange(false);
    }, 1500);
  };

  const handleSendText = async () => {
    if (!trimmed || sendBlocked) return;
    stopTyping();
    setShowEmoji(false);
    const toSend = trimmed;
    setText("");
    void triggerHapticFeedback("light");
    await onSendText(toSend);
  };

  const startRecording = async () => {
    if (mediaDisabled || isRecording) return;
    setNotice(null);
    setShowEmoji(false);
    await cleanupPreviewSound();
    setVoiceDraft(null);

    try {
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) {
        setNotice("Microphone permission is required to record voice notes.");
        return;
      }

      await configureRecordingAudioMode();
      samplesRef.current = [];
      setRecordingMs(0);
      setLiveLevels(Array(16).fill(0.18));

      const { recording } = await Audio.Recording.createAsync(
        {
          ...Audio.RecordingOptionsPresets.HIGH_QUALITY,
          isMeteringEnabled: true,
        },
        (status) => {
          if (!status.isRecording) return;
          setRecordingMs(status.durationMillis ?? 0);
          const db = status.metering ?? -60;
          const normalized = Math.min(1, Math.max(0.14, (db + 55) / 50));
          samplesRef.current.push(normalized);
          setLiveLevels((prev) => [...prev.slice(1), normalized]);
        },
        120
      );

      recordingRef.current = recording;
      setIsRecording(true);
      void triggerHapticFeedback("medium");
    } catch {
      setNotice("Could not start audio recording.");
      setIsRecording(false);
    }
  };

  const stopRecording = async (intent: "cancel" | "preview" | "send") => {
    const rec = recordingRef.current;
    recordingRef.current = null;
    setIsRecording(false);

    if (!rec) return;
    try {
      const status = await rec.getStatusAsync();
      await rec.stopAndUnloadAsync();
      await configurePlaybackAudioMode(false);
      const uri = rec.getURI();
      const durationMs = status.durationMillis ?? recordingMs;
      const samples = samplesRef.current;
      samplesRef.current = [];
      setRecordingMs(0);

      if (intent === "cancel" || !uri || durationMs < 250) {
        if (intent !== "cancel" && durationMs < 250) {
          setNotice("Recording too short.");
        }
        return;
      }

      const draft: VoiceDraftPayload = {
        uri,
        mimeType: "audio/mp4",
        durationMs,
        waveform: downsampleWaveform(samples),
      };

      if (intent === "send") {
        setSendingMedia(true);
        try {
          await onSendVoice(draft);
        } finally {
          setSendingMedia(false);
        }
        return;
      }

      setVoiceDraft(draft);
    } catch {
      setNotice("Failed to finalize recording.");
    }
  };

  const togglePreviewPlayback = async () => {
    if (!voiceDraft) return;
    try {
      if (isPlayingPreview && previewSoundRef.current) {
        await previewSoundRef.current.pauseAsync();
        return;
      }
      if (!previewSoundRef.current) {
        await configurePlaybackAudioMode(true);
        const { sound } = await Audio.Sound.createAsync(
          { uri: voiceDraft.uri },
          { shouldPlay: true },
          (status: AVPlaybackStatus) => {
            if (!status.isLoaded) return;
            setPreviewPosMs(status.positionMillis ?? 0);
            setIsPlayingPreview(status.isPlaying);
            if (status.didJustFinish) {
              setIsPlayingPreview(false);
              setPreviewPosMs(0);
              void sound.setPositionAsync(0).catch(() => {});
            }
          }
        );
        previewSoundRef.current = sound;
      } else {
        await previewSoundRef.current.playAsync();
      }
    } catch {
      setNotice("Unable to preview recording.");
    }
  };

  const handleSendDraft = async () => {
    if (!voiceDraft || sendingMedia) return;
    setSendingMedia(true);
    try {
      await cleanupPreviewSound();
      await onSendVoice(voiceDraft);
      setVoiceDraft(null);
    } finally {
      setSendingMedia(false);
    }
  };

  const handlePickGallery = async () => {
    setShowAttachMenu(false);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setNotice("Photo library permission is required.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 1,
    });
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    setSendingMedia(true);
    try {
      await onSendAttachment({
        uri: asset.uri,
        fileName: asset.fileName || `photo_${Date.now()}.jpg`,
        mimeType: asset.mimeType || "image/jpeg",
        byteSize: asset.fileSize,
      });
    } finally {
      setSendingMedia(false);
    }
  };

  const handleTakePhoto = async () => {
    setShowAttachMenu(false);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setNotice("Camera permission is required.");
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      quality: 1,
    });
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    setSendingMedia(true);
    try {
      await onSendAttachment({
        uri: asset.uri,
        fileName: asset.fileName || `camera_${Date.now()}.jpg`,
        mimeType: asset.mimeType || "image/jpeg",
        byteSize: asset.fileSize,
      });
    } finally {
      setSendingMedia(false);
    }
  };

  const handlePickDocument = async () => {
    setShowAttachMenu(false);
    const res = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets[0]) return;
    const doc = res.assets[0];
    setSendingMedia(true);
    try {
      await onSendAttachment({
        uri: doc.uri,
        fileName: doc.name,
        mimeType: doc.mimeType || "application/octet-stream",
        byteSize: doc.size,
      });
    } finally {
      setSendingMedia(false);
    }
  };

  return (
    <View style={styles.wrapper}>
      {replyingTo ? (
        <View
          style={[
            styles.replyBar,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={[styles.replyStripe, { backgroundColor: colors.primary }]} />
          <View style={styles.replyMeta}>
            <View style={styles.replyTitleRow}>
              <CornerUpLeft size={12} color={colors.foreground} />
              <Text style={[styles.replyTitle, { color: colors.foreground }]}>
                Replying to {replySenderName || "message"}
              </Text>
            </View>
            <Text
              numberOfLines={1}
              style={[styles.replySnippet, { color: colors.mutedForeground }]}
            >
              {replyingTo.messageType === "voice"
                ? "Voice message"
                : replyingTo.content}
            </Text>
          </View>
          {onCancelReply ? (
            <Pressable onPress={onCancelReply} hitSlop={8}>
              <X size={18} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {showEmoji ? (
        <View
          style={[
            styles.emojiBar,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {QUICK_EMOJIS.map((emoji) => (
            <Pressable
              key={emoji}
              onPress={() => {
                handleTextChange(`${text}${emoji}`);
                setShowEmoji(false);
              }}
              style={styles.emojiCell}
            >
              <Text style={styles.emojiText}>{emoji}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {notice || disabledReason || exceedsCharQuota ? (
        <Text style={[styles.noticeText, { color: colors.destructive }]}>
          {exceedsCharQuota
            ? `Character limit exceeded (${projectedTotalChars}/${maxCharacters}).`
            : notice || disabledReason}
        </Text>
      ) : null}

      <View
        style={[
          styles.pill,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {isRecording ? (
          <>
            <Pressable
              onPress={() => void stopRecording("cancel")}
              style={styles.iconBtn}
              accessibilityLabel="Cancel recording"
            >
              <Trash2 size={20} color={colors.destructive} />
            </Pressable>

            <View style={styles.recordCenter}>
              <View style={styles.recordDot} />
              <Text style={[styles.recordTime, { color: colors.destructive }]}>
                {formatVoiceDuration(recordingMs)}
              </Text>
              <View style={styles.liveBars}>
                {liveLevels.map((lvl, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.liveBar,
                      { height: Math.max(4, Math.round(lvl * 20)) },
                    ]}
                  />
                ))}
              </View>
            </View>

            <Pressable
              onPress={() => void stopRecording("preview")}
              style={[styles.roundSmallBtn, { borderColor: colors.destructive, borderWidth: 1 }]}
              accessibilityLabel="Stop and preview"
            >
              <Square size={14} color={colors.destructive} />
            </Pressable>

            <Pressable
              onPress={() => void stopRecording("send")}
              style={[styles.sendBtn, { backgroundColor: colors.primary }]}
              accessibilityLabel="Send voice message"
            >
              <Send size={17} color={colors.primaryForeground} />
            </Pressable>
          </>
        ) : voiceDraft ? (
          <>
            <Pressable
              onPress={() => {
                void cleanupPreviewSound();
                setVoiceDraft(null);
              }}
              style={styles.iconBtn}
              accessibilityLabel="Discard voice draft"
            >
              <Trash2 size={20} color={colors.destructive} />
            </Pressable>

            <Pressable
              onPress={() => void togglePreviewPlayback()}
              style={[styles.roundSmallBtn, { backgroundColor: colors.muted }]}
              accessibilityLabel={isPlayingPreview ? "Pause preview" : "Play preview"}
            >
              {isPlayingPreview ? (
                <Pause size={16} color={colors.foreground} />
              ) : (
                <Play size={16} color={colors.foreground} />
              )}
            </Pressable>

            <View style={styles.draftBars}>
              {voiceDraft.waveform.slice(0, 22).map((p, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.draftBar,
                    {
                      height: Math.max(4, Math.round(p * 20)),
                      backgroundColor: colors.primary,
                    },
                  ]}
                />
              ))}
            </View>

            <Text style={[styles.draftTime, { color: colors.mutedForeground }]}>
              {formatVoiceDuration(
                isPlayingPreview || previewPosMs > 0
                  ? previewPosMs
                  : voiceDraft.durationMs
              )}
            </Text>

            <Pressable
              onPress={() => void handleSendDraft()}
              disabled={sendingMedia}
              style={[styles.sendBtn, { backgroundColor: colors.primary }]}
              accessibilityLabel="Send voice note"
            >
              {sendingMedia ? (
                <ActivityIndicator size="small" color={colors.primaryForeground} />
              ) : (
                <Send size={17} color={colors.primaryForeground} />
              )}
            </Pressable>
          </>
        ) : (
          <>
            <Pressable
              onPress={() => setShowAttachMenu(true)}
              disabled={mediaDisabled}
              style={styles.iconBtn}
              accessibilityLabel="Attach media or file"
            >
              {sendingMedia ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Paperclip size={20} color={colors.mutedForeground} />
              )}
            </Pressable>

            <TextInput
              value={text}
              onChangeText={handleTextChange}
              editable={!disabled && !messageQuotaReached && !charQuotaReached}
              placeholder={
                messageQuotaReached || charQuotaReached
                  ? "Message request limit reached"
                  : "Message"
              }
              placeholderTextColor={colors.mutedForeground}
              multiline
              style={[styles.input, { color: colors.foreground }]}
            />

            {maxCharacters !== null ? (
              <Text
                style={[
                  styles.quotaText,
                  {
                    color:
                      exceedsCharQuota || charQuotaReached
                        ? colors.destructive
                        : colors.mutedForeground,
                  },
                ]}
              >
                {projectedTotalChars}/{maxCharacters}
              </Text>
            ) : null}

            <Pressable
              onPress={() => setShowEmoji((p) => !p)}
              style={styles.iconBtn}
              accessibilityLabel="Toggle emoji picker"
            >
              <Smile size={20} color={colors.mutedForeground} />
            </Pressable>

            {hasText ? (
              <Pressable
                onPress={() => void handleSendText()}
                disabled={sendBlocked}
                style={[
                  styles.sendBtn,
                  {
                    backgroundColor: colors.primary,
                    opacity: sendBlocked ? 0.5 : 1,
                  },
                ]}
                accessibilityLabel="Send message"
              >
                <Send size={17} color={colors.primaryForeground} />
              </Pressable>
            ) : (
              <Pressable
                onPress={() => void startRecording()}
                disabled={mediaDisabled}
                style={[styles.iconBtn, { opacity: mediaDisabled ? 0.45 : 1 }]}
                accessibilityLabel="Record voice message"
              >
                <Mic size={20} color={colors.mutedForeground} />
              </Pressable>
            )}
          </>
        )}
      </View>

      <Modal
        visible={showAttachMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAttachMenu(false)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setShowAttachMenu(false)}
        >
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.sheetTitle, { color: colors.foreground }]}>
              Share in conversation
            </Text>
            <Pressable
              onPress={() => void handlePickGallery()}
              style={styles.sheetRow}
            >
              <View
                style={[styles.sheetIcon, { backgroundColor: colors.brandSoft }]}
              >
                <ImageIcon size={20} color={colors.foreground} />
              </View>
              <Text style={[styles.sheetLabel, { color: colors.foreground }]}>
                Photo from Gallery
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void handleTakePhoto()}
              style={styles.sheetRow}
            >
              <View
                style={[styles.sheetIcon, { backgroundColor: colors.brandSoft }]}
              >
                <Camera size={20} color={colors.foreground} />
              </View>
              <Text style={[styles.sheetLabel, { color: colors.foreground }]}>
                Take Photo with Camera
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void handlePickDocument()}
              style={styles.sheetRow}
            >
              <View
                style={[styles.sheetIcon, { backgroundColor: colors.brandSoft }]}
              >
                <FileText size={20} color={colors.foreground} />
              </View>
              <Text style={[styles.sheetLabel, { color: colors.foreground }]}>
                Document or File
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 8,
  },
  replyBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 6,
  },
  replyStripe: {
    width: 3,
    height: 28,
    borderRadius: 2,
  },
  replyMeta: {
    flex: 1,
  },
  replyTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  replyTitle: {
    fontSize: 11,
    fontWeight: "700",
  },
  replySnippet: {
    fontSize: 12,
    marginTop: 1,
  },
  emojiBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    borderRadius: 16,
    borderWidth: 1,
    padding: 8,
    marginBottom: 6,
  },
  emojiCell: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  emojiText: {
    fontSize: 20,
  },
  noticeText: {
    fontSize: 11,
    fontWeight: "600",
    paddingHorizontal: 10,
    marginBottom: 4,
  },
  pill: {
    minHeight: 48,
    borderRadius: 26,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 4,
    gap: 4,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  roundSmallBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    maxHeight: 110,
    fontSize: 15,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  quotaText: {
    fontSize: 11,
    fontWeight: "600",
    paddingHorizontal: 4,
  },
  recordCenter: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 4,
  },
  recordDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: "#ef4444",
  },
  recordTime: {
    fontSize: 13,
    fontWeight: "700",
  },
  liveBars: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    overflow: "hidden",
  },
  liveBar: {
    width: 3,
    borderRadius: 2,
    backgroundColor: "#ef4444",
  },
  draftBars: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 4,
  },
  draftBar: {
    flex: 1,
    borderRadius: 2,
  },
  draftTime: {
    fontSize: 12,
    fontWeight: "600",
    paddingHorizontal: 4,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheetCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 20,
    paddingBottom: 34,
    gap: 12,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 4,
  },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 8,
  },
  sheetIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetLabel: {
    fontSize: 15,
    fontWeight: "600",
  },
});
