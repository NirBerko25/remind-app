import React, { createContext, useContext, useState, useEffect } from 'react';
import { I18nManager, NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveSecure, getSecure, deleteSecure } from '../services/storage';
import { authLogout } from '../services/api';

const AppContext = createContext(null);

const KEYS = {
  ACCESS_TOKEN:   'remind_access_token',
  REFRESH_TOKEN:  'remind_refresh_token',
  CAREGIVER_ID:   'remind_caregiver_id',
  CAREGIVER_NAME: 'remind_caregiver_name',
  DEVICE_TOKEN:   'remind_device_token',
  PATIENT_ID:     'remind_patient_id',
  PATIENT_NAME:   'remind_patient_name',
  APP_LANGUAGE:   'remind_app_language',
};

// Reload the JS bundle so that I18nManager.forceRTL takes effect. We try
// expo-updates first (production), then fall back to DevSettings.reload (Expo
// Go / dev). On web we just reload the window.
async function reloadApp() {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location) {
      window.location.reload();
    }
    return;
  }
  try {
    // expo-updates is optional — only present in some Expo configs.
    const Updates = require('expo-updates');
    if (Updates && typeof Updates.reloadAsync === 'function') {
      await Updates.reloadAsync();
      return;
    }
  } catch (e) {
    // expo-updates not installed — fall through
  }
  try {
    NativeModules.DevSettings?.reload?.();
  } catch (e) {
    console.warn('[AppContext] Could not reload app:', e);
  }
}

