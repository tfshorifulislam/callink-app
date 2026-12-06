import { Tabs } from "expo-router";
import { Inbox, MessageCircle, Settings } from "lucide-react-native";
import React, { useMemo } from "react";
import { isIncomingMessageRequest } from "../../../src/lib/helpers/messageRequest";
import { useAuth } from "../../../src/providers/AuthProvider";
import { useChat } from "../../../src/providers/ChatProvider";
import { useTheme } from "../../../src/providers/ThemeProvider";

export default function TabsLayout() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { chats } = useChat();

  const requestCount = useMemo(() => {
    if (!user) return 0;
    return chats.filter((c) => isIncomingMessageRequest(c, user.id)).length;
  }, [chats, user]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.foreground,
        tabBarInactiveTintColor: colors.mutedForeground,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Chats",
          tabBarIcon: ({ color, size }) => (
            <MessageCircle size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="requests"
        options={{
          title: "Requests",
          tabBarBadge: requestCount > 0 ? requestCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.primary,
            color: colors.primaryForeground,
            fontSize: 10,
            fontWeight: "700",
          },
          tabBarIcon: ({ color, size }) => <Inbox size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ color, size }) => (
            <Settings size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
