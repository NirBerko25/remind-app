import axios from 'axios';
import { API_BASE_URL } from '../constants/config';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let _getAccessToken = () => null;
let _getRefreshToken = () => null;
let _onTokenRefreshed = null;
let _onAuthFailure = null;

export function setAuthHandlers({ getAccessToken, getRefreshToken, onTokenRefreshed, onAuthFailure }) {
  _getAccessToken = getAccessToken;
  _getRefreshToken = getRefreshToken;
  _onTokenRefreshed = onTokenRefreshed;
  _onAuthFailure = onAuthFailure;
}

// Request interceptor — attach Bearer token + log
apiClient.interceptors.request.use(
  (config) => {
    const token = _getAccessToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    console.log(`[API] ${config.method?.toUpperCase()} ${config.url}`);
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — handle 401 with token refresh
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    // Never retry auth endpoints — prevents infinite loops and spurious logouts
    // on expected failures like wrong credentials or expired refresh tokens.
    const isAuthPath = /^\/auth\/(login|register|refresh|logout|pair)(\/|$)/.test(originalRequest.url || '');
    if (error.response?.status === 401 && !originalRequest._retry && !isAuthPath) {
      originalRequest._retry = true;
      const currentRefreshToken = _getRefreshToken();
      if (currentRefreshToken) {
        try {
          const res = await apiClient.post('/auth/refresh', { refreshToken: currentRefreshToken });
          const { accessToken, refreshToken: newRt } = res.data;
          if (_onTokenRefreshed) await _onTokenRefreshed(accessToken, newRt);
          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          return apiClient(originalRequest);
        } catch {
          if (_onAuthFailure) _onAuthFailure();
        }
      } else {
        if (_onAuthFailure) _onAuthFailure();
      }
    }
    const message = error.response?.data?.error || error.message || 'Network error';
    console.error(`[API Error] ${message}`, error.response?.status);
    return Promise.reject(new Error(message));
  }
);

// ── Auth ──────────────────────────────────────────────────────────────────────

export async function authRegister(email, password, name, phone) {
  const response = await apiClient.post('/auth/register', { email, password, name, phone: phone || undefined });
  return response.data;
}

export async function getCaregiverContact(patientId) {
  const response = await apiClient.get(`/patients/${patientId}/caregiver-contact`);
  return response.data;
}

export async function authLogin(email, password) {
  const response = await apiClient.post('/auth/login', { email, password });
  return response.data;
}

export async function authLogout(refreshToken) {
  await apiClient.post('/auth/logout', { refreshToken });
}

export async function redeemPairingCode(code) {
  const response = await apiClient.post('/auth/pair/redeem', { code });
  return response.data;
}

export async function generatePairingCode(patientId) {
  const response = await apiClient.post('/auth/pair/generate', { patientId });
  return response.data;
}

export async function getMe() {
  const response = await apiClient.get('/auth/me');
  return response.data;
}

export async function updateMe(name, phone) {
  const response = await apiClient.put('/auth/me', { name, phone });
  return response.data;
}

export async function createPatient(name, age) {
  const response = await apiClient.post('/auth/patients', { name, age });
  return response.data;
}

export async function inviteCaregiver(patientId, email) {
  const response = await apiClient.post('/auth/invite', { patientId, email });
  return response.data;
}

// ── Chat ──────────────────────────────────────────────────────────────────────

/**
 * Send a chat message and receive an AI response.
 * @param {string} patientId
 * @param {string} message
 * @param {string|null} conversationId
 */
export async function sendMessage(patientId, message, conversationId = null, currentZoneName = null) {
  const response = await apiClient.post('/chat', {
    patientId,
    message,
    conversationId,
    currentZoneName,
  });
  return response.data;
}

/**
 * Upload audio file for transcription.
 * @param {string} audioUri - local file URI from expo-av
 * @returns {{ transcript: string }}
 */
