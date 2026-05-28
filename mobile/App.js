import React, { useEffect, useRef, useState, useCallback } from 'react';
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
    notificationListener.current = addNotificationListener((notification) => {
      console.log('[App] Notification received:', notification.request.content.title);
    });
    responseListener.current = addNotificationResponseListener((response) => {
      console.log('[App] Notification tapped:', response.notification.request.content.title);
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
  // langKey drives RTL. null = still loading from storage.
  // Changing it remounts <RootApp> so every view is created under the new direction.
  const [langKey, setLangKey] = useState(null);

  // Called once on startup and again whenever the user changes language.
  const applyLanguage = useCallback((lang) => {
    const isHebrew = lang === 'he';
    I18nManager.allowRTL(true);
    I18nManager.forceRTL(isHebrew);
    setLangKey(lang);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const lang = await AsyncStorage.getItem(APP_LANGUAGE_KEY);
        applyLanguage(lang === 'he' ? 'he' : 'en');
      } catch (e) {
        applyLanguage('en');
      }
    })();
  }, []);

  if (langKey === null) {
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
      {/* AppProvider stays mounted (auth state survives language change).
          RootApp gets a new key when language changes — React unmounts and
          remounts the entire nav tree so all views are created under the
          new I18nManager.isRTL value. */}
      <AppProvider onLanguageChange={applyLanguage}>
        <RootApp key={langKey} />
      </AppProvider>
    </SafeAreaProvider>
  );
}
