import React, { useEffect, useRef } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useApp } from '../context/AppContext';
import { colors } from '../constants/colors';
import { setAuthHandlers } from '../services/api';

import PatientNavigator from './PatientNavigator';
import CaregiverNavigator from './CaregiverNavigator';
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';
import PairingScreen from '../screens/auth/PairingScreen';
import PatientListScreen from '../screens/caregiver/PatientListScreen';
import SettingsScreen from '../screens/caregiver/SettingsScreen';

const Stack = createNativeStackNavigator();

function LoadingScreen() {
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="Pairing" component={PairingScreen} />
    </Stack.Navigator>
  );
}

function CaregiverStack() {
  return (
    <Stack.Navigator id="CaregiverStack" screenOptions={{ headerShown: false }}>
      <Stack.Screen name="PatientList" component={PatientListScreen} />
      <Stack.Screen name="CaregiverDashboard" component={CaregiverNavigator} />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          presentation: 'formSheet',
          headerShown: true,
          headerTitle: 'Settings',
          headerStyle: { backgroundColor: colors.primaryDark },
          headerTintColor: colors.white,
          headerTitleStyle: { fontWeight: '700', fontSize: 18, color: colors.white },
        }}
      />
    </Stack.Navigator>
  );
}

export default function AppNavigator() {
  const {
    isLoading,
    accessToken,
    deviceToken,
    refreshToken,
    updateAccessToken,
    updateRefreshToken,
    logout,
  } = useApp();

  // Use refs so interceptor closures always read the latest values without
  // requiring setAuthHandlers to be re-called on every change.
  const accessTokenRef = useRef(accessToken);
  const deviceTokenRef = useRef(deviceToken);
  const refreshTokenRef = useRef(refreshToken);
  const logoutRef = useRef(logout);
  useEffect(() => { accessTokenRef.current = accessToken; }, [accessToken]);
  useEffect(() => { deviceTokenRef.current = deviceToken; }, [deviceToken]);
  useEffect(() => { refreshTokenRef.current = refreshToken; }, [refreshToken]);
  useEffect(() => { logoutRef.current = logout; }, [logout]);

  useEffect(() => {
    setAuthHandlers({
      // Send caregiver JWT first; fall back to device token for patient devices
      getAccessToken: () => accessTokenRef.current || deviceTokenRef.current,
      getRefreshToken: () => refreshTokenRef.current,
      onTokenRefreshed: async (at, rt) => {
        await updateAccessToken(at);
        await updateRefreshToken(rt);
      },
      onAuthFailure: () => logoutRef.current(),
    });
  }, []); // register once — refs always stay current

  if (isLoading) return <LoadingScreen />;

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {deviceToken ? (
          <Stack.Screen name="PatientApp" component={PatientNavigator} />
        ) : accessToken ? (
          <Stack.Screen name="CaregiverApp" component={CaregiverStack} />
        ) : (
          <Stack.Screen name="Auth" component={AuthStack} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
});