export async function transcribeAudio(audioUri, language = 'he') {
  const formData = new FormData();

  if (typeof document !== 'undefined') {
    // Web: audioUri is a blob: URL — fetch it to get the actual Blob
    const blobRes = await fetch(audioUri);
    const blob = await blobRes.blob();
    const ext = blob.type.split('/')[1]?.split(';')[0] || 'webm';
    formData.append('audio', blob, `recording.${ext}`);
  } else {
    // Native: React Native FormData accepts { uri, name, type }
    const filename = audioUri.split('/').pop();
    const match = /\.(\w+)$/.exec(filename);
    const type = match ? `audio/${match[1]}` : 'audio/m4a';
    formData.append('audio', { uri: audioUri, name: filename || 'recording.m4a', type });
  }

  formData.append('language', language);

  const response = await apiClient.post('/transcribe', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return response.data;
}

/**
 * Trigger an SOS alert for a patient.
 * @param {string} patientId
 */
export async function triggerSOS(patientId) {
  const response = await apiClient.post('/sos', { patientId });
  return response.data;
}

/**
 * Get list of conversations for a patient.
 * @param {string} patientId
 */
export async function getConversations(patientId) {
  const response = await apiClient.get(`/conversations/${patientId}`);
  return response.data;
}

/**
 * Get full detail of a single conversation.
 * @param {string} conversationId
 */
export async function getConversationDetail(conversationId) {
  const response = await apiClient.get(`/conversations/detail/${conversationId}`);
  return response.data;
}

/**
 * Get AI-generated summary of a conversation.
 * @param {string} conversationId
 */
export async function getConversationSummary(conversationId) {
  const response = await apiClient.get(`/conversations/summary/${conversationId}`);
  return response.data;
}

/**
 * Get patient context/profile.
 * @param {string} patientId
 */
export async function getContext(patientId) {
  const response = await apiClient.get(`/context/${patientId}`);
  return response.data;
}

/**
 * Update patient context/profile.
 * @param {string} patientId
 * @param {object} context
 */
export async function updateContext(patientId, context) {
  const response = await apiClient.put(`/context/${patientId}`, context);
  return response.data;
}

/**
 * Get list of all patients.
 */
export async function getPatients() {
  const response = await apiClient.get('/patients');
  return response.data;
}

/**
 * Register device push token with the backend.
 * @param {string} patientId
 * @param {string} expoPushToken
 * @param {string} role - 'patient' | 'caregiver'
 */
export async function registerDevice(patientId, expoPushToken, role) {
  const response = await apiClient.post('/devices/register', {
    patientId,
    expoPushToken,
    role,
  });
  return response.data;
}

/**
 * Search for a song on YouTube and return its video ID.
 * @param {string} query
 */
export async function searchSong(query) {
  const response = await apiClient.get(`/song/search?q=${encodeURIComponent(query)}`);
  return response.data;
}

/**
 * Get SOS alerts (for caregiver view).
 */
export async function getAlerts() {
  const response = await apiClient.get('/sos/alerts');
  return response.data;
}

/**
 * Mark an SOS alert as handled/resolved.
 * @param {string} alertId
 */
export async function resolveAlert(alertId) {
  const response = await apiClient.patch(`/sos/alerts/${alertId}/resolve`);
  return response.data;
}

// ── Safe Zones ────────────────────────────────────────────────────────────────

export async function getSafeZones(patientId) {
  const response = await apiClient.get(`/safezones/${patientId}`);
  return response.data;
}

export async function createSafeZone(patientId, zone) {
  const response = await apiClient.post(`/safezones/${patientId}`, zone);
  return response.data;
}

export async function updateSafeZone(patientId, zoneId, updates) {
  const response = await apiClient.patch(`/safezones/${patientId}/${zoneId}`, updates);
  return response.data;
}

export async function deleteSafeZone(patientId, zoneId) {
  const response = await apiClient.delete(`/safezones/${patientId}/${zoneId}`);
  return response.data;
}

export async function reportLocationBreach(patientId, latitude, longitude) {
  const response = await apiClient.post('/location/breach', { patientId, latitude, longitude });
  return response.data;
}

export async function getLocationBreaches(patientId) {
  const url = patientId ? `/location/breaches?patientId=${patientId}` : '/location/breaches';
  const response = await apiClient.get(url);
  return response.data;
}

export async function resolveLocationBreach(breachId) {
  const response = await apiClient.patch(`/location/breaches/${breachId}/resolve`);
  return response.data;
}

export async function reportLocationSafe(patientId) {
  const response = await apiClient.post('/location/safe', { patientId });
  return response.data;
}

export async function getLocationStatus(patientId) {
  const response = await apiClient.get(`/location/status/${patientId}`);
  return response.data;
}

// ── Photos / Reminiscence Album ───────────────────────────────────────────────

export async function getPhotos(patientId) {
  const response = await apiClient.get(`/photos/${patientId}`);
  return response.data;
}

export async function getCrisisPhotos(patientId) {
  const response = await apiClient.get(`/photos/${patientId}/crisis`);
  return response.data;
}

export async function uploadPhoto(patientId, formData) {
  const response = await apiClient.post(`/photos/${patientId}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return response.data;
}

export async function updatePhoto(patientId, photoId, updates) {
  const response = await apiClient.patch(`/photos/${patientId}/${photoId}`, updates);
  return response.data;
}

export async function deletePhoto(patientId, photoId) {
  const response = await apiClient.delete(`/photos/${patientId}/${photoId}`);
  return response.data;
}

export async function clearConversations(patientId) {
  const response = await apiClient.delete(`/conversations/${patientId}`);
  return response.data;
}

export async function getAnalytics(patientId) {
  const response = await apiClient.get(`/analytics/${patientId}`);
  return response.data;
}

export async function clearAlerts(patientId) {
  await Promise.all([
    apiClient.delete(`/sos/alerts?patientId=${patientId}`),
    apiClient.delete(`/location/breaches?patientId=${patientId}`),
  ]);
  return { success: true };
}
