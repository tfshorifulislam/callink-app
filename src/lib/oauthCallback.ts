export type OAuthCallbackParseResult = {
  token?: string;
  errorMessage?: string;
};

export function mapOAuthErrorCode(code: string): string {
  switch (code) {
    case "oauth_denied":
      return "Google sign-in was cancelled. Please try again.";
    case "email_not_verified":
      return "Your Google account email is not verified.";
    case "account_inactive":
      return "Your account is inactive. Please contact support.";
    default:
      return "Google sign-in failed. Please try again.";
  }
}

export function parseOAuthCallbackUrl(url: string): OAuthCallbackParseResult {
  try {
    const parsed = new URL(url);
    const errorCode = parsed.searchParams.get("error");
    if (errorCode) {
      return { errorMessage: mapOAuthErrorCode(errorCode) };
    }

    const token = parsed.searchParams.get("token")?.trim();
    if (token) {
      return { token };
    }

    return { errorMessage: "Authentication token was not returned." };
  } catch {
    return { errorMessage: "Invalid authentication callback URL." };
  }
}
