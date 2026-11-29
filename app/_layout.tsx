import { Stack } from 'expo-router';
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { theme } from '../src/theme';
import { LockProvider } from '../src/hooks/LockContext';
import { useNotificationObserver } from '../src/hooks/useNotificationObserver';

function NotificationWatcher() {
  useNotificationObserver();
  return null;
}

export default function RootLayout() {
  return (
    <LockProvider>
      <NotificationWatcher />
      <View style={styles.container}>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.colors.background },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen
            name="compose"
            options={{
              presentation: 'modal',
              animation: 'slide_from_bottom',
            }}
          />
          <Stack.Screen
            name="unlock"
            options={{
              presentation: 'modal',
              animation: 'slide_from_bottom',
            }}
          />
          <Stack.Screen name="security" />
        </Stack>
      </View>
    </LockProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
});
