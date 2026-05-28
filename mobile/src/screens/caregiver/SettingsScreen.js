import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Alert, Switch, Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useApp } from '../../context/AppContext';
import { colors } from '../../constants/colors';
import { getMe, updateMe } from '../../services/api';

const NOTIF_KEYS = {
  sos:      'remind_notif_sos',
  location: 'remind_notif_location',
};

function SectionLabel({ title, icon }) {
  return (
    <View style={styles.sectionLabel}>
      <Ionicons name={icon} size={12} color={colors.textMuted} />
      <Text style={styles.sectionLabelText}>{title.toUpperCase()}</Text>
    </View>
  );
}

function SettingsRow({ icon, iconColor, label, sublabel, right, onPress, danger }) {
  const inner = (
    <View style={styles.row}>
      <View style={[styles.rowIcon, { backgroundColor: (iconColor || colors.primary) + '18' }]}>
        <Ionicons name={icon} size={18} color={iconColor || colors.primary} />
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, danger && styles.rowLabelDanger]}>{label}</Text>
        {!!sublabel && <Text style={styles.rowSublabel}>{sublabel}</Text>}
      </View>
      {right}
    </View>
  );
  if (!onPress) return <View style={styles.rowWrap}>{inner}</View>;
  return (
    <TouchableOpacity style={styles.rowWrap} onPress={onPress} activeOpacity={0.7}>
      {inner}
    </TouchableOpacity>
  );
}

