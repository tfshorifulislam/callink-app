import { Stack } from "expo-router";
import React from "react";
import { useTheme } from "../../src/providers/ThemeProvider";

export default function AppStackLayout() {
  const { colors } = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="chat/[id]" />
      <Stack.Screen name="chat/details/[id]" />
      <Stack.Screen
        name="new-chat"
        options={{ presentation: "modal" }}
      />
      <Stack.Screen
        name="create-group"
        options={{ presentation: "modal" }}
      />
      <Stack.Screen name="blocked-users" />
    </Stack>
  );
}
