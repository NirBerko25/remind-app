import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// SecureStore works on iOS/Android; on web it uses localStorage automatically.
// Keys must be alphanumeric + underscores only.

export async function saveSecure(key, value) {
  if (Platform.OS === 'web') {
    localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

export async function getSecure(key) {
  if (Platform.OS === 'web') {
    return localStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

export async function deleteSecure(key) {
  if (Platform.OS === 'web') {
    localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}
