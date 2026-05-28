import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  SafeAreaView, ActivityIndicator, Alert, Modal, TextInput,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { getMe, createPatient, generatePairingCode } from '../../services/api';
import { colors } from '../../constants/colors';

export default function PatientListScreen({ navigation }) {
  const { caregiverName, selectPatient, logout } = useApp();
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);

  // Add patient modal
  const [addVisible, setAddVisible] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAge, setNewAge] = useState('');
  const [adding, setAdding] = useState(false);

  // Pairing code modal
  const [pairVisible, setPairVisible] = useState(false);
  const [pairCode, setPairCode] = useState(null);
  const [pairExpiry, setPairExpiry] = useState(null);

  const loadPatients = useCallback(async () => {
    try {
      const me = await getMe();
      setPatients(me.patients || []);
    } catch (err) {
      Alert.alert('Error', 'Could not load patients. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadPatients(); }, [loadPatients]);

  const handleSelect = async (patient) => {
    await selectPatient(patient.id, patient.name);
    navigation.navigate('CaregiverDashboard');
  };

  const handleAddPatient = async () => {
    if (!newName.trim()) { Alert.alert('Name required'); return; }
    setAdding(true);
    try {
      await createPatient(newName.trim(), newAge ? parseInt(newAge) : undefined);
      setAddVisible(false);
      setNewName(''); setNewAge('');
      await loadPatients();
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setAdding(false);
    }
  };

  const handleGeneratePairCode = async (patient) => {
    try {
      const data = await generatePairingCode(patient.id);
      setPairCode(data.code);
      setPairExpiry(new Date(data.expiresAt * 1000).toLocaleTimeString());
      setPairVisible(true);
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const renderPatient = ({ item }) => (
    <TouchableOpacity style={styles.card} onPress={() => handleSelect(item)} activeOpacity={0.75}>
      <View style={styles.cardAvatar}>
        <Text style={styles.cardAvatarText}>{item.name[0]?.toUpperCase()}</Text>
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.cardName}>{item.name}</Text>
        {item.age ? <Text style={styles.cardAge}>Age {item.age}</Text> : null}
      </View>
      <TouchableOpacity style={styles.pairBtn} onPress={() => handleGeneratePairCode(item)}>
        <Ionicons name="link-outline" size={18} color={colors.primary} />
        <Text style={styles.pairBtnText}>Pair</Text>
      </TouchableOpacity>
      <Ionicons name="chevron-forward" size={20} color={colors.textLight} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient colors={colors.gradientHeader} style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.greeting}>Hello, {caregiverName?.split(' ')[0] || 'Caregiver'}</Text>
            <Text style={styles.headerTitle}>Your Patients</Text>
          </View>
          <TouchableOpacity onPress={logout} style={styles.logoutBtn}>
            <Ionicons name="log-out-outline" size={22} color="rgba(255,255,255,0.85)" />
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {loading ? (
        <View style={styles.centered}><ActivityIndicator size="large" color={colors.primary} /></View>
      ) : (
        <FlatList
          data={patients}
          keyExtractor={item => item.id}
          renderItem={renderPatient}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="person-add-outline" size={56} color={colors.textLight} />
              <Text style={styles.emptyTitle}>No patients yet</Text>
              <Text style={styles.emptyText}>Add your first patient to get started</Text>
            </View>
          }
        />
      )}

      <TouchableOpacity style={styles.fab} onPress={() => setAddVisible(true)}>
        <LinearGradient colors={colors.gradientPrimary} style={styles.fabGradient}>
          <Ionicons name="add" size={28} color="#fff" />
        </LinearGradient>
      </TouchableOpacity>

      {/* Add patient modal */}
      <Modal visible={addVisible} transparent animationType="slide" onRequestClose={() => setAddVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>New Patient</Text>
            <Text style={styles.fieldLabel}>Name *</Text>
            <TextInput style={styles.fieldInput} placeholder="Full name" value={newName} onChangeText={setNewName} />
            <Text style={styles.fieldLabel}>Age (optional)</Text>
            <TextInput style={styles.fieldInput} placeholder="e.g. 78" value={newAge} onChangeText={setNewAge} keyboardType="number-pad" />
            <TouchableOpacity style={styles.modalPrimaryBtn} onPress={handleAddPatient} disabled={adding}>
              {adding ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalPrimaryBtnText}>Add Patient</Text>}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setAddVisible(false)} style={styles.modalCancelBtn}>
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Pairing code modal */}
      <Modal visible={pairVisible} transparent animationType="fade" onRequestClose={() => setPairVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Ionicons name="link" size={40} color={colors.primary} style={{ alignSelf: 'center', marginBottom: 12 }} />
            <Text style={styles.modalTitle}>Pairing Code</Text>
            <Text style={styles.pairCodeDisplay}>{pairCode}</Text>
            <Text style={styles.pairExpiry}>Expires at {pairExpiry}</Text>
            <Text style={styles.pairInstructions}>On the patient's device: open ReMind → "I'm a patient" → enter this code</Text>
            <TouchableOpacity style={styles.modalPrimaryBtn} onPress={() => setPairVisible(false)}>
              <Text style={styles.modalPrimaryBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 28 },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  greeting: { fontSize: 15, color: 'rgba(255,255,255,0.75)', marginBottom: 2 },
  headerTitle: { fontSize: 28, fontWeight: '800', color: colors.white, letterSpacing: -0.5 },
  logoutBtn: { padding: 8 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, paddingBottom: 100 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 18, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.border, gap: 12 },
  cardAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  cardAvatarText: { fontSize: 20, fontWeight: '800', color: colors.primary },
  cardBody: { flex: 1 },
  cardName: { fontSize: 17, fontWeight: '700', color: colors.text },
  cardAge: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  pairBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.primaryLight, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  pairBtnText: { fontSize: 13, color: colors.primary, fontWeight: '600' },
  empty: { alignItems: 'center', paddingTop: 80, gap: 12 },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
  emptyText: { fontSize: 15, color: colors.textMuted, textAlign: 'center' },
  fab: { position: 'absolute', bottom: 32, right: 24, borderRadius: 28, shadowColor: colors.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.35, shadowRadius: 12, elevation: 10 },
  fabGradient: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 28, paddingBottom: 40 },
  modalTitle: { fontSize: 22, fontWeight: '800', color: colors.text, textAlign: 'center', marginBottom: 20 },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: colors.textMuted, marginBottom: 6, marginTop: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  fieldInput: { backgroundColor: colors.background, borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.text },
  modalPrimaryBtn: { backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 20 },
  modalPrimaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  modalCancelBtn: { alignItems: 'center', marginTop: 12, padding: 8 },
  modalCancelText: { color: colors.textMuted, fontSize: 15 },
  pairCodeDisplay: { fontSize: 52, fontWeight: '900', color: colors.primary, textAlign: 'center', letterSpacing: 8, marginVertical: 8 },
  pairExpiry: { fontSize: 13, color: colors.textMuted, textAlign: 'center', marginBottom: 12 },
  pairInstructions: { fontSize: 14, color: colors.text, textAlign: 'center', lineHeight: 20, marginBottom: 8 },
});
