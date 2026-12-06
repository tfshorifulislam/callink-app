import React from "react";
import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { useTheme } from "../../providers/ThemeProvider";

type CallinkMarkProps = {
  size?: number;
  style?: ViewStyle;
};

export function CallinkMark({ size = 40, style }: CallinkMarkProps) {
  const { colors } = useTheme();
  const iconSize = Math.round(size * 0.62);

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel="Callink"
      style={[
        styles.markContainer,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.3),
          backgroundColor: colors.primary,
        },
        style,
      ]}
    >
      <Svg width={iconSize} height={iconSize} viewBox="0 0 32 32" fill="none">
        <Path
          d="M7 10.4A4.4 4.4 0 0 1 11.4 6h9.2A4.4 4.4 0 0 1 25 10.4v7.2a4.4 4.4 0 0 1-4.4 4.4h-4.9l-4.6 3.4a1 1 0 0 1-1.6-.8V22h-.1A4.4 4.4 0 0 1 7 17.6v-7.2Z"
          fill={colors.primaryForeground}
        />
        <Circle cx="12.2" cy="14" r="1.55" fill={colors.brand} />
        <Circle cx="16" cy="14" r="1.55" fill={colors.brand} />
        <Circle cx="19.8" cy="14" r="1.55" fill={colors.brand} />
      </Svg>
    </View>
  );
}

type CallinkWordmarkProps = {
  markSize?: number;
  subtitle?: string;
};

export function CallinkWordmark({
  markSize = 38,
  subtitle,
}: CallinkWordmarkProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.wordmarkRow}>
      <CallinkMark size={markSize} />
      <View style={styles.wordmarkText}>
        <Text
          numberOfLines={1}
          style={[styles.brandTitle, { color: colors.foreground }]}
        >
          Callink
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={[styles.brandSubtitle, { color: colors.mutedForeground }]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  markContainer: {
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#273a48",
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  wordmarkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  wordmarkText: {
    flexShrink: 1,
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  brandSubtitle: {
    fontSize: 12,
    fontWeight: "500",
  },
});
