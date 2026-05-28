import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  SafeAreaView, KeyboardAvoidingView, Platform, ActivityIndicator, Alert, ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { authRegister } from '../../services/api';
import { colors } from '../../constants/colors';

export default function RegisterScreen({ navigation }) {
  const { loginAsCaregiver, setAppLanguage, appLanguage: ctxLang } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  // Local language pick; persisted (with full reload) after the account is created.
  const [appLanguage, setLangLocal] = useState(ctxLang || 'en');

  const handleRegister = async () => {
    if (!name.trim() || !email.trim() || !password) {
      Alert.alert('Missing fields', 'Please fill in all fields.');
      return;
    }
    if (password.length < 8) {
      Alert.alert('Weak password', 'Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      Alert.alert('Password mismatch', 'Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const data = await authRegister(email.trim(), password, name.trim(), phone.trim() || undefined);
      await loginAsCaregiver(data);
      // If the user picked a different app language, persist it. setAppLanguage
      // reloads the app (~300ms later) so the new RTL direction takes effect.
      if (appLanguage !== ctxLang) {
        await setAppLanguage(appLanguage);
      }
    } catch (err) {
      Alert.alert('Registration failed', err.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient colors={colors.gradientHeader} style={styles.hero}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color="rgba(255,255,255,0.9)" />
        </TouchableOpacity>
        <Text style={styles.title}>Create Account</Text>
        <Text style={styles.subtitle}>For caregivers</Text>
      </LinearGradient>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={[styles.label, { marginTop: 0 }]}>App Language</Text>
          <View style={styles.langCard}>
            <TouchableOpacity
              style={styles.langRow}
              onPress={() => setLangLocal('he')}
              activeOpacity={0.7}
            >
              <Text style={styles.langRowText}>עברית — Hebrew</Text>
              {appLanguage === 'he' && (
                <Ionicons name="checkmark" size={18} color={colors.primary} />
              )}
            </TouchableOpacity>
            <View style={styles.langDivider} />
            <TouchableOpacity
              style={styles.langRow}
              onPress={() => setLangLocal('en')}
              activeOpacity={0.7}
            >
              <Text style={styles.langRowText}>English</Text>
              {appLanguage === 'en' && (
                <Ionicons name="checkmark" size={18} color={colors.primary} />
              )}
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Your Name</Text>
          <TextInput style={styles.input} placeholder="Sarah Cohen" placeholderTextColor={colors.textLight} value={name} onChangeText={setName} autoComplete="name" />

          <Text style={styles.label}>Email</Text>
          <TextInput style={styles.input} placeholder="your@email.com" placeholderTextColor={colors.textLight} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />

          <Text style={styles.label}>Phone Number <Text style={styles.labelOptional}>(optional)</Text></Text>
          <TextInput style={styles.input} placeholder="+972 54 000 0000" placeholderTextColor={colors.textLight} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" />

          <Text style={styles.label}>Password</Text>
          <TextInput style={styles.input} placeholder="At least 8 characters" placeholderTextColor={colors.textLight} value={password} onChangeText={setPassword} secureTextEntry />

          <Text style={styles.label}>Confirm Password</Text>
          <TextInput style={styles.input} placeholder="Repeat password" placeholderTextColor={colors.textLight} value={confirm} onChangeText={setConfirm} secureTextEntry />

          <TouchableOpacity style={styles.primaryBtn} onPress={handleRegister} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Create Account</Text>}
          </TouchableOpacity>

          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.linkBtn}>
            <Text style={styles.linkText}>Already have an account? <Text style={styles.linkBold}>Sign In</Text></Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  hero: { paddingTop: 40, paddingBottom: 28, paddingHorizontal: 28 },
  backBtn: { marginBottom: 8 },
  title: { fontSize: 32, fontWeight: '800', color: colors.white, letterSpacing: -0.5, marginBottom: 4 },
  subtitle: { fontSize: 15, color: 'rgba(255,255,255,0.75)' },
  form: { padding: 28, paddingBottom: 48 },
  label: { fontSize: 13, fontWeight: '700', color: colors.textMuted, marginBottom: 6, marginTop: 16, textTransform: 'uppercase', letterSpacing: 0.5 },
  labelOptional: { fontSize: 11, fontWeight: '400', color: colors.textLight, textTransform: 'none', letterSpacing: 0 },
  input: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: colors.text },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 16, alignItems: 'center', marginTop: 28 },
  primaryBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  linkBtn: { alignItems: 'center', marginTop: 16 },
  linkText: { fontSize: 15, color: colors.textMuted },
  linkBold: { color: colors.primary, fontWeight: '700' },
  langCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  langRowText: { fontSize: 16, color: colors.text, fontWeight: '500' },
  langDivider: { height: 1, backgroundColor: colors.border, marginLeft: 16 },
});
