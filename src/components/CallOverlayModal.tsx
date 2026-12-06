import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from "lucide-react-native";
import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { formatCallDuration } from "../lib/helpers/callDisplay";
import { useCall } from "../providers/CallProvider";
import { useTheme } from "../providers/ThemeProvider";
import { Avatar } from "./Avatar";

let CachedRtcView: React.ComponentType<{
  streamURL: string;
  style?: object;
  objectFit?: "cover" | "contain";
  mirror?: boolean;
}> | null = null;

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require("@livekit/react-native-webrtc") as {
    RTCView?: typeof CachedRtcView;
  };
  CachedRtcView = mod.RTCView ?? null;
} catch {
  CachedRtcView = null;
}

export function CallOverlayModal() {
  const { colors } = useTheme();
  const {
    callState,
    activeCall,
    remotePeer,
    localStreamUrl,
    remoteStreamUrl,
    isMuted,
    isCameraOff,
    isSpeakerOn,
    elapsedSeconds,
    endReason,
    groupCallState,
    activeGroupCall,
    incomingGroupCall,
    groupParticipants,
    acceptIncomingCall,
    rejectIncomingCall,
    endActiveCall,
    toggleMute,
    toggleCamera,
    switchCamera,
    toggleSpeaker,
    joinGroupCall,
    declineIncomingGroupCall,
    leaveGroupCall,
  } = useCall();

  const isDirectActive = callState !== "idle";
  const isGroupActive = groupCallState !== "idle";
  const visible = isDirectActive || isGroupActive;

  if (!visible) return null;

  const isIncomingDirect = callState === "ringing";
  const isIncomingGroup = groupCallState === "ringing" && Boolean(incomingGroupCall);
  const isVideoCall =
    activeCall?.callType === "video" ||
    activeGroupCall?.callType === "video" ||
    incomingGroupCall?.summary.callType === "video";

  const displayName = isDirectActive
    ? remotePeer?.name || "Call"
    : activeGroupCall?.conversationName ||
      incomingGroupCall?.summary.conversationName ||
      "Group Call";

  const statusLabel = isDirectActive
    ? callState === "calling"
      ? "Calling..."
      : callState === "ringing"
        ? `Incoming ${activeCall?.callType || "audio"} call`
        : callState === "connecting"
          ? "Connecting..."
          : callState === "ended"
            ? endReason || "Call ended"
            : formatCallDuration(elapsedSeconds)
    : groupCallState === "ringing"
      ? `Incoming group ${incomingGroupCall?.summary.callType || "audio"} call`
      : groupCallState === "connecting"
        ? "Joining group call..."
        : `${groupParticipants.length} in call · ${formatCallDuration(elapsedSeconds)}`;

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent>
      <SafeAreaView style={styles.overlay}>
        {isVideoCall && remoteStreamUrl && CachedRtcView ? (
          <CachedRtcView
            streamURL={remoteStreamUrl}
            style={StyleSheet.absoluteFill}
            objectFit="cover"
          />
        ) : null}

        {isVideoCall && localStreamUrl && !isCameraOff && CachedRtcView ? (
          <View style={styles.localPip}>
            <CachedRtcView
              streamURL={localStreamUrl}
              style={StyleSheet.absoluteFill}
              objectFit="cover"
              mirror
            />
          </View>
        ) : null}

        <View style={styles.topInfo}>
          <Avatar
            uri={remotePeer?.avatarUrl}
            name={displayName}
            size={88}
            isGroup={!isDirectActive}
          />
          <Text style={styles.nameText}>{displayName}</Text>
          <Text style={styles.statusText}>{statusLabel}</Text>
        </View>

        <View style={styles.controlsBar}>
          {isIncomingDirect || isIncomingGroup ? (
            <View style={styles.incomingActions}>
              <Pressable
                onPress={
                  isIncomingDirect
                    ? rejectIncomingCall
                    : declineIncomingGroupCall
                }
                style={[styles.roundBtn, { backgroundColor: "#dc2626" }]}
                accessibilityLabel="Decline call"
              >
                <PhoneOff size={26} color="#ffffff" />
              </Pressable>

              <Pressable
                onPress={() => {
                  if (isIncomingDirect) {
                    void acceptIncomingCall();
                  } else if (incomingGroupCall) {
                    void joinGroupCall({
                      callId: incomingGroupCall.summary.callId,
                    });
                  }
                }}
                style={[styles.roundBtn, { backgroundColor: "#16a34a" }]}
                accessibilityLabel="Accept call"
              >
                {isVideoCall ? (
                  <Video size={26} color="#ffffff" />
                ) : (
                  <Phone size={26} color="#ffffff" />
                )}
              </Pressable>
            </View>
          ) : (
            <View style={styles.activeActions}>
              <Pressable
                onPress={toggleMute}
                style={[
                  styles.controlBtn,
                  isMuted && { backgroundColor: colors.primary },
                ]}
                accessibilityLabel={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted ? (
                  <MicOff size={22} color="#17232c" />
                ) : (
                  <Mic size={22} color="#ffffff" />
                )}
              </Pressable>

              <Pressable
                onPress={toggleSpeaker}
                style={[
                  styles.controlBtn,
                  isSpeakerOn && { backgroundColor: colors.primary },
                ]}
                accessibilityLabel="Toggle speaker"
              >
                {isSpeakerOn ? (
                  <Volume2 size={22} color="#17232c" />
                ) : (
                  <VolumeX size={22} color="#ffffff" />
                )}
              </Pressable>

              {isVideoCall ? (
                <>
                  <Pressable
                    onPress={toggleCamera}
                    style={[
                      styles.controlBtn,
                      isCameraOff && { backgroundColor: colors.primary },
                    ]}
                    accessibilityLabel="Toggle camera"
                  >
                    {isCameraOff ? (
                      <VideoOff size={22} color="#17232c" />
                    ) : (
                      <Video size={22} color="#ffffff" />
                    )}
                  </Pressable>

                  <Pressable
                    onPress={switchCamera}
                    style={styles.controlBtn}
                    accessibilityLabel="Switch camera"
                  >
                    <RefreshCw size={20} color="#ffffff" />
                  </Pressable>
                </>
              ) : null}

              <Pressable
                onPress={isDirectActive ? endActiveCall : leaveGroupCall}
                style={[styles.roundBtn, { backgroundColor: "#dc2626" }]}
                accessibilityLabel="End call"
              >
                <PhoneOff size={24} color="#ffffff" />
              </Pressable>
            </View>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "#17232c",
    justifyContent: "space-between",
    paddingVertical: 40,
    paddingHorizontal: 24,
  },
  localPip: {
    position: "absolute",
    top: 56,
    right: 20,
    width: 108,
    height: 154,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.25)",
    zIndex: 10,
  },
  topInfo: {
    alignItems: "center",
    marginTop: 56,
  },
  nameText: {
    marginTop: 18,
    fontSize: 26,
    fontWeight: "700",
    color: "#ffffff",
    textAlign: "center",
  },
  statusText: {
    marginTop: 6,
    fontSize: 15,
    color: "rgba(255,255,255,0.75)",
  },
  controlsBar: {
    marginBottom: 24,
    alignItems: "center",
  },
  incomingActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 54,
  },
  activeActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.42)",
  },
  controlBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  roundBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
  },
});