export default function SettingsScreen({ navigation }) {
  const { caregiverName, logout } = useApp();
  const insets = useSafeAreaInsets();

  const [name, setName]   = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState(false);
  const [isDirty, setIsDirty]   = useState(false);
  const [origName, setOrigName] = useState('');
  const [origPhone, setOrigPhone] = useState('');

  const [notifSOS,      setNotifSOS]      = useState(true);
  const [notifLocation, setNotifLocation] = useState(true);
  const [notifPermission, setNotifPermission] = useState('granted');

  useEffect(() => {
    (async () => {
      try {
        const [me, sos, loc, perm] = await Promise.all([
          getMe(),
          AsyncStorage.getItem(NOTIF_KEYS.sos),
          AsyncStorage.getItem(NOTIF_KEYS.location),
          Platform.OS !== 'web'
            ? Notifications.getPermissionsAsync().then(r => r.status)
            : Promise.resolve('granted'),
        ]);
        setName(me.name || '');
        setPhone(me.phone || '');
        setEmail(me.email || '');
        setOrigName(me.name || '');
        setOrigPhone(me.phone || '');
        if (sos !== null) setNotifSOS(sos === 'true');
        if (loc !== null) setNotifLocation(loc === 'true');
        setNotifPermission(perm);
      } catch {
        Alert.alert('Error', 'Could not load your profile.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const checkDirty = (n, p) => setIsDirty(n !== origName || p !== origPhone);

  const handleSave = async () => {
    if (!isDirty) return;
    if (!name.trim()) { Alert.alert('Name required', 'Please enter your name.'); return; }
    setSaving(true);
    try {
      await updateMe(name.trim(), phone.trim() || null);
      setOrigName(name.trim());
      setOrigPhone(phone.trim());
      setIsDirty(false);
    } catch (err) {
      Alert.alert('Save Failed', err.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const toggleNotif = async (key, value, setter) => {
    if (notifPermission !== 'granted' && value && Platform.OS !== 'web') {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Notifications Blocked', 'Enable notifications in your device settings.');
        return;
      }
      setNotifPermission(status);
    }
    setter(value);
    await AsyncStorage.setItem(key, String(value));
  };

  const handleLogout = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: logout },
    ]);
  };

  return (
    <KeyboardAvoidingView
      style={styles.overlay}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Dimmed backdrop — tap to close */}
      <TouchableOpacity
        style={styles.backdrop}
        onPress={() => navigation.goBack()}
        activeOpacity={1}
      />

      {/* The card */}
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        {/* Drag handle */}
        <View style={styles.handle} />

        {/* Sheet header */}
        <View style={styles.sheetHeader}>
          <View>
            <Text style={styles.sheetTitle}>Settings</Text>
            <Text style={styles.sheetSubtitle}>{name || caregiverName || 'Caregiver'}</Text>
          </View>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.closeBtn} activeOpacity={0.7}>
            <Ionicons name="close" size={20} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : (
            <>
              {/* ── Profile ── */}
              <SectionLabel title="My Profile" icon="person-outline" />
              <View style={styles.card}>
                <View style={styles.inputRow}>
                  <Text style={styles.inputLabel}>Name</Text>
                  <TextInput
                    style={styles.input}
                    value={name}
                    onChangeText={v => { setName(v); checkDirty(v, phone); }}
                    placeholder="Your full name"
                    placeholderTextColor={colors.textLight}
                    returnKeyType="next"
                  />
                </View>
                <View style={styles.cardDivider} />
                <View style={styles.inputRow}>
                  <Text style={styles.inputLabel}>Phone</Text>
                  <TextInput
                    style={styles.input}
                    value={phone}
                    onChangeText={v => { setPhone(v); checkDirty(name, v); }}
                    placeholder="+972 54 000 0000"
                    placeholderTextColor={colors.textLight}
                    keyboardType="phone-pad"
                    returnKeyType="done"
                  />
                </View>
                <View style={styles.cardDivider} />
                <View style={styles.inputRow}>
                  <Text style={styles.inputLabel}>Email</Text>
                  <Text style={styles.inputReadOnly}>{email}</Text>
                </View>
              </View>
              <Text style={styles.hint}>Your phone number is shown to the patient as a call button.</Text>

              {isDirty && (
                <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving} activeOpacity={0.85}>
                  {saving
                    ? <ActivityIndicator color="#fff" size="small" />
                    : <><Ionicons name="checkmark-circle" size={18} color="#fff" /><Text style={styles.saveBtnText}>Save Changes</Text></>
                  }
                </TouchableOpacity>
              )}

              {/* ── Notifications ── */}
              <SectionLabel title="Notifications" icon="notifications-outline" />
              {notifPermission !== 'granted' && Platform.OS !== 'web' && (
                <View style={styles.permBanner}>
                  <Ionicons name="warning-outline" size={15} color="#92400E" />
                  <Text style={styles.permBannerText}>Notifications blocked — enable in device settings.</Text>
                </View>
              )}
              <View style={styles.card}>
                <SettingsRow
                  icon="warning"
                  iconColor={colors.danger}
                  label="SOS Alerts"
                  sublabel="Notify when patient triggers an SOS"
                  right={
                    <Switch
                      value={notifSOS}
                      onValueChange={v => toggleNotif(NOTIF_KEYS.sos, v, setNotifSOS)}
                      trackColor={{ false: colors.borderLight, true: colors.danger + '55' }}
                      thumbColor={notifSOS ? colors.danger : colors.textLight}
                    />
                  }
                />
                <View style={styles.cardDivider} />
                <SettingsRow
                  icon="location"
                  iconColor={colors.amber}
                  label="Location Breach Alerts"
                  sublabel="Notify when patient leaves a safe zone"
                  right={
                    <Switch
                      value={notifLocation}
                      onValueChange={v => toggleNotif(NOTIF_KEYS.location, v, setNotifLocation)}
                      trackColor={{ false: colors.borderLight, true: colors.amber + '55' }}
                      thumbColor={notifLocation ? colors.amber : colors.textLight}
                    />
                  }
                />
              </View>

              {/* ── Account ── */}
              <SectionLabel title="Account" icon="shield-outline" />
              <View style={styles.card}>
                <SettingsRow
                  icon="log-out-outline"
                  iconColor={colors.danger}
                  label="Log Out"
                  danger
                  onPress={handleLogout}
                  right={<Ionicons name="chevron-forward" size={16} color={colors.textLight} />}
                />
              </View>
            </>
          )}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10, 20, 40, 0.55)',
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '88%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 24,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderLight,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 4,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: 0.2,
  },
  sheetSubtitle: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  scrollContent: { padding: 16, paddingTop: 8, paddingBottom: 8 },

  loadingWrap: { paddingVertical: 48, alignItems: 'center' },

  sectionLabel: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginTop: 20, marginBottom: 8, marginLeft: 4,
  },
  sectionLabelText: {
    fontSize: 11, fontWeight: '700', color: colors.textMuted, letterSpacing: 0.9,
  },

  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardDivider: { height: 1, backgroundColor: colors.borderLight, marginLeft: 16 },

  inputRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 14, gap: 12,
  },
  inputLabel: { width: 52, fontSize: 14, fontWeight: '700', color: colors.textMuted },
  input: { flex: 1, fontSize: 16, color: colors.text, padding: 0 },
  inputReadOnly: { flex: 1, fontSize: 16, color: colors.textMuted },

  hint: { fontSize: 12, color: colors.textMuted, marginTop: 6, marginLeft: 4, lineHeight: 18 },

  saveBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 13, marginTop: 14,
    shadowColor: colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28, shadowRadius: 8, elevation: 5,
  },
  saveBtnText: { fontSize: 15, fontWeight: '700', color: '#fff' },

  permBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#FEF3C7', borderRadius: 12, padding: 11, marginBottom: 8,
    borderWidth: 1, borderColor: '#FDE68A',
  },
  permBannerText: { flex: 1, fontSize: 13, color: '#92400E', lineHeight: 18 },

  rowWrap: { paddingHorizontal: 16, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowIcon: {
    width: 36, height: 36, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  rowText: { flex: 1 },
  rowLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
  rowLabelDanger: { color: colors.danger },
  rowSublabel: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
});
