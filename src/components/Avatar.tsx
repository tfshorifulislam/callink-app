import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../providers/ThemeProvider";

type AvatarProps = {
  uri?: string | null;
  name: string;
  size?: number;
  online?: boolean;
  isGroup?: boolean;
};

export function Avatar({
  uri,
  name,
  size = 44,
  online = false,
  isGroup = false,
}: AvatarProps) {
  const { colors } = useTheme();
  const initials = (name || "U").slice(0, 2).toUpperCase();

  return (
    <View style={{ width: size, height: size }}>
      {uri ? (
        <Image
          source={{ uri }}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
          }}
        />
      ) : (
        <View
          style={[
            styles.fallback,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: isGroup ? colors.muted : colors.brandSoft,
            },
          ]}
        >
          <Text
            style={[
              styles.initials,
              {
                color: colors.foreground,
                fontSize: Math.max(12, Math.round(size * 0.34)),
              },
            ]}
          >
            {initials}
          </Text>
        </View>
      )}

      {online ? (
        <View
          style={[
            styles.onlineDot,
            {
              borderColor: colors.surface,
              width: Math.max(10, Math.round(size * 0.26)),
              height: Math.max(10, Math.round(size * 0.26)),
              borderRadius: Math.max(5, Math.round(size * 0.13)),
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    fontWeight: "700",
  },
  onlineDot: {
    position: "absolute",
    bottom: 0,
    right: 0,
    backgroundColor: "#10b981",
    borderWidth: 2,
  },
});
