import {
  MessageCircle,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  Users,
  Video,
} from "lucide-react-native";
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CallinkWordmark } from "../../src/components/brand/CallinkLogo";
import { GoogleIcon } from "../../src/components/brand/GoogleIcon";
import { useAuth } from "../../src/providers/AuthProvider";
import { useTheme } from "../../src/providers/ThemeProvider";

const FEATURES = [
  { icon: MessageCircle, label: "Direct and group messaging" },
  { icon: Users, label: "Organized group conversations" },
  { icon: Phone, label: "Crisp audio calls" },
  { icon: Video, label: "Video calls that just work" },
] as const;

export default function LoginScreen() {
  const { colors, resolvedTheme, toggleTheme } = useTheme();
  const { status, error, isSigningIn, signInWithGoogle } = useAuth();

  const isBusy = status === "loading" || isSigningIn;

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Top bar */}
        <View style={styles.topBar}>
          <CallinkWordmark markSize={38} />
          <Pressable
            onPress={toggleTheme}
            accessibilityRole="button"
            accessibilityLabel="Toggle color theme"
            style={({ pressed }) => [
              styles.themeBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            {resolvedTheme === "dark" ? (
              <Sun size={18} color={colors.foreground} />
            ) : (
              <Moon size={18} color={colors.foreground} />
            )}
          </Pressable>
        </View>

        {/* Brand hero */}
        <View style={styles.heroSection}>
          <View
            style={[
              styles.badge,
              {
                backgroundColor: colors.brandSoft,
                borderColor: colors.border,
              },
            ]}
          >
            <ShieldCheck size={14} color={colors.foreground} />
            <Text style={[styles.badgeText, { color: colors.foreground }]}>
              SIMPLE. PRIVATE. CONNECTED.
            </Text>
          </View>

          <Text style={[styles.heroTitle, { color: colors.foreground }]}>
            Conversations that feel close.
          </Text>
          <Text
            style={[styles.heroSubtitle, { color: colors.mutedForeground }]}
          >
            A calm, fast home for your chats, groups, and calls — without the
            noise.
          </Text>
        </View>

        {/* Sign-in card */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.foreground }]}>
            Welcome to Callink
          </Text>
          <Text
            style={[styles.cardSubtitle, { color: colors.mutedForeground }]}
          >
            Your conversations, all in one place.{"\n"}Sign in to continue.
          </Text>

          {error ? (
            <View
              style={[
                styles.errorBox,
                {
                  backgroundColor:
                    resolvedTheme === "dark"
                      ? "rgba(248, 113, 113, 0.14)"
                      : "rgba(220, 38, 38, 0.08)",
                  borderColor:
                    resolvedTheme === "dark"
                      ? "rgba(248, 113, 113, 0.3)"
                      : "rgba(220, 38, 38, 0.22)",
                },
              ]}
            >
              <Text style={[styles.errorText, { color: colors.destructive }]}>
                {error}
              </Text>
            </View>
          ) : null}

          <Pressable
            onPress={() => void signInWithGoogle()}
            disabled={isBusy}
            accessibilityRole="button"
            accessibilityLabel="Continue with Google"
            style={({ pressed }) => [
              styles.googleButton,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
                opacity: isBusy ? 0.65 : pressed ? 0.82 : 1,
              },
            ]}
          >
            {isBusy ? (
              <ActivityIndicator size="small" color={colors.foreground} />
            ) : (
              <GoogleIcon size={20} />
            )}
            <Text
              style={[styles.googleButtonText, { color: colors.foreground }]}
            >
              {status === "loading"
                ? "Checking session..."
                : isSigningIn
                  ? "Signing in..."
                  : "Continue with Google"}
            </Text>
          </Pressable>

          <View style={styles.dividerRow}>
            <View
              style={[styles.dividerLine, { backgroundColor: colors.border }]}
            />
            <Text
              style={[styles.dividerLabel, { color: colors.mutedForeground }]}
            >
              SECURE SIGN-IN
            </Text>
            <View
              style={[styles.dividerLine, { backgroundColor: colors.border }]}
            />
          </View>

          {/* Feature highlights */}
          <View style={styles.featuresList}>
            {FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <View key={item.label} style={styles.featureRow}>
                  <View
                    style={[
                      styles.featureIconWrap,
                      { backgroundColor: colors.brandSoft },
                    ]}
                  >
                    <Icon size={16} color={colors.foreground} />
                  </View>
                  <Text
                    style={[
                      styles.featureLabel,
                      { color: colors.mutedForeground },
                    ]}
                  >
                    {item.label}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        <Text style={[styles.footerText, { color: colors.mutedForeground }]}>
          © {new Date().getFullYear()} Callink. Built for real conversations.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    justifyContent: "space-between",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  themeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  heroSection: {
    marginTop: 28,
    marginBottom: 22,
  },
  badge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  heroTitle: {
    marginTop: 14,
    fontSize: 30,
    fontWeight: "800",
    lineHeight: 35,
    letterSpacing: -0.6,
  },
  heroSubtitle: {
    marginTop: 10,
    fontSize: 14,
    lineHeight: 21,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingVertical: 24,
    shadowColor: "#000000",
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  cardTitle: {
    textAlign: "center",
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  cardSubtitle: {
    marginTop: 8,
    textAlign: "center",
    fontSize: 14,
    lineHeight: 20,
  },
  errorBox: {
    marginTop: 16,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    textAlign: "center",
    fontSize: 12,
    fontWeight: "500",
  },
  googleButton: {
    marginTop: 20,
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  googleButtonText: {
    fontSize: 15,
    fontWeight: "600",
  },
  dividerRow: {
    marginTop: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  featuresList: {
    marginTop: 18,
    gap: 10,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  featureIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  featureLabel: {
    fontSize: 13,
    fontWeight: "500",
  },
  footerText: {
    marginTop: 24,
    textAlign: "center",
    fontSize: 11,
  },
});
