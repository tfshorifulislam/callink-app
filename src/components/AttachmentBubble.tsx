import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Download, FileText, X } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  getAuthorizedMediaHeaders,
  resolveAuthorizedMediaUrl,
} from "../lib/api/messagesApi";
import { formatFileSize } from "../lib/helpers/voiceHelpers";
import { useTheme } from "../providers/ThemeProvider";
import type { MessageAttachmentMetadata } from "../types/chat";

type AttachmentBubbleProps = {
  attachment: MessageAttachmentMetadata;
  localUri?: string;
  isImage: boolean;
  isSending?: boolean;
};

export function AttachmentBubble({
  attachment,
  localUri,
  isImage,
  isSending = false,
}: AttachmentBubbleProps) {
  const { colors } = useTheme();
  const [headers, setHeaders] = useState<Record<string, string>>({});
  const [viewerOpen, setViewerOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    void getAuthorizedMediaHeaders().then(setHeaders);
  }, []);

  const remoteUrl = attachment.url
    ? resolveAuthorizedMediaUrl(attachment.url)
    : null;
  const imageSource = localUri
    ? { uri: localUri }
    : remoteUrl
      ? { uri: remoteUrl, headers }
      : null;

  const handleDownloadAndOpen = async () => {
    if (downloading) return;
    setDownloading(true);
    setErrorText(null);
    try {
      let targetUri = localUri;
      if (!targetUri && remoteUrl) {
        const safeName = attachment.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
        const dest = `${FileSystem.cacheDirectory}${attachment.id}_${safeName}`;
        const authHeaders = await getAuthorizedMediaHeaders();
        const res = await FileSystem.downloadAsync(remoteUrl, dest, {
          headers: authHeaders,
        });
        if (res.status < 200 || res.status >= 300) {
          throw new Error(`Download failed (${res.status})`);
        }
        targetUri = res.uri;
      }

      if (!targetUri) {
        throw new Error("File unavailable");
      }

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(targetUri, {
          mimeType: attachment.mimeType,
          dialogTitle: attachment.fileName,
        });
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : "Failed to open file");
    } finally {
      setDownloading(false);
    }
  };

  if (isImage && imageSource) {
    return (
      <>
        <Pressable
          onPress={() => setViewerOpen(true)}
          style={styles.imageWrap}
        >
          <Image
            source={imageSource}
            style={styles.imageThumb}
            resizeMode="cover"
          />
          {isSending ? (
            <View style={styles.uploadingOverlay}>
              <ActivityIndicator size="small" color="#ffffff" />
            </View>
          ) : null}
        </Pressable>

        <Modal
          visible={viewerOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setViewerOpen(false)}
        >
          <View style={styles.fullscreenOverlay}>
            <Pressable
              onPress={() => setViewerOpen(false)}
              style={styles.closeBtn}
              accessibilityLabel="Close image"
            >
              <X size={24} color="#ffffff" />
            </Pressable>
            <Image
              source={imageSource}
              style={styles.fullscreenImage}
              resizeMode="contain"
            />
            <Pressable
              onPress={() => void handleDownloadAndOpen()}
              style={styles.shareBtn}
            >
              <Download size={18} color="#ffffff" />
              <Text style={styles.shareBtnText}>Save / Share</Text>
            </Pressable>
          </View>
        </Modal>
      </>
    );
  }

  return (
    <View>
      <Pressable
        onPress={() => void handleDownloadAndOpen()}
        style={[
          styles.fileCard,
          { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
        ]}
      >
        <View
          style={[styles.fileIconWrap, { backgroundColor: colors.brandSoft }]}
        >
          {downloading || isSending ? (
            <ActivityIndicator size="small" color={colors.foreground} />
          ) : (
            <FileText size={20} color={colors.foreground} />
          )}
        </View>
        <View style={styles.fileMeta}>
          <Text
            numberOfLines={1}
            style={[styles.fileName, { color: colors.foreground }]}
          >
            {attachment.fileName}
          </Text>
          <Text style={[styles.fileSize, { color: colors.mutedForeground }]}>
            {formatFileSize(attachment.byteSize)} ·{" "}
            {attachment.mimeType.split("/")[1]?.toUpperCase() || "FILE"}
          </Text>
        </View>
        <Download size={16} color={colors.mutedForeground} />
      </Pressable>
      {errorText ? (
        <Text style={[styles.errorText, { color: colors.destructive }]}>
          {errorText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  imageWrap: {
    borderRadius: 12,
    overflow: "hidden",
    position: "relative",
  },
  imageThumb: {
    width: 210,
    height: 170,
    borderRadius: 12,
  },
  uploadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  fullscreenOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.95)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  closeBtn: {
    position: "absolute",
    top: 48,
    right: 20,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  fullscreenImage: {
    width: "100%",
    height: "75%",
  },
  shareBtn: {
    marginTop: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  shareBtnText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "600",
  },
  fileCard: {
    width: 224,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  fileIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  fileMeta: {
    flex: 1,
  },
  fileName: {
    fontSize: 13,
    fontWeight: "600",
  },
  fileSize: {
    fontSize: 11,
    marginTop: 2,
  },
  errorText: {
    marginTop: 4,
    fontSize: 10,
  },
});
