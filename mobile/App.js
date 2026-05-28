import React, { useEffect, useRef, useState } from 'react';
import { I18nManager, View, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { AppProvider } from './src/context/AppContext';
import AppNavigator from './src/navigation/AppNavigator';
import { colors } from './src/constants/colors';
import {
  addNotificationListener,
  addNotificationResponseListener,
} from './src/services/notifications';

const APP_LANGUAGE_KEY = 'remind_app_language';

function RootApp() {
  const notificationListener = useRef(null);
  const responseListener = useRef(null);

  useEffect(() => {
    // Listen for notifications while app is in foreground
    notificationListener.current = addNotificationListener((notification) => {
      console.log('[App] Notification received:', notification.request.content.title);
    });

    // Listen for user tapping a notification
    responseListener.current = addNotificationResponseListener((response) => {
      console.log('[App] Notification tapped:', response.notification.request.content.title);
      // Future: navigate to relevant screen based on notification type
    });

    return () => {
      notificationListener.current?.remove();
      responseListener.current?.remove();
    };
  }, []);

  return (
    <>
      <StatusBar style="dark" />
      <AppNavigator />
    </>
  );
}

export default function App() {
  // Apply RTL direction BEFORE NavigationContainer mounts. We block initial
  // render until we've read the persisted appLanguage and called
  // I18nManager.forceRTL — otherwise RN won't lay out the tree in RTL.
  const [langReady, setLangReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const lang = await AsyncStorage.getItem(APP_LANGUAGE_KEY);
        const isHebrew = lang === 'he';
        I18nManager.allowRTL(true);
        if (I18nManager.isRTL !== isHebrew) {
          I18nManager.forceRTL(isHebrew);
        }
      } catch (e) {
        console.warn('[App] Could not read app language:', e);
      } finally {
        setLangReady(true);
      }
    })();
  }, []);

  if (!langReady) {
    return (
      <SafeAreaProvider>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <AppProvider>
        <RootApp />
      </AppProvider>
    </SafeAreaProvider>
  );
}