export function AppProvider({ children }) {
  const [isLoading, setIsLoading]             = useState(true);
  // Caregiver auth
  const [accessToken, setAccessTokenState]    = useState(null);
  const [refreshToken, setRefreshTokenState]  = useState(null);
  const [caregiverId, setCaregiverIdState]    = useState(null);
  const [caregiverName, setCaregiverNameState] = useState(null);
  // Patient device auth
  const [deviceToken, setDeviceTokenState]    = useState(null);
  // Shared — which patient is active
  const [patientId, setPatientIdState]        = useState(null);
  const [patientName, setPatientNameState]    = useState(null);
  // App-wide language ('he' | 'en'). Separate from patient.language (AI speaking voice).
  const [appLanguage, setAppLanguageState]    = useState('en');

  useEffect(() => {
    (async () => {
      try {
        const [at, rt, cid, cname, dt, pid, pname, lang] = await Promise.all([
          getSecure(KEYS.ACCESS_TOKEN),
          getSecure(KEYS.REFRESH_TOKEN),
          getSecure(KEYS.CAREGIVER_ID),
          getSecure(KEYS.CAREGIVER_NAME),
          getSecure(KEYS.DEVICE_TOKEN),
          getSecure(KEYS.PATIENT_ID),
          getSecure(KEYS.PATIENT_NAME),
          AsyncStorage.getItem(KEYS.APP_LANGUAGE),
        ]);
        if (at)    setAccessTokenState(at);
        if (rt)    setRefreshTokenState(rt);
        if (cid)   setCaregiverIdState(cid);
        if (cname) setCaregiverNameState(cname);
        if (dt)    setDeviceTokenState(dt);
        if (pid)   setPatientIdState(pid);
        if (pname) setPatientNameState(pname);
        if (lang === 'he' || lang === 'en') setAppLanguageState(lang);
      } catch (e) {
        console.error('[AppContext] load error', e);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  // Change app UI language. Persists to AsyncStorage, flips I18nManager.forceRTL
  // to match, then reloads the app so the new layout direction takes effect.
  const setAppLanguage = async (lang) => {
    if (lang !== 'he' && lang !== 'en') return;
    const isHebrew = lang === 'he';
    setAppLanguageState(lang);
    try {
      await AsyncStorage.setItem(KEYS.APP_LANGUAGE, lang);
    } catch (e) {
      console.warn('[AppContext] Could not persist app language:', e);
    }
    try {
      I18nManager.allowRTL(true);
      if (I18nManager.isRTL !== isHebrew) {
        I18nManager.forceRTL(isHebrew);
      }
    } catch (e) {
      console.warn('[AppContext] forceRTL failed:', e);
    }
    // Give React a moment to render any success state before reloading.
    setTimeout(() => { reloadApp(); }, 300);
  };

  // Caregiver login — called with data from /auth/login or /auth/register
  const loginAsCaregiver = async ({ accessToken: at, refreshToken: rt, userId, name }) => {
    // Clear any lingering patient device pairing so role resolves to 'caregiver'
    setDeviceTokenState(null);
    setAccessTokenState(at);
    setRefreshTokenState(rt);
    setCaregiverIdState(userId);
    setCaregiverNameState(name);
    await Promise.all([
      deleteSecure(KEYS.DEVICE_TOKEN),
      saveSecure(KEYS.ACCESS_TOKEN, at),
      saveSecure(KEYS.REFRESH_TOKEN, rt),
      saveSecure(KEYS.CAREGIVER_ID, userId),
      saveSecure(KEYS.CAREGIVER_NAME, name),
      // Clear stale geofence patient reference left by a previous patient pairing
      AsyncStorage.removeItem('@remind_patient_id').catch(() => {}),
    ]);
  };

  // Update access token after refresh
  const updateAccessToken = async (at) => {
    setAccessTokenState(at);
    await saveSecure(KEYS.ACCESS_TOKEN, at);
  };

  const updateRefreshToken = async (rt) => {
    setRefreshTokenState(rt);
    await saveSecure(KEYS.REFRESH_TOKEN, rt);
  };

  // Patient device pairing — called with data from /auth/pair/redeem
  const pairAsPatient = async ({ deviceToken: dt, patientId: pid, patientName: pname }) => {
    setDeviceTokenState(dt);
    setPatientIdState(pid);
    setPatientNameState(pname);
    await Promise.all([
      saveSecure(KEYS.DEVICE_TOKEN, dt),
      saveSecure(KEYS.PATIENT_ID, pid),
      saveSecure(KEYS.PATIENT_NAME, pname),
      // Also write to AsyncStorage so the background geofence task can read it
      AsyncStorage.setItem('@remind_patient_id', pid),
    ]);
  };

  // Caregiver selects a patient from the list
  const selectPatient = async (pid, pname) => {
    const safeName = pname || null; // normalize empty/null/undefined → null
    setPatientIdState(pid);
    setPatientNameState(safeName);
    await Promise.all([
      saveSecure(KEYS.PATIENT_ID, pid),
      saveSecure(KEYS.PATIENT_NAME, safeName ?? ''),
    ]);
  };

  // Caregiver deselects patient (back to patient list)
  const clearPatient = async () => {
    setPatientIdState(null);
    setPatientNameState(null);
    await Promise.all([
      deleteSecure(KEYS.PATIENT_ID),
      deleteSecure(KEYS.PATIENT_NAME),
    ]);
  };

  // Full logout (caregiver) — invalidates server-side refresh token then clears local state
  const logout = async () => {
    const rt = refreshToken;
    setAccessTokenState(null);
    setRefreshTokenState(null);
    setCaregiverIdState(null);
    setCaregiverNameState(null);
    setPatientIdState(null);
    setPatientNameState(null);
    await Promise.all([
      deleteSecure(KEYS.ACCESS_TOKEN),
      deleteSecure(KEYS.REFRESH_TOKEN),
      deleteSecure(KEYS.CAREGIVER_ID),
      deleteSecure(KEYS.CAREGIVER_NAME),
      deleteSecure(KEYS.DEVICE_TOKEN),
      deleteSecure(KEYS.PATIENT_ID),
      deleteSecure(KEYS.PATIENT_NAME),
    ].map(p => p.catch(() => {})));
    if (rt) authLogout(rt).catch(() => {});
  };

  // Patient device unpair
  const unpair = async () => {
    setDeviceTokenState(null);
    setPatientIdState(null);
    setPatientNameState(null);
    await Promise.all([
      deleteSecure(KEYS.DEVICE_TOKEN),
      deleteSecure(KEYS.PATIENT_ID),
      deleteSecure(KEYS.PATIENT_NAME),
    ]);
  };

  // Legacy helpers kept for backward compat with existing screens
  const clearRole = logout;
  const role = deviceToken ? 'patient' : accessToken ? 'caregiver' : null;

  return (
    <AppContext.Provider value={{
      isLoading,
      // Caregiver
      accessToken, refreshToken, caregiverId, caregiverName,
      loginAsCaregiver, updateAccessToken, updateRefreshToken, logout,
      // Patient device
      deviceToken, pairAsPatient, unpair,
      // Shared
      patientId, patientName, selectPatient, clearPatient,
      // App language / direction
      appLanguage, setAppLanguage, isRTL: appLanguage === 'he',
      // Legacy
      role, clearRole,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
