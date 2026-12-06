import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { PermissionsAndroid, Platform } from "react-native";
import { getActiveGroupCalls, getIceServers } from "../lib/api/callsApi";
import {
  configurePlaybackAudioMode,
  configureRecordingAudioMode,
  triggerHapticFeedback,
} from "../lib/audioFeedback";
import {
  type CallIceCandidatePayload,
  type CallIncomingPayload,
  type CallSdpPayload,
  type CallStateEventPayload,
  getSocket,
  type GroupCallEndPayload,
  type GroupCallIncomingPayload,
  type GroupCallJoinAckData,
  type GroupCallParticipantJoinedPayload,
  type GroupCallParticipantLeftPayload,
  type GroupCallParticipantUpdatePayload,
  type GroupCallStartAckData,
  SOCKET_EVENTS,
  type SocketAck,
} from "../lib/socket";
import type {
  ActiveGroupCallSummary,
  CallParticipantProfile,
  CallRecord,
  CallType,
  CallUiState,
  GroupCallParticipant,
  GroupCallUiState,
} from "../types/chat";
import { useAuth } from "./AuthProvider";
import { useChat } from "./ChatProvider";

type WebRtcModule = typeof import("@livekit/react-native-webrtc");
type LiveKitRnModule = typeof import("@livekit/react-native");

let cachedWebRtc: WebRtcModule | null = null;
let cachedLiveKitRn: LiveKitRnModule | null = null;
let globalsRegistered = false;

function loadWebRtcModule(): WebRtcModule | null {
  if (cachedWebRtc) return cachedWebRtc;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedWebRtc = require("@livekit/react-native-webrtc") as WebRtcModule;
    return cachedWebRtc;
  } catch {
    return null;
  }
}

function loadLiveKitModule(): LiveKitRnModule | null {
  if (cachedLiveKitRn) return cachedLiveKitRn;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("@livekit/react-native") as LiveKitRnModule;
    if (!globalsRegistered && typeof mod.registerGlobals === "function") {
      mod.registerGlobals();
      globalsRegistered = true;
    }
    cachedLiveKitRn = mod;
    return mod;
  } catch {
    return null;
  }
}

async function ensureCallPermissions(callType: CallType): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  const perms = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
  if (callType === "video") {
    perms.push(PermissionsAndroid.PERMISSIONS.CAMERA);
  }
  const results = await PermissionsAndroid.requestMultiple(perms);
  return perms.every(
    (p) => results[p] === PermissionsAndroid.RESULTS.GRANTED
  );
}

type CallContextValue = {
  callState: CallUiState;
  activeCall: CallRecord | null;
  remotePeer: CallParticipantProfile | null;
  localStreamUrl: string | null;
  remoteStreamUrl: string | null;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeakerOn: boolean;
  elapsedSeconds: number;
  callError: string | null;
  endReason: string | null;
  groupCallState: GroupCallUiState;
  activeGroupCall: ActiveGroupCallSummary | null;
  incomingGroupCall: GroupCallIncomingPayload | null;
  activeCallsByConversation: Record<string, ActiveGroupCallSummary>;
  groupParticipants: GroupCallParticipant[];
  startDirectCall: (
    conversationId: string,
    callType: CallType,
    peer: CallParticipantProfile
  ) => Promise<void>;
  acceptIncomingCall: () => Promise<void>;
  rejectIncomingCall: () => void;
  endActiveCall: () => void;
  toggleMute: () => void;
  toggleCamera: () => void;
  switchCamera: () => void;
  toggleSpeaker: () => void;
  startGroupCall: (conversationId: string, callType: CallType) => Promise<void>;
  joinGroupCall: (input: {
    callId?: string;
    conversationId?: string;
  }) => Promise<void>;
  declineIncomingGroupCall: () => void;
  leaveGroupCall: () => void;
  endGroupCallForAll: () => void;
  clearCallError: () => void;
};

const CallContext = createContext<CallContextValue | null>(null);

