import type { CallRecord } from "../../types/chat";

export function formatCallDuration(durationSeconds: number): string {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return "0:00";
  }

  const total = Math.floor(durationSeconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function isFinalizedCall(call: CallRecord): boolean {
  return call.status !== "ringing" && call.status !== "accepted";
}

export function getCallTimelineTimestamp(call: CallRecord): string {
  return call.endedAt ?? call.startedAt ?? call.createdAt;
}

export type TimelineCallPresentation = {
  title: string;
  subtitle: string;
  direction: "incoming" | "outgoing" | "missed";
  isVideo: boolean;
  isMissed: boolean;
};

export function getTimelineCallPresentation(
  call: CallRecord,
  currentUserId: string
): TimelineCallPresentation {
  const isOutgoing = call.callerId === currentUserId;
  const isVideo = call.callType === "video";
  const baseTitle = isVideo ? "Video Call" : "Audio Call";
  const answered = call.status === "completed" && call.durationSeconds > 0;

  if (answered) {
    return {
      title: baseTitle,
      subtitle: formatCallDuration(call.durationSeconds),
      direction: isOutgoing ? "outgoing" : "incoming",
      isVideo,
      isMissed: false,
    };
  }

  if (!isOutgoing) {
    return {
      title: "Missed Call",
      subtitle: isVideo ? "Missed video call" : "Missed audio call",
      direction: "missed",
      isVideo,
      isMissed: true,
    };
  }

  const subtitle =
    call.status === "rejected"
      ? "Declined"
      : call.status === "busy"
        ? "Busy"
        : call.status === "cancelled"
          ? "Cancelled"
          : "No answer";

  return {
    title: baseTitle,
    subtitle,
    direction: "outgoing",
    isVideo,
    isMissed: false,
  };
}
