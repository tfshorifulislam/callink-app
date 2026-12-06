import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Chat } from "../../types/chat";
import {
  countMessageChars,
  getCallDisabledReasonForChat,
  isIncomingMessageRequest,
  isOutgoingMessageRequest,
  isPrivateChatBlocked,
  isPrivateChatPendingRequest,
} from "./messageRequest";

const baseChat: Chat = {
  id: "conv-1",
  type: "private",
  name: "Alice",
  username: "alice",
  avatar: null,
  description: "",
  createdBy: null,
  memberCount: 2,
  currentUserRole: null,
  lastMessage: "",
  lastMessageAt: null,
  unreadCount: 0,
  online: false,
  pinned: false,
  participant: {
    id: "user-2",
    name: "Alice",
    username: "alice",
    avatarUrl: null,
    online: false,
    lastSeen: null,
  },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("messageRequest helpers", () => {
  it("counts Unicode codepoints accurately", () => {
    assert.equal(countMessageChars("hello"), 5);
    assert.equal(countMessageChars("😀👍"), 2);
  });

  it("identifies incoming and outgoing pending requests", () => {
    const incoming: Chat = {
      ...baseChat,
      relationshipStatus: "pending",
      requestInitiatorId: "user-2",
    };
    assert.equal(isIncomingMessageRequest(incoming, "user-1"), true);
    assert.equal(isOutgoingMessageRequest(incoming, "user-1"), false);
    assert.equal(isPrivateChatPendingRequest(incoming), true);

    const outgoing: Chat = {
      ...baseChat,
      relationshipStatus: "pending",
      requestInitiatorId: "user-1",
    };
    assert.equal(isIncomingMessageRequest(outgoing, "user-1"), false);
    assert.equal(isOutgoingMessageRequest(outgoing, "user-1"), true);
  });

  it("disables calls when pending or blocked and enables when accepted", () => {
    const pending: Chat = { ...baseChat, relationshipStatus: "pending" };
    assert.ok(getCallDisabledReasonForChat(pending));

    const blocked: Chat = { ...baseChat, relationshipStatus: "blocked" };
    assert.equal(isPrivateChatBlocked(blocked), true);
    assert.ok(getCallDisabledReasonForChat(blocked));

    const accepted: Chat = { ...baseChat, relationshipStatus: "accepted" };
    assert.equal(getCallDisabledReasonForChat(accepted), null);
  });
});
