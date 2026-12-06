import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mapOAuthErrorCode, parseOAuthCallbackUrl } from "./oauthCallback";

describe("oauthCallback helpers", () => {
  it("extracts JWT token from mobile deep-link callback URLs", () => {
    const res = parseOAuthCallbackUrl("callink://auth/callback?token=jwt.abc.123");
    assert.deepEqual(res, { token: "jwt.abc.123" });

    const expoRes = parseOAuthCallbackUrl(
      "exp://192.168.1.20:8081/--/auth/callback?token=jwt.xyz.789"
    );
    assert.deepEqual(expoRes, { token: "jwt.xyz.789" });
  });

  it("maps OAuth error codes to user-friendly messages", () => {
    assert.equal(
      parseOAuthCallbackUrl("callink://auth/callback?error=oauth_denied").errorMessage,
      "Google sign-in was cancelled. Please try again."
    );
    assert.equal(
      mapOAuthErrorCode("email_not_verified"),
      "Your Google account email is not verified."
    );
    assert.equal(
      mapOAuthErrorCode("account_inactive"),
      "Your account is inactive. Please contact support."
    );
  });

  it("handles missing tokens or malformed callback URLs safely", () => {
    assert.equal(
      parseOAuthCallbackUrl("callink://auth/callback").errorMessage,
      "Authentication token was not returned."
    );
    assert.equal(
      parseOAuthCallbackUrl("not-a-valid-url").errorMessage,
      "Invalid authentication callback URL."
    );
  });
});
