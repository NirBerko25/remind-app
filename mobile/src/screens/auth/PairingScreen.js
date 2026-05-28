import React, { useState, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  SafeAreaView, ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { redeemPairingCode } from '../../services/api';
import { colors } from '../../constants/colors';

export default function PairingScreen({ navigation }) {
  const { pairAsPatient } = useApp();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const inputRef = useRef(null);

  const handleRedeem = async () => {
    if (code.trim().length !== 6) {
      Alert.alert('Invalid code', 'Please enter the 6-digit code from your caregiver.');
      return;
    }
    setLoading(true);
    try {
      const data = await redeemPairingCode(code.trim());
      await pairAsPatient(data);
    } catch (err) {
      Alert.alert('Code not accepted', err.message || 'The code may be expired. Ask your caregiver for a new one.');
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
        <View style={styles.iconCircle}>
          <Ionicons name="link" size={36} color="rgba(255,255,255,0.95)" />
        </View>
        <Text style={styles.title}>Connect Device</Text>
        <Text style={styles.subtitle}>Enter the code your caregiver gave you</Text>
      </LinearGradient>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.body}>
        <TouchableOpacity style={styles.codeContainer} onPress={() => inputRef.current?.focus()} activeOpacity={1}>
          {[0, 1, 2, 3, 4, 5].map(i => (
            <View key={i} style={[styles.codeBox, code.length === i && styles.codeBoxActive]}>
              <Text style={styles.codeDigit}>{code[i] || ''}</Text>
            </View>
          ))}
        </TouchableOpacity>

        <TextInput
          ref={inputRef}
          value={code}
          onChangeText={v => setCode(v.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          maxLength={6}
          style={styles.hiddenInput}
          autoFocus
        />

        <Text style={styles.hint}>Ask your caregiver to open ReMind → your name → "Set up patient device"</Text>

        <TouchableOpacity
          style={[styles.primaryBtn, code.length !== 6 && styles.primaryBtnDisabled]}
          onPress={handleRedeem}
          disabled={loading || code.length !== 6}
        >
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Connect</Text>}
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  hero: { alignItems: 'center', paddingTop: 40, paddingBottom: 32, paddingHorizontal: 28 },
  backBtn: { alignSelf: 'flex-start', marginBottom: 12 },
  iconCircle: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginBottom: 14, borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)' },
  title: { fontSize: 32, fontWeight: '800', color: colors.white, letterSpacing: -0.5, marginBottom: 6 },
  subtitle: { fontSize: 16, color: 'rgba(255,255,255,0.8)', textAlign: 'center' },
  body: { flex: 1, alignItems: 'center', paddingHorizontal: 28, paddingTop: 40 },
  codeContainer: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  codeBox: { width: 48, height: 60, borderRadius: 12, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  codeBoxActive: { borderColor: colors.primary, borderWidth: 2.5 },
  codeDigit: { fontSize: 28, fontWeight: '800', color: colors.text },
  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  hint: { fontSize: 14, color: colors.textMuted, textAlign: 'center', marginTop: 20, lineHeight: 20, paddingHorizontal: 8 },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 48, alignItems: 'center', marginTop: 32 },
  primaryBtnDisabled: { opacity: 0.4 },
  primaryBtnText: { color: '#fff', fontSize: 18, fontWeight: '700' },
});
