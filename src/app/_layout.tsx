import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors, navTheme } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/context/auth';
import { registerDcimBackgroundTask } from '@/dcim/backgroundTask';

export default function RootLayout() {
  // Importing `backgroundTask` above registers the TaskManager task at module
  // scope; here we (idempotently) schedule it on launch and every time the app
  // returns to foreground (in case the OS dropped the job).
  useEffect(() => {
    void registerDcimBackgroundTask();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void registerDcimBackgroundTask();
    });
    return () => subscription.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider value={navTheme}>
        <AuthProvider>
          <RootNavigator />
          <StatusBar style="light" />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const { session, isLoading } = useAuth();

  if (isLoading) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(app)" />
        <Stack.Screen
          name="brands-config"
          options={{
            headerShown: true,
            title: 'Brands',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            contentStyle: { backgroundColor: colors.background },
          }}
        />
        <Stack.Screen
          name="brand/[id]"
          options={{
            headerShown: true,
            title: 'Editar brand',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            contentStyle: { backgroundColor: colors.background },
          }}
        />
        <Stack.Screen
          name="assets"
          options={{
            headerShown: true,
            title: 'Assets',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            contentStyle: { backgroundColor: colors.background },
          }}
        />
        <Stack.Screen
          name="channels"
          options={{
            headerShown: true,
            title: 'Canais',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            contentStyle: { backgroundColor: colors.background },
          }}
        />
        <Stack.Screen
          name="player"
          options={{
            presentation: 'modal',
            animation: 'fade',
            contentStyle: { backgroundColor: '#000000' },
          }}
        />
      </Stack.Protected>

      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
