import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
  Modal,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../constants/colors';
import { getAlerts, resolveAlert, getLocationBreaches, resolveLocationBreach, clearAlerts } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { API_BASE_URL } from '../../constants/config';
import { SkeletonAlertCard } from '../../components/SkeletonLoader';

function toMs(value) {
  if (!value) return 0;
  const n = Number(value);
  return n < 1e12 ? n * 1000 : n;
}

function formatRelTime(value) {
  if (!value) return '';
  const diffMs = Date.now() - new Date(toMs(value)).getTime();
  const mins = Math.floor(diffMs / 60000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return new Date(toMs(value)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatFullTime(value) {
  if (!value) return '';
  return new Date(toMs(value)).toLocaleString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
}

function getSectionKey(value) {
  if (!value) return 'Earlier';
  const date = new Date(toMs(value));
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const weekStart = new Date(todayStart - 6 * 86400000);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  if (date >= todayStart) return 'Today';
  if (date >= weekStart) return 'This Week';
  if (date >= monthStart) return 'This Month';
  return 'Earlier';
}

function groupBySections(alerts) {
  const ORDER = ['Today', 'This Week', 'This Month', 'Earlier'];
  const buckets = {};
  for (const a of alerts) {
    const ts = a.triggered_at || a.timestamp || a.createdAt || a.created_at;
    const key = getSectionKey(ts);
    if (!buckets[key]) buckets[key] = [];
    buckets[key].push(a);
  }
  return ORDER.filter(k => buckets[k]).map(k => ({ title: k, data: buckets[k] }));
}

function SectionHeader({ title, count }) {
  const sectionColors = {
    'Today': colors.danger,
    'This Week': '#E07B30',
    'This Month': colors.textMuted,
    'Earlier': colors.textLight,
  };
  const col = sectionColors[title] || colors.textMuted;
  return (
    <View style={styles.sectionHeader}>
      <View style={[styles.sectionLine, { backgroundColor: col }]} />
      <Text style={[styles.sectionTitle, { color: col }]}>{title}</Text>
      <View style={[styles.sectionBadge, { backgroundColor: col + '18' }]}>
        <Text style={[styles.sectionBadgeText, { color: col }]}>{count}</Text>
      </View>
    </View>
  );
}

function AlertCard({ alert, onResolve }) {
  const [resolving, setResolving] = React.useState(false);
  const isBreach = alert._type === 'breach';
  const patientName = alert.patientName || alert.patient_name || 'Patient';
  const timestamp = alert.triggered_at || alert.timestamp || alert.createdAt || alert.created_at;
  const resolved = alert.resolved || false;
  const notifCount = alert.notifications_sent ?? alert.notificationsSent;

  const handleResolve = async () => {
    setResolving(true);
    try {
      if (isBreach) await resolveLocationBreach(alert.id || alert._id);
      else await resolveAlert(alert.id || alert._id);
      onResolve(alert.id || alert._id);
    } catch (_) {
      // error already swallowed; spinner cleared in finally
    } finally {
      setResolving(false);
    }
  };

  return (
    <View style={[
      styles.card,
      isBreach && styles.cardBreach,
      resolved && styles.cardResolved,
    ]}>
      <View style={styles.cardLeft}>
        <View style={[
          styles.alertIcon,
          isBreach && styles.alertIconBreach,
          resolved && styles.alertIconResolved,
        ]}>
          <Ionicons
            name={resolved ? 'checkmark' : isBreach ? 'walk-outline' : 'warning'}
            size={20}
            color={resolved ? colors.secondary : isBreach ? colors.amber : colors.danger}
          />
        </View>
        <Text style={[styles.relTime, isBreach && styles.relTimeBreach, resolved && styles.relTimeResolved]}>
          {formatRelTime(timestamp)}
        </Text>
      </View>

      <View style={styles.cardBody}>
        <View style={styles.cardTopRow}>
          <Text style={[styles.cardTitle, isBreach && styles.cardTitleBreach, resolved && styles.cardTitleResolved]}>
            {resolved ? 'Handled' : isBreach ? 'Safe Zone Alert' : 'SOS Alert'}
          </Text>
          {!resolved && (
            <View style={[styles.urgentBadge, isBreach && styles.urgentBadgeBreach]}>
              <Text style={[styles.urgentText, isBreach && styles.urgentTextBreach]}>
                {isBreach ? 'WANDERED' : 'URGENT'}
              </Text>
            </View>
          )}
        </View>

        <Text style={styles.cardPatient}>{patientName}</Text>
        <Text style={styles.cardTime}>{formatFullTime(timestamp)}</Text>

        {(alert.note || alert.message) ? (
          <Text style={styles.cardNote} numberOfLines={2}>{alert.note || alert.message}</Text>
        ) : isBreach ? (
          <Text style={styles.cardNote}>{patientName} left their safe zone.</Text>
        ) : null}

        {notifCount != null && (
          <Text style={styles.notifCount}>
            {notifCount} notification{notifCount !== 1 ? 's' : ''} sent
          </Text>
        )}

        {!resolved && (
          <TouchableOpacity onPress={handleResolve} disabled={resolving} activeOpacity={0.85} style={{ marginTop: 10 }}>
            <LinearGradient
              colors={isBreach ? ['#D97706', '#F59E0B'] : [colors.secondary, '#3D9168']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={styles.resolveBtn}
            >
              {resolving
                ? <ActivityIndicator size="small" color="#fff" />
                : <>
                    <Ionicons name="checkmark-circle" size={15} color="#fff" />
                    <Text style={styles.resolveBtnText}>Mark as Handled</Text>
                  </>
              }
            </LinearGradient>
          </TouchableOpacity>
        )}

        {resolved && alert.resolved_at && (
          <Text style={styles.resolvedAt}>Handled {formatRelTime(alert.resolved_at)}</Text>
        )}
      </View>
    </View>
  );
}

function ClearConfirmModal({ visible, count, onConfirm, onCancel, clearing }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.modalOverlay}>
        <View style={styles.confirmCard}>
          <View style={styles.confirmIconWrap}>
            <Ionicons name="trash-outline" size={28} color={colors.danger} />
          </View>
          <Text style={styles.confirmTitle}>Clear All Alerts?</Text>
          <Text style={styles.confirmBody}>
            This will permanently delete all {count} alert{count !== 1 ? 's' : ''}.{'\n'}This cannot be undone.
          </Text>
          <View style={styles.confirmActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onCancel} activeOpacity={0.8}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.deleteBtn} onPress={onConfirm} activeOpacity={0.8} disabled={clearing}>
              {clearing
                ? <ActivityIndicator size="small" color="#fff" />
                : <Text style={styles.deleteBtnText}>Delete All</Text>
              }
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default function AlertsScreen() {
  const { patientId, accessToken } = useApp();
  const [sections, setSections] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [liveAlert, setLiveAlert] = useState(null);
  const [liveBreach, setLiveBreach] = useState(null);
  const sseRef = useRef(null);

  const loadAlerts = useCallback(async () => {
    try {
      const [sosData, breachData] = await Promise.all([
        getAlerts(),
        getLocationBreaches(patientId).catch(() => []),
      ]);
      const sosList = (Array.isArray(sosData) ? sosData : sosData.alerts || []).map(a => ({ ...a, _type: 'sos' }));
      const breachList = (Array.isArray(breachData) ? breachData : []).map(b => ({ ...b, _type: 'breach' }));
      const combined = [...sosList, ...breachList].sort((a, b) => {
        const at = toMs(a.triggered_at || a.timestamp || a.createdAt || 0);
        const bt = toMs(b.triggered_at || b.timestamp || b.createdAt || 0);
        return bt - at;
      });
      setTotalCount(combined.length);
      setSections(groupBySections(combined));
    } catch (err) {
      console.error('AlertsScreen error:', err);
    }
  }, [patientId]);

  useEffect(() => {
    async function init() {
      setLoading(true);
      await loadAlerts();
      setLoading(false);
    }
    init();
  }, [patientId]);

  // SSE for live alerts — pass token as query param since EventSource can't send headers.
  // accessToken in deps so the stream reconnects automatically after a token refresh.
  useEffect(() => {
    if (!patientId || typeof EventSource === 'undefined') return;
    const url = `${API_BASE_URL}/sos/stream?patientId=${patientId}${accessToken ? `&token=${encodeURIComponent(accessToken)}` : ''}`;
    const es = new EventSource(url);
    sseRef.current = es;

    es.addEventListener('sos', (e) => {
      try {
        const data = JSON.parse(e.data);
        setLiveAlert(data);
        loadAlerts().catch(() => {});
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification('🆘 SOS Alert', { body: data.message });
        }
      } catch {}
    });

    es.addEventListener('location_breach', (e) => {
      try {
        const data = JSON.parse(e.data);
        setLiveBreach(data);
        loadAlerts().catch(() => {});
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification('📍 Safe Zone Alert', { body: data.message });
        }
      } catch {}
    });

    es.onerror = () => {};
    return () => { es.close(); sseRef.current = null; };
  }, [patientId, accessToken, loadAlerts]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadAlerts();
    setRefreshing(false);
  };

  const handleConfirmClear = async () => {
    setClearing(true);
    try {
      await clearAlerts(patientId);
      setSections([]);
      setTotalCount(0);
      setShowClearConfirm(false);
    } catch (err) {
      setShowClearConfirm(false);
      Alert.alert('Clear Failed', 'Could not clear alerts. Please try again.');
    } finally {
      setClearing(false);
    }
  };

  const handleResolve = (id) => {
    setSections(prev =>
      prev.map(section => ({
        ...section,
        data: section.data.map(a =>
          (a.id === id || a._id === id) ? { ...a, resolved: true, resolved_at: Date.now() } : a
        ),
      })).filter(s => s.data.length > 0)
    );
  };

  const activeCount = sections.flatMap(s => s.data).filter(a => !a.resolved).length;

  if (loading) {
    return (
      <View style={styles.container}>
        <LinearGradient colors={colors.gradientHeader} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.hero}>
          <View style={styles.heroAvatar}><Ionicons name="notifications" size={20} color={colors.primaryDark} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Alert Center</Text>
            <Text style={styles.heroSub}>Loading…</Text>
          </View>
        </LinearGradient>
        <View style={{ padding: 14 }}>
          {[1,2,3].map(i => <SkeletonAlertCard key={i} />)}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ClearConfirmModal
        visible={showClearConfirm}
        count={totalCount}
        onConfirm={handleConfirmClear}
        onCancel={() => setShowClearConfirm(false)}
        clearing={clearing}
      />

      {/* Hero header */}
      <LinearGradient colors={colors.gradientHeader} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.hero}>
        <View style={styles.heroAvatar}>
          <Ionicons name="notifications" size={20} color={colors.primaryDark} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>Alert Center</Text>
          <Text style={styles.heroSub}>
            {activeCount > 0
              ? `${activeCount} active · ${totalCount - activeCount} resolved`
              : totalCount > 0 ? 'All alerts handled' : 'No alerts'}
          </Text>
        </View>
        {activeCount > 0 && (
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>{activeCount}</Text>
          </View>
        )}
        {totalCount > 0 && (
          <TouchableOpacity style={styles.clearBtn} onPress={() => setShowClearConfirm(true)} activeOpacity={0.7}>
            <Ionicons name="trash-outline" size={14} color="rgba(255,255,255,0.9)" />
            <Text style={styles.clearBtnText}>Clear</Text>
          </TouchableOpacity>
        )}
      </LinearGradient>

      {/* Live banners */}
      {liveAlert && (
        <TouchableOpacity onPress={() => setLiveAlert(null)} activeOpacity={0.85}>
          <LinearGradient colors={['#DC2626', '#B91C1C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.liveBanner}>
            <Text style={styles.liveBannerTitle}>🆘 SOS ALERT RECEIVED</Text>
            <Text style={styles.liveBannerBody}>{liveAlert.message}</Text>
            <Text style={styles.liveBannerDismiss}>Tap to dismiss</Text>
          </LinearGradient>
        </TouchableOpacity>
      )}
      {liveBreach && (
        <TouchableOpacity onPress={() => setLiveBreach(null)} activeOpacity={0.85}>
          <LinearGradient colors={['#D97706', '#B45309']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.liveBanner}>
            <Text style={styles.liveBannerTitle}>📍 SAFE ZONE ALERT</Text>
            <Text style={styles.liveBannerBody}>{liveBreach.message}</Text>
            <Text style={styles.liveBannerDismiss}>Tap to dismiss</Text>
          </LinearGradient>
        </TouchableOpacity>
      )}

      <SectionList
        sections={sections}
        keyExtractor={(item, index) => item.id || item._id || String(index)}
        renderItem={({ item }) => <AlertCard alert={item} onResolve={handleResolve} />}
        renderSectionHeader={({ section }) => (
          <SectionHeader title={section.title} count={section.data.length} />
        )}
        contentContainerStyle={styles.listContent}
        stickySectionHeadersEnabled={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.danger} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <LinearGradient colors={[colors.primaryLight, '#F4F7FC']} style={styles.emptyIconCircle}>
              <Ionicons name="shield-checkmark-outline" size={40} color={colors.primary} />
            </LinearGradient>
            <Text style={styles.emptyTitle}>All clear</Text>
            <Text style={styles.emptySubtext}>SOS and safe zone alerts will appear here.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  // Hero
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  heroAvatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center', justifyContent: 'center',
  },
  heroTitle: { fontSize: 17, fontWeight: '800', color: '#fff', letterSpacing: 0.2 },
  heroSub: { fontSize: 12, color: 'rgba(255,255,255,0.7)', fontWeight: '500', marginTop: 2 },
  heroBadge: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: colors.danger,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.4)',
  },
  heroBadgeText: { fontSize: 13, fontWeight: '800', color: '#fff' },
  clearBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 13, paddingVertical: 8, borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
    marginLeft: 8,
  },
  clearBtnText: { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.9)' },

  // Live banners
  liveBanner: {
    padding: 16, alignItems: 'center',
    shadowColor: '#DC2626', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
  },
  liveBannerTitle: { color: '#fff', fontSize: 18, fontWeight: '800', letterSpacing: 0.3 },
  liveBannerBody: { color: '#fff', fontSize: 14, marginTop: 4, textAlign: 'center', opacity: 0.9 },
  liveBannerDismiss: { color: 'rgba(255,255,255,0.6)', fontSize: 11, marginTop: 6, textTransform: 'uppercase', letterSpacing: 0.5 },

  // Section headers
  sectionHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 16, paddingTop: 22, paddingBottom: 8,
  },
  sectionLine: { width: 3, height: 14, borderRadius: 2 },
  sectionTitle: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1.2 },
  sectionBadge: { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  sectionBadgeText: { fontSize: 11, fontWeight: '700' },

  // Alert cards
  listContent: { paddingHorizontal: 14, paddingBottom: 100, flexGrow: 1 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18, padding: 14, marginBottom: 10,
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    borderWidth: 1, borderColor: '#FECACA',
    borderLeftWidth: 3, borderLeftColor: colors.danger,
    shadowColor: colors.danger, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 6, elevation: 2,
  },
  cardBreach: {
    borderColor: '#FDE68A', borderLeftColor: '#D97706',
    shadowColor: '#D97706',
  },
  cardResolved: {
    borderColor: colors.border, borderLeftColor: colors.secondary,
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 4,
  },
  cardLeft: { width: 52, alignItems: 'center', gap: 5, paddingTop: 2 },
  alertIcon: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.dangerLight,
    alignItems: 'center', justifyContent: 'center',
  },
  alertIconBreach: { backgroundColor: colors.amberLight },
  alertIconResolved: { backgroundColor: '#DCFCE7' },
  relTime: { fontSize: 10, color: colors.danger, fontWeight: '700', textAlign: 'center' },
  relTimeBreach: { color: '#D97706' },
  relTimeResolved: { color: colors.textMuted },
  cardBody: { flex: 1, gap: 3 },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.danger },
  cardTitleBreach: { color: '#D97706' },
  cardTitleResolved: { color: colors.secondary },
  urgentBadge: {
    backgroundColor: '#FEE2E2', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 10,
  },
  urgentBadgeBreach: { backgroundColor: '#FEF3C7' },
  urgentText: { fontSize: 9, fontWeight: '800', color: '#991B1B', letterSpacing: 0.5 },
  urgentTextBreach: { color: '#92400E' },
  cardPatient: { fontSize: 14, fontWeight: '600', color: colors.text },
  cardTime: { fontSize: 12, color: colors.textMuted },
  cardNote: { fontSize: 13, color: colors.textMuted, fontStyle: 'italic', lineHeight: 18, marginTop: 2 },
  notifCount: { fontSize: 11, color: colors.primary, fontWeight: '600', marginTop: 2 },
  resolveBtn: {
    paddingVertical: 10, paddingHorizontal: 16, borderRadius: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    shadowColor: colors.secondary, shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25, shadowRadius: 6, elevation: 3,
  },
  resolveBtnText: { fontSize: 14, color: '#fff', fontWeight: '700' },
  resolvedAt: { fontSize: 11, color: colors.textLight, marginTop: 4, fontStyle: 'italic' },

  // Clear confirm modal
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(10,20,40,0.55)',
    alignItems: 'center', justifyContent: 'center', padding: 32,
  },
  confirmCard: {
    backgroundColor: colors.surface, borderRadius: 28, padding: 28,
    width: '100%', maxWidth: 360, alignItems: 'center', gap: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2, shadowRadius: 24, elevation: 16,
  },
  confirmIconWrap: {
    width: 60, height: 60, borderRadius: 30,
    backgroundColor: colors.dangerLight,
    alignItems: 'center', justifyContent: 'center', marginBottom: 4,
  },
  confirmTitle: { fontSize: 20, fontWeight: '800', color: colors.text, textAlign: 'center' },
  confirmBody: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
  confirmActions: { flexDirection: 'row', gap: 12, marginTop: 8, width: '100%' },
  cancelBtn: {
    flex: 1, paddingVertical: 14, borderRadius: 18,
    backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center',
  },
  cancelBtnText: { fontSize: 16, fontWeight: '700', color: colors.text },
  deleteBtn: {
    flex: 1, paddingVertical: 14, borderRadius: 18,
    backgroundColor: colors.danger, alignItems: 'center',
    shadowColor: colors.danger, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
  },
  deleteBtnText: { fontSize: 16, fontWeight: '700', color: '#fff' },

  // Empty state
  emptyContainer: { alignItems: 'center', paddingTop: 80, paddingHorizontal: 40, gap: 16 },
  emptyIconCircle: {
    width: 88, height: 88, borderRadius: 44,
    alignItems: 'center', justifyContent: 'center', marginBottom: 8,
  },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
  emptySubtext: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
});
