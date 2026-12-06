import React from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { Circle, Defs, Path, Pattern, Rect } from "react-native-svg";
import { useTheme } from "../providers/ThemeProvider";

export function ChatWallpaper({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const { colors, resolvedTheme } = useTheme();
  const doodleColor =
    resolvedTheme === "dark"
      ? "rgba(226, 232, 240, 0.05)"
      : "rgba(84, 73, 60, 0.07)";

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.wallpaperBg },
        style,
      ]}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern
              id="callinkDoodle"
              width="72"
              height="72"
              patternUnits="userSpaceOnUse"
            >
              <Path
                d="M14 14h16a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H19l-5 4v-4a4 4 0 0 1-4-4v-8a4 4 0 0 1 4-4Z"
                stroke={doodleColor}
                strokeWidth="1.4"
                fill="none"
              />
              <Circle cx="54" cy="20" r="5" stroke={doodleColor} strokeWidth="1.4" fill="none" />
              <Path
                d="M44 48c3-4 9-4 12 0"
                stroke={doodleColor}
                strokeWidth="1.4"
                fill="none"
              />
              <Circle cx="20" cy="54" r="2.2" fill={doodleColor} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#callinkDoodle)" />
        </Svg>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
