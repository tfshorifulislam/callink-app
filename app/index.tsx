import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { CallinkMark } from "../src/components/brand/CallinkLogo";
import { useTheme } from "../src/providers/ThemeProvider";

export default function IndexSplashScreen() {
  const { colors } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <CallinkMark size={64} />
      <Text style={[styles.title, { color: colors.foreground }]}>Callink</Text>
      <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
        Preparing your conversations...
      </Text>
      <ActivityIndicator
        size="small"
        color={colors.primary}
        style={styles.spinner}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  title: {
    marginTop: 16,
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  subtitle: {
    marginTop: 6,
    fontSize: 13,
  },
  spinner: {
    marginTop: 20,
  },
});
