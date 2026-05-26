import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../constants/colors';
import { useApp } from '../context/AppContext';
import { getLocationStatus, getContext } from '../services/api';

export default function PatientStatusRail() {
  const { patientId } = useApp();
  const [patientName, setPatientName] = useState('Patient');
  const [breached, setBreached] = useState(false);

  useEffect(() => {
    getContext(patientId)
      .then(ctx => { if (ctx?.name) setPatientName(ctx.name); })
      .catch(() => {});
  }, [patientId]);

  useEffect(() => {
    const poll = async () => {
      try {
        const status = await getLocationStatus(patientId);
        setBreached(!status.isSafe);
      } catch {}
    };
    poll();
    const t = setInterval(poll, 15000);
    return () => clearInterval(t);
  }, [patientId]);

  if (breached) {
    return (
      <View style={styles.railBreached}>
        <View style={styles.pulsingDot}>
          <View style={styles.pulsingDotInner} />
        </View>
        <Ionicons name="location-outline" size={13} color="#7A4500" />
        <Text style={styles.nameBreached}>{patientName}</Text>
        <Text style={styles.sepBreached}>·</Text>
        <Text style={styles.statusBreached}>Left safe zone</Text>
        <Ionicons name="warning-outline" size={13} color={colors.amber} />
      </View>
    );
  }

  return (
    <LinearGradient
      colors={['#1E4FA8', '#3A7BD5', '#6699E8']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={styles.rail}
    >
      <View style={styles.safeDot} />
      <Ionicons name="person-outline" size={12} color="rgba(255,255,255,0.85)" />
      <Text style={styles.name}>{patientName}</Text>
      <View style={styles.divider} />
      <Ionicons name="shield-checkmark-outline" size={12} color="rgba(255,255,255,0.85)" />
      <Text style={styles.status}>Safe</Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  rail: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 5,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  safeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#6EE7B7',
  },
  name: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  divider: {
    flex: 1,
  },
  status: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
    fontWeight: '600',
    letterSpacing: 0.3,
  },

  // Breached state
  railBreached: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 5,
    paddingHorizontal: 16,
    paddingVertical: 7,
    backgroundColor: '#FEF3C7',
    borderBottomWidth: 1,
    borderBottomColor: '#F5D5A0',
  },
  pulsingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(217,119,6,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulsingDotInner: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.amber,
  },
  nameBreached: {
    fontSize: 12,
    fontWeight: '700',
    color: '#7A4500',
  },
  sepBreached: {
    fontSize: 11,
    color: '#B45309',
  },
  statusBreached: {
    flex: 1,
    fontSize: 12,
    color: colors.amber,
    fontWeight: '600',
  },
});
