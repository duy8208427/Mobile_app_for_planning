import { useEffect, useState } from "react";
import { Tabs, usePathname } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../../src/api";
import { useAuth } from "../../src/auth";
import { isStaffRole } from "../../src/cases";
import { colors } from "../../src/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
const icon = (name: IconName) =>
  function TabIcon({ color }: { color: string }) {
    return <Ionicons name={name} size={23} color={color} />;
  };

export default function TabsLayout() {
  const { user } = useAuth();
  const { bottom } = useSafeAreaInsets();
  const path = usePathname();
  const [unread, setUnread] = useState(0);
  const staff = isStaffRole(user?.role);
  const admin = user?.role === "admin";

  useEffect(() => {
    if (!user) return;
    api("/notifications")
      .then((list: { read: boolean }[]) => setUnread(list.filter((n) => !n.read).length))
      .catch(() => {});
  }, [user, path]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelPosition: "below-icon",
        tabBarStyle: {
          backgroundColor: "#fff",
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 68 + bottom,
          paddingBottom: bottom,
        },
        tabBarItemStyle: { paddingTop: 7, paddingBottom: 5 },
        tabBarLabelStyle: { fontSize: 12, lineHeight: 18, fontFamily: "BeVietnamPro_500Medium" },
        tabBarBadgeStyle: { backgroundColor: colors.alert, color: "#fff", fontSize: 11 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: admin ? "Tổng quan" : staff ? "Việc" : "Trang chủ",
          tabBarIcon: icon(staff && !admin ? "clipboard-outline" : "home-outline"),
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: admin ? "Hồ sơ" : "Phản ánh",
          tabBarIcon: icon("document-text-outline"),
          href: staff && !admin ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="map"
        options={{ title: "Bản đồ", tabBarIcon: icon("map-outline"), href: staff ? undefined : null }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: "Thông báo",
          tabBarIcon: icon("notifications-outline"),
          tabBarBadge: unread ? (unread > 99 ? "99+" : unread) : undefined,
        }}
      />
      <Tabs.Screen name="admin" options={{ href: null }} />
      <Tabs.Screen name="profile" options={{ title: "Cá nhân", tabBarIcon: icon("person-outline") }} />
    </Tabs>
  );
}