export function CallProvider({ children }: { children: React.ReactNode }) {
  const { user: currentUser, status: authStatus } = useAuth();
  const {
    mutedConversationIds,
    recordFinalizedCall,
  } = useChat();

  const [callState, setCallState] = useState<CallUiState>("idle");
  const [activeCall, setActiveCall] = useState<CallRecord | null>(null);
  const [remotePeer, setRemotePeer] = useState<CallParticipantProfile | null>(
    null
  );
  const [localStreamUrl, setLocalStreamUrl] = useState<string | null>(null);
  const [remoteStreamUrl, setRemoteStreamUrl] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [callError, setCallError] = useState<string | null>(null);
  const [endReason, setEndReason] = useState<string | null>(null);

  const [groupCallState, setGroupCallState] =
    useState<GroupCallUiState>("idle");
  const [activeGroupCall, setActiveGroupCall] =
    useState<ActiveGroupCallSummary | null>(null);
  const [incomingGroupCall, setIncomingGroupCall] =
    useState<GroupCallIncomingPayload | null>(null);
  const [activeCallsByConversation, setActiveCallsByConversation] = useState<
    Record<string, ActiveGroupCallSummary>
  >({});
  const [groupParticipants, setGroupParticipants] = useState<
    GroupCallParticipant[]
  >([]);

  const pcRef = useRef<InstanceType<WebRtcModule["RTCPeerConnection"]> | null>(
    null
  );
  const localStreamRef = useRef<InstanceType<
    WebRtcModule["MediaStream"]
  > | null>(null);
  const livekitRoomRef = useRef<import("livekit-client").Room | null>(null);
  const activeCallRef = useRef<CallRecord | null>(null);
  const callStateRef = useRef<CallUiState>("idle");
  const activeGroupCallRef = useRef<ActiveGroupCallSummary | null>(null);
  const pendingIceRef = useRef<
    Array<{
      candidate: string;
      sdpMid?: string | null;
      sdpMLineIndex?: number | null;
    }>
  >([]);
  const durationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mutedConversationsRef = useRef(mutedConversationIds);

  useEffect(() => {
    mutedConversationsRef.current = mutedConversationIds;
  }, [mutedConversationIds]);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  useEffect(() => {
    activeGroupCallRef.current = activeGroupCall;
  }, [activeGroupCall]);

  const clearTimers = useCallback(() => {
    if (durationTimerRef.current) {
      clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  const cleanupDirectMedia = useCallback(() => {
    pendingIceRef.current = [];
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // Ignore close error
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore stop error
        }
      }
      localStreamRef.current = null;
    }
    setLocalStreamUrl(null);
    setRemoteStreamUrl(null);
    setIsMuted(false);
    setIsCameraOff(false);
    void configurePlaybackAudioMode(false);
  }, []);

  const finishDirectCallUi = useCallback(
    (reason: string | null, finalized?: CallRecord) => {
      clearTimers();
      cleanupDirectMedia();
      if (finalized) {
        recordFinalizedCall(finalized);
      }
      setEndReason(reason);
      setCallState("ended");
      resetTimerRef.current = setTimeout(() => {
        setCallState("idle");
        setActiveCall(null);
        setRemotePeer(null);
        setElapsedSeconds(0);
        setEndReason(null);
      }, 1400);
    },
    [cleanupDirectMedia, clearTimers, recordFinalizedCall]
  );

  const cleanupGroupCall = useCallback(() => {
    clearTimers();
    if (livekitRoomRef.current) {
      try {
        void livekitRoomRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      livekitRoomRef.current = null;
    }
    setActiveGroupCall(null);
    setIncomingGroupCall(null);
    setGroupParticipants([]);
    setGroupCallState("idle");
    setIsMuted(false);
    setIsCameraOff(false);
    setElapsedSeconds(0);
    void configurePlaybackAudioMode(false);
  }, [clearTimers]);

  const startDurationTimer = useCallback(() => {
    clearTimers();
    setElapsedSeconds(0);
    durationTimerRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
  }, [clearTimers]);

  const createPeerConnection = useCallback(
    async (
      callId: string,
      stream: InstanceType<WebRtcModule["MediaStream"]>
    ) => {
      const webrtc = loadWebRtcModule();
      if (!webrtc) {
        throw new Error(
          "Native WebRTC is unavailable in Expo Go. Build an Android APK via EAS to make calls."
        );
      }

      const iceServers = await getIceServers().catch(() => [
        { urls: "stun:stun.l.google.com:19302" },
      ]);
      const pc = new webrtc.RTCPeerConnection({ iceServers });

      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }

      const pcAny = pc as unknown as {
        onicecandidate:
          | ((e: { candidate: { toJSON?: () => unknown } | null }) => void)
          | null;
        ontrack:
          | ((e: { streams?: Array<{ toURL?: () => string }> }) => void)
          | null;
        onconnectionstatechange: (() => void) | null;
        connectionState?: string;
      };

      pcAny.onicecandidate = (event) => {
        if (!event.candidate) return;
        const candidateJson =
          typeof event.candidate.toJSON === "function"
            ? event.candidate.toJSON()
            : event.candidate;
        getSocket().emit(SOCKET_EVENTS.CALL_ICE_CANDIDATE, {
          callId,
          candidate: candidateJson,
        });
      };

      pcAny.ontrack = (event) => {
        const remote = event.streams?.[0];
        if (remote && typeof remote.toURL === "function") {
          setRemoteStreamUrl(remote.toURL());
        }
      };

      pcAny.onconnectionstatechange = () => {
        if (pcAny.connectionState === "connected") {
          setCallState("connected");
          startDurationTimer();
        }
      };

      pcRef.current = pc;
      return pc;
    },
    [startDurationTimer]
  );

  // Sync active group calls & register Socket.IO call listeners
  useEffect(() => {
    if (authStatus !== "authenticated" || !currentUser) return;

    void getActiveGroupCalls()
      .then((list) => {
        const map: Record<string, ActiveGroupCallSummary> = {};
        for (const item of list) {
          map[item.conversationId] = item;
        }
        setActiveCallsByConversation(map);
      })
      .catch(() => {});

    const socket = getSocket();

    const onCallIncoming = (payload: CallIncomingPayload) => {
      if (callStateRef.current !== "idle") {
        socket.emit(SOCKET_EVENTS.CALL_BUSY, { callId: payload.call.id });
        return;
      }
      setActiveCall(payload.call);
      setRemotePeer(payload.caller);
      setCallState("ringing");
      setIsSpeakerOn(payload.call.callType === "video");
      if (!mutedConversationsRef.current.has(payload.call.conversationId)) {
        void triggerHapticFeedback("medium");
      }
    };

    const onCallAccepted = async (payload: CallStateEventPayload) => {
      if (activeCallRef.current?.id !== payload.callId) return;
      const webrtc = loadWebRtcModule();
      const stream = localStreamRef.current;
      if (!webrtc || !stream) return;

      try {
        setCallState("connecting");
        const pc = await createPeerConnection(payload.callId, stream);
        const offer = await pc.createOffer({});
        await pc.setLocalDescription(offer);
        socket.emit(SOCKET_EVENTS.CALL_OFFER, {
          callId: payload.callId,
          sdp: offer,
        });
      } catch (err) {
        setCallError(
          err instanceof Error ? err.message : "Failed to connect call"
        );
        finishDirectCallUi("Connection failed");
      }
    };

    const onCallOffer = async (payload: CallSdpPayload) => {
      if (activeCallRef.current?.id !== payload.callId) return;
      const webrtc = loadWebRtcModule();
      const pc = pcRef.current;
      if (!webrtc || !pc) return;

      try {
        await pc.setRemoteDescription(
          new webrtc.RTCSessionDescription(payload.sdp)
        );
        for (const candidate of pendingIceRef.current) {
          await pc.addIceCandidate(new webrtc.RTCIceCandidate(candidate));
        }
        pendingIceRef.current = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit(SOCKET_EVENTS.CALL_ANSWER, {
          callId: payload.callId,
          sdp: answer,
        });
        setCallState("connected");
        startDurationTimer();
      } catch {
        finishDirectCallUi("Connection failed");
      }
    };

    const onCallAnswer = async (payload: CallSdpPayload) => {
      if (activeCallRef.current?.id !== payload.callId) return;
      const webrtc = loadWebRtcModule();
      const pc = pcRef.current;
      if (!webrtc || !pc) return;

      try {
        await pc.setRemoteDescription(
          new webrtc.RTCSessionDescription(payload.sdp)
        );
        for (const candidate of pendingIceRef.current) {
          await pc.addIceCandidate(new webrtc.RTCIceCandidate(candidate));
        }
        pendingIceRef.current = [];
        setCallState("connected");
        startDurationTimer();
      } catch {
        finishDirectCallUi("Connection failed");
      }
    };

    const onCallIceCandidate = async (payload: CallIceCandidatePayload) => {
      if (activeCallRef.current?.id !== payload.callId) return;
      const webrtc = loadWebRtcModule();
      const pc = pcRef.current;
      if (!webrtc || !pc || !pc.remoteDescription) {
        pendingIceRef.current.push(payload.candidate);
        return;
      }
      try {
        await pc.addIceCandidate(new webrtc.RTCIceCandidate(payload.candidate));
      } catch {
        // Ignore stale ICE candidates
      }
    };

    const onCallRejected = (payload: CallStateEventPayload) => {
      if (activeCallRef.current?.id === payload.callId) {
        finishDirectCallUi("Call declined", payload.call);
      }
    };

    const onCallCancelled = (payload: CallStateEventPayload) => {
      if (activeCallRef.current?.id === payload.callId) {
        finishDirectCallUi("Call cancelled", payload.call);
      }
    };

    const onCallBusy = (payload: CallStateEventPayload) => {
      if (activeCallRef.current?.id === payload.callId) {
        finishDirectCallUi("User is busy", payload.call);
      }
    };

    const onCallEnded = (payload: CallStateEventPayload) => {
      if (activeCallRef.current?.id === payload.callId) {
        finishDirectCallUi("Call ended", payload.call);
      } else if (payload.call) {
        recordFinalizedCall(payload.call);
      }
    };

    const onGroupIncoming = (payload: GroupCallIncomingPayload) => {
      setActiveCallsByConversation((prev) => ({
        ...prev,
        [payload.summary.conversationId]: payload.summary,
      }));
      if (
        payload.startedBy.id !== currentUser.id &&
        !activeGroupCallRef.current
      ) {
        setIncomingGroupCall(payload);
        setGroupCallState("ringing");
        if (
          !mutedConversationsRef.current.has(payload.summary.conversationId)
        ) {
          void triggerHapticFeedback("medium");
        }
      }
    };

    const onGroupUpdate = (payload: GroupCallParticipantUpdatePayload) => {
      setActiveCallsByConversation((prev) => ({
        ...prev,
        [payload.conversationId]: payload.summary,
      }));
      if (activeGroupCallRef.current?.callId === payload.callId) {
        setActiveGroupCall(payload.summary);
        setGroupParticipants(payload.summary.participants);
      }
    };

    const onGroupJoined = (payload: GroupCallParticipantJoinedPayload) => {
      if (activeGroupCallRef.current?.callId === payload.callId) {
        setActiveGroupCall(payload.summary);
        setGroupParticipants(payload.summary.participants);
      }
    };

    const onGroupLeft = (payload: GroupCallParticipantLeftPayload) => {
      if (activeGroupCallRef.current?.callId === payload.callId) {
        setActiveGroupCall(payload.summary);
        setGroupParticipants(payload.participants);
      }
    };

    const onGroupEnd = (payload: GroupCallEndPayload) => {
      setActiveCallsByConversation((prev) => {
        const next = { ...prev };
        delete next[payload.conversationId];
        return next;
      });
      if (payload.call) {
        recordFinalizedCall(payload.call);
      }
      if (activeGroupCallRef.current?.callId === payload.callId) {
        cleanupGroupCall();
      }
    };

    socket.on(SOCKET_EVENTS.CALL_INCOMING, onCallIncoming);
    socket.on(SOCKET_EVENTS.CALL_ACCEPTED, onCallAccepted);
    socket.on(SOCKET_EVENTS.CALL_OFFER, onCallOffer);
    socket.on(SOCKET_EVENTS.CALL_ANSWER, onCallAnswer);
    socket.on(SOCKET_EVENTS.CALL_ICE_CANDIDATE, onCallIceCandidate);
    socket.on(SOCKET_EVENTS.CALL_REJECTED, onCallRejected);
    socket.on(SOCKET_EVENTS.CALL_CANCELLED, onCallCancelled);
    socket.on(SOCKET_EVENTS.CALL_BUSY, onCallBusy);
    socket.on(SOCKET_EVENTS.CALL_ENDED, onCallEnded);
    socket.on(SOCKET_EVENTS.GROUP_CALL_INCOMING, onGroupIncoming);
    socket.on(SOCKET_EVENTS.GROUP_CALL_PARTICIPANT_UPDATE, onGroupUpdate);
    socket.on(SOCKET_EVENTS.GROUP_CALL_PARTICIPANT_JOINED, onGroupJoined);
    socket.on(SOCKET_EVENTS.GROUP_CALL_PARTICIPANT_LEFT, onGroupLeft);
    socket.on(SOCKET_EVENTS.GROUP_CALL_END, onGroupEnd);

    return () => {
      socket.off(SOCKET_EVENTS.CALL_INCOMING, onCallIncoming);
      socket.off(SOCKET_EVENTS.CALL_ACCEPTED, onCallAccepted);
      socket.off(SOCKET_EVENTS.CALL_OFFER, onCallOffer);
      socket.off(SOCKET_EVENTS.CALL_ANSWER, onCallAnswer);
      socket.off(SOCKET_EVENTS.CALL_ICE_CANDIDATE, onCallIceCandidate);
      socket.off(SOCKET_EVENTS.CALL_REJECTED, onCallRejected);
      socket.off(SOCKET_EVENTS.CALL_CANCELLED, onCallCancelled);
      socket.off(SOCKET_EVENTS.CALL_BUSY, onCallBusy);
      socket.off(SOCKET_EVENTS.CALL_ENDED, onCallEnded);
      socket.off(SOCKET_EVENTS.GROUP_CALL_INCOMING, onGroupIncoming);
      socket.off(SOCKET_EVENTS.GROUP_CALL_PARTICIPANT_UPDATE, onGroupUpdate);
      socket.off(SOCKET_EVENTS.GROUP_CALL_PARTICIPANT_JOINED, onGroupJoined);
      socket.off(SOCKET_EVENTS.GROUP_CALL_PARTICIPANT_LEFT, onGroupLeft);
      socket.off(SOCKET_EVENTS.GROUP_CALL_END, onGroupEnd);
    };
  }, [
    authStatus,
    cleanupGroupCall,
    createPeerConnection,
    currentUser,
    finishDirectCallUi,
    recordFinalizedCall,
    startDurationTimer,
  ]);

  const startDirectCall = useCallback(
    async (
      conversationId: string,
      callType: CallType,
      peer: CallParticipantProfile
    ) => {
      if (callStateRef.current !== "idle") return;
      const webrtc = loadWebRtcModule();
      if (!webrtc) {
        setCallError(
          "Native WebRTC is unavailable in Expo Go. Build an Android APK via EAS to place calls."
        );
        return;
      }

      const granted = await ensureCallPermissions(callType);
      if (!granted) {
        setCallError("Microphone and camera permissions are required for calls.");
        return;
      }

      setCallError(null);
      setEndReason(null);
      setRemotePeer(peer);
      setCallState("calling");
      const speaker = callType === "video";
      setIsSpeakerOn(speaker);
      await configureRecordingAudioMode();

      try {
        const stream = (await webrtc.mediaDevices.getUserMedia({
          audio: true,
          video: callType === "video" ? { facingMode: "user" } : false,
        })) as unknown as InstanceType<WebRtcModule["MediaStream"]>;
        localStreamRef.current = stream;
        if (typeof (stream as { toURL?: () => string }).toURL === "function") {
          setLocalStreamUrl((stream as { toURL: () => string }).toURL());
        }

        getSocket().emit(
          SOCKET_EVENTS.CALL_INITIATE,
          { conversationId, callType },
          (ack: SocketAck<CallRecord>) => {
            if (!ack.ok || !ack.data) {
              setCallError(ack.error || "Unable to start call");
              finishDirectCallUi(ack.error || "Call failed", ack.data);
              return;
            }
            setActiveCall(ack.data);
          }
        );
      } catch (err) {
        setCallError(
          err instanceof Error ? err.message : "Failed to access media devices"
        );
        cleanupDirectMedia();
        setCallState("idle");
        setRemotePeer(null);
      }
    },
    [cleanupDirectMedia, finishDirectCallUi]
  );

  const acceptIncomingCall = useCallback(async () => {
    const call = activeCallRef.current;
    if (!call || callStateRef.current !== "ringing") return;

    const webrtc = loadWebRtcModule();
    if (!webrtc) {
      setCallError(
        "Native WebRTC is unavailable in Expo Go. Build an Android APK via EAS to accept calls."
      );
      return;
    }

    const granted = await ensureCallPermissions(call.callType);
    if (!granted) {
      getSocket().emit(SOCKET_EVENTS.CALL_REJECT, { callId: call.id });
      finishDirectCallUi("Permission denied");
      return;
    }

    setCallState("connecting");
    await configureRecordingAudioMode();

    try {
      const stream = (await webrtc.mediaDevices.getUserMedia({
        audio: true,
        video: call.callType === "video" ? { facingMode: "user" } : false,
      })) as unknown as InstanceType<WebRtcModule["MediaStream"]>;
      localStreamRef.current = stream;
      if (typeof (stream as { toURL?: () => string }).toURL === "function") {
        setLocalStreamUrl((stream as { toURL: () => string }).toURL());
      }

      await createPeerConnection(call.id, stream);
      getSocket().emit(
        SOCKET_EVENTS.CALL_ACCEPT,
        { callId: call.id },
        (ack: SocketAck<CallRecord>) => {
          if (!ack.ok || !ack.data) {
            finishDirectCallUi(ack.error || "Failed to accept call");
            return;
          }
          setActiveCall(ack.data);
        }
      );
    } catch (err) {
      getSocket().emit(SOCKET_EVENTS.CALL_REJECT, { callId: call.id });
      finishDirectCallUi(
        err instanceof Error ? err.message : "Failed to accept call"
      );
    }
  }, [createPeerConnection, finishDirectCallUi]);

  const rejectIncomingCall = useCallback(() => {
    const call = activeCallRef.current;
    if (!call) return;
    getSocket().emit(
      SOCKET_EVENTS.CALL_REJECT,
      { callId: call.id },
      (ack: SocketAck<CallRecord>) => {
        finishDirectCallUi("Call declined", ack.data);
      }
    );
  }, [finishDirectCallUi]);

  const endActiveCall = useCallback(() => {
    const call = activeCallRef.current;
    if (!call) {
      cleanupDirectMedia();
      setCallState("idle");
      return;
    }
    const event =
      callStateRef.current === "calling"
        ? SOCKET_EVENTS.CALL_CANCEL
        : SOCKET_EVENTS.CALL_END;
    getSocket().emit(event, { callId: call.id }, (ack: SocketAck<CallRecord>) => {
      finishDirectCallUi("Call ended", ack.data);
    });
  }, [cleanupDirectMedia, finishDirectCallUi]);

  const connectLiveKitRoom = useCallback(
    async (livekitUrl: string, token: string, callType: CallType) => {
      loadLiveKitModule();
      const { Room } = await import("livekit-client");
      const room = new Room({ adaptiveStream: true, dynacast: true });
      await room.connect(livekitUrl, token);
      await room.localParticipant.setMicrophoneEnabled(true);
      if (callType === "video") {
        await room.localParticipant.setCameraEnabled(true);
      }
      livekitRoomRef.current = room;
    },
    []
  );

  const startGroupCall = useCallback(
    async (conversationId: string, callType: CallType) => {
      if (groupCallState !== "idle") return;
      const granted = await ensureCallPermissions(callType);
      if (!granted) {
        setCallError("Microphone and camera permissions are required.");
        return;
      }

      setGroupCallState("connecting");
      getSocket().emit(
        SOCKET_EVENTS.GROUP_CALL_START,
        { conversationId, callType },
        async (ack: SocketAck<GroupCallStartAckData>) => {
          if (!ack.ok || !ack.data?.token || !ack.data.livekitUrl) {
            setCallError(ack.error || "Failed to start group call");
            cleanupGroupCall();
            return;
          }
          try {
            setActiveGroupCall(ack.data.summary);
            setGroupParticipants(ack.data.summary.participants);
            await connectLiveKitRoom(
              ack.data.livekitUrl,
              ack.data.token,
              callType
            );
            setGroupCallState("connected");
            startDurationTimer();
          } catch (err) {
            setCallError(
              err instanceof Error ? err.message : "Failed to join LiveKit room"
            );
            cleanupGroupCall();
          }
        }
      );
    },
    [cleanupGroupCall, connectLiveKitRoom, groupCallState, startDurationTimer]
  );

  const joinGroupCall = useCallback(
    async (input: { callId?: string; conversationId?: string }) => {
      const targetCallType =
        incomingGroupCall?.summary.callType ?? "audio";
      const granted = await ensureCallPermissions(targetCallType);
      if (!granted) {
        setCallError("Microphone and camera permissions are required.");
        return;
      }

      setIncomingGroupCall(null);
      setGroupCallState("connecting");
      getSocket().emit(
        SOCKET_EVENTS.GROUP_CALL_JOIN,
        input,
        async (ack: SocketAck<GroupCallJoinAckData>) => {
          if (!ack.ok || !ack.data?.token || !ack.data.livekitUrl) {
            setCallError(ack.error || "Failed to join group call");
            cleanupGroupCall();
            return;
          }
          try {
            setActiveGroupCall(ack.data.summary);
            setGroupParticipants(ack.data.summary.participants);
            await connectLiveKitRoom(
              ack.data.livekitUrl,
              ack.data.token,
              ack.data.summary.callType
            );
            setGroupCallState("connected");
            startDurationTimer();
          } catch (err) {
            setCallError(
              err instanceof Error ? err.message : "Failed to join LiveKit room"
            );
            cleanupGroupCall();
          }
        }
      );
    },
    [
      cleanupGroupCall,
      connectLiveKitRoom,
      incomingGroupCall?.summary.callType,
      startDurationTimer,
    ]
  );

  const declineIncomingGroupCall = useCallback(() => {
    setIncomingGroupCall(null);
    if (groupCallState === "ringing") {
      setGroupCallState("idle");
    }
  }, [groupCallState]);

  const leaveGroupCall = useCallback(() => {
    const callId = activeGroupCallRef.current?.callId;
    if (callId) {
      getSocket().emit(SOCKET_EVENTS.GROUP_CALL_LEAVE, { callId });
    }
    cleanupGroupCall();
  }, [cleanupGroupCall]);

  const endGroupCallForAll = useCallback(() => {
    const callId = activeGroupCallRef.current?.callId;
    if (callId) {
      getSocket().emit(SOCKET_EVENTS.GROUP_CALL_END, { callId });
    }
    cleanupGroupCall();
  }, [cleanupGroupCall]);

  const toggleMute = useCallback(() => {
    const next = !isMuted;
    setIsMuted(next);
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getAudioTracks()) {
        track.enabled = !next;
      }
    }
    if (livekitRoomRef.current) {
      void livekitRoomRef.current.localParticipant.setMicrophoneEnabled(!next);
    }
    if (activeGroupCallRef.current) {
      getSocket().emit(SOCKET_EVENTS.GROUP_CALL_MUTE, {
        callId: activeGroupCallRef.current.callId,
        isMuted: next,
      });
    }
  }, [isMuted]);

  const toggleCamera = useCallback(() => {
    const next = !isCameraOff;
    setIsCameraOff(next);
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getVideoTracks()) {
        track.enabled = !next;
      }
    }
    if (livekitRoomRef.current) {
      void livekitRoomRef.current.localParticipant.setCameraEnabled(!next);
    }
    if (activeGroupCallRef.current) {
      getSocket().emit(SOCKET_EVENTS.GROUP_CALL_CAMERA, {
        callId: activeGroupCallRef.current.callId,
        isCameraOff: next,
      });
    }
  }, [isCameraOff]);

  const switchCamera = useCallback(() => {
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getVideoTracks()) {
        const switchFn = (track as unknown as { _switchCamera?: () => void })
          ._switchCamera;
        if (typeof switchFn === "function") {
          switchFn.call(track);
        }
      }
    }
  }, []);

  const toggleSpeaker = useCallback(() => {
    const next = !isSpeakerOn;
    setIsSpeakerOn(next);
    void configurePlaybackAudioMode(next);
  }, [isSpeakerOn]);

  return (
    <CallContext.Provider
      value={{
        callState,
        activeCall,
        remotePeer,
        localStreamUrl,
        remoteStreamUrl,
        isMuted,
        isCameraOff,
        isSpeakerOn,
        elapsedSeconds,
        callError,
        endReason,
        groupCallState,
        activeGroupCall,
        incomingGroupCall,
        activeCallsByConversation,
        groupParticipants,
        startDirectCall,
        acceptIncomingCall,
        rejectIncomingCall,
        endActiveCall,
        toggleMute,
        toggleCamera,
        switchCamera,
        toggleSpeaker,
        startGroupCall,
        joinGroupCall,
        declineIncomingGroupCall,
        leaveGroupCall,
        endGroupCallForAll,
        clearCallError: () => setCallError(null),
      }}
    >
      {children}
    </CallContext.Provider>
  );
}

export function useCall(): CallContextValue {
  const ctx = useContext(CallContext);
  if (!ctx) {
    throw new Error("useCall must be used within a CallProvider");
  }
  return ctx;
}
