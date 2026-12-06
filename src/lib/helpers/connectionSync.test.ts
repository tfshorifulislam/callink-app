import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Message } from "../../types/chat";
import {
  getConnectionBannerInfo,
  mergeMessagesWithServerPage,
  shouldResyncOnResume,
} from "./connectionSync";

function makeMsg(id: string, createdAt: string, status: Message["status"] = "sent"): Message {
  return {
    id,
    conversationId: "conv-1",
    senderId: "user-1",
    replyToId: null,
    content: id,
    messageType: "text",
    status,
    createdAt,
    updatedAt: createdAt,
    deletedAt: null,
  };
}

describe("connectionSync helpers", () => {
  it("returns null banner when connected and warning banners otherwise", () => {
    assert.equal(getConnectionBannerInfo("connected"), null);
    assert.equal(getConnectionBannerInfo("reconnecting")?.tone, "amber");
    assert.equal(getConnectionBannerInfo("offline")?.tone, "red");
  });

  it("throttles resync on resume", () => {
    assert.equal(shouldResyncOnResume(0, 1000), true);
    assert.equal(shouldResyncOnResume(5000, 6000, 3000), false);
    assert.equal(shouldResyncOnResume(5000, 8500, 3000), true);
  });

  it("merges older cached messages with latest server page and keeps sending temps", () => {
    const existing = [
      makeMsg("m1", "2026-01-01T10:00:00.000Z"),
      makeMsg("m2", "2026-01-01T10:01:00.000Z"),
      makeMsg("temp-1", "2026-01-01T10:03:00.000Z", "sending"),
    ];
    const latest = [
      makeMsg("m2", "2026-01-01T10:01:00.000Z", "read"),
      makeMsg("m3", "2026-01-01T10:02:00.000Z"),
    ];
    const merged = mergeMessagesWithServerPage(existing, latest);
    assert.deepEqual(
      merged.map((m) => m.id),
      ["m1", "m2", "m3", "temp-1"]
    );
    assert.equal(merged[1]?.status, "read");
  });
});
