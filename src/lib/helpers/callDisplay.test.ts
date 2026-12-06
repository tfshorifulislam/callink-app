import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CallRecord } from "../../types/chat";
import {
  formatCallDuration,
  getCallTimelineTimestamp,
  getTimelineCallPresentation,
  isFinalizedCall,
} from "./callDisplay";

const baseCall: CallRecord = {
  id: "call-1",
  conversationId: "conv-1",
  callerId: "user-1",
  receiverId: "user-2",
  callType: "audio",
  status: "completed",
  isGroup: false,
  startedAt: "2026-01-01T10:00:00.000Z",
  endedAt: "2026-01-01T10:02:05.000Z",
  durationSeconds: 125,
  createdAt: "2026-01-01T10:00:00.000Z",
};

describe("callDisplay helpers", () => {
  it("formats call duration for minutes and hours", () => {
    assert.equal(formatCallDuration(0), "0:00");
    assert.equal(formatCallDuration(65), "1:05");
    assert.equal(formatCallDuration(3661), "1:01:01");
  });

  it("identifies finalized vs active calls", () => {
    assert.equal(isFinalizedCall({ ...baseCall, status: "ringing" }), false);
    assert.equal(isFinalizedCall({ ...baseCall, status: "accepted" }), false);
    assert.equal(isFinalizedCall(baseCall), true);
  });

  it("presents answered and missed calls accurately", () => {
    const outgoing = getTimelineCallPresentation(baseCall, "user-1");
    assert.equal(outgoing.direction, "outgoing");
    assert.equal(outgoing.subtitle, "2:05");
    assert.equal(outgoing.isMissed, false);

    const missed = getTimelineCallPresentation(
      { ...baseCall, status: "missed", durationSeconds: 0, callType: "video" },
      "user-2"
    );
    assert.equal(missed.direction, "missed");
    assert.equal(missed.isMissed, true);
    assert.equal(missed.isVideo, true);
    assert.equal(getCallTimelineTimestamp(baseCall), "2026-01-01T10:02:05.000Z");
  });
});
