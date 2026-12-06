export type PublicUser = {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  bio: string;
  online: boolean;
  lastSeen: string | null;
};

export type AuthUser = PublicUser & {
  email: string;
  createdAt: string;
};

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";
