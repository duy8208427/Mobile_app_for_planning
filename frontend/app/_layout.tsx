import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { BeVietnamPro_400Regular } from "@expo-google-fonts/be-vietnam-pro/400Regular";
import { BeVietnamPro_500Medium } from "@expo-google-fonts/be-vietnam-pro/500Medium";
import { BeVietnamPro_600SemiBold } from "@expo-google-fonts/be-vietnam-pro/600SemiBold";
import { BeVietnamPro_700Bold } from "@expo-google-fonts/be-vietnam-pro/700Bold";
import { AuthProvider } from "../src/auth";

export default function RootLayout() {
  const [ready, failed] = useFonts({
    BeVietnamPro_400Regular,
    BeVietnamPro_500Medium,
    BeVietnamPro_600SemiBold,
    BeVietnamPro_700Bold,
  });
  // A missing font must not keep people out of the app.
  if (!ready && !failed) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="login" />
            <Stack.Screen name="register" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="compare" options={{ presentation: "card" }} />
            <Stack.Screen name="report" options={{ presentation: "card" }} />
            <Stack.Screen name="legal" options={{ presentation: "card" }} />
            <Stack.Screen name="legal-detail" options={{ presentation: "card" }} />
            <Stack.Screen name="administrative-procedures" options={{ presentation: "card" }} />
            <Stack.Screen name="administrative-procedure-detail" options={{ presentation: "card" }} />
            <Stack.Screen name="building-permits" options={{ presentation: "card" }} />
            <Stack.Screen name="building-permit-detail" options={{ presentation: "card" }} />
            <Stack.Screen name="social-housing" options={{ presentation: "card" }} />
            <Stack.Screen name="admin" options={{ presentation: "card" }} />
            <Stack.Screen name="admin-report" options={{ presentation: "card" }} />
            <Stack.Screen name="report-detail" options={{ presentation: "card" }} />
            <Stack.Screen name="cases" options={{ presentation: "card" }} />
            <Stack.Screen name="case-detail" options={{ presentation: "card" }} />
            <Stack.Screen name="violations-map" options={{ presentation: "card" }} />
            <Stack.Screen name="violation-detail" options={{ presentation: "card" }} />
            <Stack.Screen name="change-password" options={{ presentation: "card" }} />
          </Stack>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
