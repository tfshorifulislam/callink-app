import type { ConnectionStatus, Message } from "../../types/chat";

export type ConnectionBannerInfo = {
  label: string;
  tone: "amber" | "red";
};

export function getConnectionBannerInfo(
  status: ConnectionStatus
): ConnectionBannerInfo | null {
  switch (status) {
    case "connected":
      return null;
    case "connecting":
      return { label: "Connecting...", tone: "amber" };
    case "reconnecting":
      return { label: "Reconnecting...", tone: "amber" };
    case "offline":
      return { label: "Waiting for network...", tone: "red" };
  }
}

export function shouldResyncOnResume(
  lastSyncedAtMs: number,
  nowMs: number,
  minIntervalMs = 3000
): boolean {
  if (lastSyncedAtMs <= 0) return true;
  return nowMs - lastSyncedAtMs >= minIntervalMs;
}

export function mergeMessagesWithServerPage(
  existing: Message[],
  latestPage: Message[]
): Message[] {
  if (latestPage.length === 0) {
    return existing.filter((m) => m.id.startsWith("temp-"));
  }

  const oldestServerTime = new Date(latestPage[0].createdAt).getTime();
  const serverById = new Map(latestPage.map((m) => [m.id, m]));
  const merged = new Map<string, Message>();

  for (const msg of existing) {
    if (msg.id.startsWith("temp-") && msg.status === "sending") {
      merged.set(msg.id, msg);
      continue;
    }

    const msgTime = new Date(msg.createdAt).getTime();
    if (!Number.isNaN(oldestServerTime) && msgTime < oldestServerTime) {
      merged.set(msg.id, serverById.get(msg.id) ?? msg);
    }
  }

  for (const msg of latestPage) {
    merged.set(msg.id, msg);
  }

  return Array.from(merged.values()).sort(
    (a, b) =>
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}
