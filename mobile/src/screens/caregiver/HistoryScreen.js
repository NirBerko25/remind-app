import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { colors } from '../../constants/colors';
import { getConversations, getMe, getConversationSummary, clearConversations } from '../../services/api';
import { SkeletonConversationCard } from '../../components/SkeletonLoader';

const EMERGENCY_KEYWORDS = ['emergency', 'help', 'hurt', 'pain', 'fell', 'danger', 'please help'];
const CONFUSED_KEYWORDS = ['lost', 'scared', "don't know", 'dont know', 'where am i', 'confused', 'frightened', 'afraid', 'alone', "can't remember", 'cant remember'];

function getConversationFlag(conversation) {
  const messages = conversation.messages || [];
  let hasEmergency = false;
  let hasConfused = false;
  for (const msg of messages) {
    if (msg.role !== 'user') continue;
    const lower = (msg.content || '').toLowerCase();
    if (EMERGENCY_KEYWORDS.some(k => lower.includes(k))) hasEmergency = true;
    else if (CONFUSED_KEYWORDS.some(k => lower.includes(k))) hasConfused = true;
  }
  if (hasEmergency) return 'emergency';
  if (hasConfused) return 'confused';
  return null;
}

function toMs(value) {
  const n = Number(value);
  return n < 1e12 ? n * 1000 : n;
}

function formatTime(value) {
  if (!value) return '';
  return new Date(toMs(value)).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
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

function groupBySections(conversations) {
  const SECTION_ORDER = ['Today', 'This Week', 'This Month', 'Earlier'];
  const buckets = {};
  for (const conv of conversations) {
    const key = getSectionKey(conv.startedAt || conv.createdAt);
    if (!buckets[key]) buckets[key] = [];
    buckets[key].push(conv);
  }
  return SECTION_ORDER.filter(k => buckets[k]).map(k => ({ title: k, data: buckets[k] }));
}

function ConversationCard({ item, onPress, tldr }) {
  const messageCount = item.messageCount || item.messages?.length || 0;
  const flag = getConversationFlag(item);
  const isEmergency = flag === 'emergency';
  const isConfused = flag === 'confused';
  const time = formatTime(item.startedAt || item.createdAt);

  // First patient message as preview
  const firstUserMsg = item.messages?.find(m => m.role === 'user');
  const preview = firstUserMsg?.content || '';

  return (
    <TouchableOpacity
      style={[styles.card, isEmergency && styles.cardEmergency, isConfused && styles.cardConfused]}
      onPress={() => onPress(item)}
      activeOpacity={0.72}
    >
      <View style={[styles.cardIconWrap, isEmergency && styles.cardIconEmergency, isConfused && styles.cardIconConfused]}>
        <Ionicons
          name={isEmergency ? 'warning' : isConfused ? 'help-circle' : 'chatbubble-ellipses'}
          size={20}
          color={isEmergency ? colors.danger : isConfused ? colors.amber : colors.primary}
        />
      </View>

      <View style={styles.cardBody}>
        <View style={styles.cardTopRow}>
          <Text style={styles.cardTime}>{time}</Text>
          {flag ? (
            <View style={[styles.flagBadge, isEmergency ? styles.flagBadgeEmergency : styles.flagBadgeConfused]}>
              <Ionicons
                name={isEmergency ? 'warning-outline' : 'help-circle-outline'}
                size={10}
                color={isEmergency ? '#991B1B' : '#92400E'}
              />
              <Text style={[styles.flagText, isEmergency ? styles.flagTextEmergency : styles.flagTextConfused]}>
                {isEmergency ? 'Distress' : 'Confusion'}
              </Text>
            </View>
          ) : null}
        </View>

        {/* First message preview */}
        {preview ? (
          <Text style={styles.preview} numberOfLines={1}>"{preview}"</Text>
        ) : null}

        {tldr === undefined ? (
          <Text style={styles.tldrLoading}>Summarizing…</Text>
        ) : tldr ? (
          <Text style={styles.tldr} numberOfLines={2}>{tldr}</Text>
        ) : null}

        {messageCount > 0 && (
          <Text style={styles.msgCount}>{messageCount} messages</Text>
        )}
      </View>

      <Ionicons name="chevron-forward" size={18} color={colors.textLight} />
    </TouchableOpacity>
  );
}

function SectionHeader({ title, count }) {
  const sectionColors = {
    'Today': colors.primary,
    'This Week': '#5B94E0',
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

function ClearConfirmModal({ visible, count, onConfirm, onCancel, clearing }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.modalOverlay}>
        <View style={styles.confirmCard}>
          <View style={styles.confirmIconWrap}>
            <Ionicons name="trash-outline" size={28} color={colors.danger} />
          </View>
          <Text style={styles.confirmTitle}>Clear All History?</Text>
          <Text style={styles.confirmBody}>
            This will permanently delete all {count} conversation{count !== 1 ? 's' : ''}.{'\n'}This cannot be undone.
          </Text>
          <View style={styles.confirmActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onCancel} activeOpacity={0.8}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.confirmDeleteBtn}
              onPress={onConfirm}
              activeOpacity={0.8}
              disabled={clearing}
            >
              {clearing
                ? <ActivityIndicator size="small" color="#fff" />
                : <Text style={styles.confirmDeleteText}>Delete All</Text>
              }
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default function HistoryScreen({ navigation }) {
  const { patientId, selectPatient } = useApp();
  const [sections, setSections] = useState([]);
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState(patientId);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [showPatientPicker, setShowPatientPicker] = useState(false);
  const [tldrs, setTldrs] = useState({});
  const [totalCount, setTotalCount] = useState(0);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);
  const summaryAbortRef = useRef(0);

  const loadConversations = useCallback(async (pid = selectedPatientId) => {
    // Increment generation token so any in-flight summary callbacks from a
    // previous call know they are stale and must not update state.
    const generation = ++summaryAbortRef.current;
    try {
      setError(null);
      const data = await getConversations(pid);
      const convs = Array.isArray(data) ? data : data.conversations || [];
      setTotalCount(convs.length);
      setSections(groupBySections(convs));
      setTldrs({});
      convs.forEach((conv) => {
        const id = conv.id || conv._id;
        if (!id || !(conv.messages?.length > 0)) {
          if (summaryAbortRef.current === generation) {
            setTldrs(prev => ({ ...prev, [id]: null }));
          }
          return;
        }
        getConversationSummary(id)
          .then(res => {
            if (summaryAbortRef.current !== generation) return;
            setTldrs(prev => ({ ...prev, [id]: res.tldr || null }));
          })
          .catch(() => {
            if (summaryAbortRef.current !== generation) return;
            setTldrs(prev => ({ ...prev, [id]: null }));
          });
      });
    } catch (err) {
      setError('Could not load conversations. Check your connection.');
    }
  }, [selectedPatientId]);

  const loadPatients = useCallback(async () => {
    try {
      const me = await getMe();
      setPatients(Array.isArray(me.patients) ? me.patients : []);
    } catch {}
  }, []);

  useEffect(() => {
    async function init() {
      setLoading(true);
      await Promise.all([loadConversations(), loadPatients()]);
      setLoading(false);
    }
    init();
  }, [patientId]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadConversations();
    setRefreshing(false);
  };

  const handlePatientSelect = async (patient) => {
    const pid = patient.id || patient._id;
    setSelectedPatientId(pid);
    await selectPatient(pid, patient.name);
    setShowPatientPicker(false);
    setLoading(true);
    await loadConversations(pid);
    setLoading(false);
  };

  const handleConfirmClear = async () => {
    setClearing(true);
    try {
      await clearConversations(selectedPatientId);
      setSections([]);
      setTldrs({});
      setTotalCount(0);
      setShowClearConfirm(false);
    } catch {
      setShowClearConfirm(false);
    } finally {
      setClearing(false);
    }
  };

  const handleConversationPress = (conversation) => {
    navigation.navigate('HistoryDetail', {
      conversationId: conversation.id || conversation._id,
      date: formatTime(conversation.createdAt || conversation.startedAt),
    });
  };

  const selectedPatient = patients.find(p => (p.id || p._id) === selectedPatientId);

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
      <LinearGradient
        colors={colors.gradientHeader}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.hero}
      >
        <View style={styles.heroLeft}>
          <View style={styles.heroAvatar}>
            <Ionicons name="chatbubble-ellipses" size={20} color={colors.primaryDark} />
          </View>
          <View>
            <TouchableOpacity
              style={styles.patientChip}
              onPress={() => setShowPatientPicker(!showPatientPicker)}
              activeOpacity={0.8}
            >
              <Text style={styles.heroPatientName}>{selectedPatient?.name || selectedPatientId}</Text>
              <Ionicons name={showPatientPicker ? 'chevron-up' : 'chevron-down'} size={13} color="rgba(255,255,255,0.7)" />
            </TouchableOpacity>
            <Text style={styles.heroSub}>
              {totalCount > 0 ? `${totalCount} conversation${totalCount !== 1 ? 's' : ''}` : 'No conversations yet'}
            </Text>
          </View>
        </View>

        {totalCount > 0 && (
          <TouchableOpacity
            style={styles.clearBtn}
            onPress={() => setShowClearConfirm(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="trash-outline" size={14} color="rgba(255,255,255,0.9)" />
            <Text style={styles.clearBtnText}>Clear</Text>
          </TouchableOpacity>
        )}
      </LinearGradient>

      {/* Patient dropdown */}
      {showPatientPicker && patients.length > 0 && (
        <View style={styles.dropdown}>
          {patients.map((patient) => {
            const pid = patient.id || patient._id;
            const isSelected = pid === selectedPatientId;
            return (
              <TouchableOpacity
                key={pid}
                style={styles.dropdownItem}
                onPress={() => handlePatientSelect(patient)}
              >
                <View style={[styles.dropdownDot, isSelected && styles.dropdownDotActive]} />
                <Text style={[styles.dropdownText, isSelected && styles.dropdownTextActive]}>
                  {patient.name || pid}
                </Text>
                {isSelected && <Ionicons name="checkmark" size={16} color={colors.primary} />}
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {loading ? (
        <View style={styles.skeletonList}>
          {[1,2,3,4].map(i => <SkeletonConversationCard key={i} />)}
        </View>
      ) : error ? (
        <View style={styles.centered}>
          <Ionicons name="warning-outline" size={48} color={colors.amber} style={{ marginBottom: 12 }} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => loadConversations()}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item, index) => item.id || item._id || String(index)}
          renderItem={({ item }) => (
            <ConversationCard
              item={item}
              onPress={handleConversationPress}
              tldr={tldrs[item.id || item._id]}
            />
          )}
          renderSectionHeader={({ section }) => (
            <SectionHeader title={section.title} count={section.data.length} />
          )}
          contentContainerStyle={styles.listContent}
          stickySectionHeadersEnabled={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <LinearGradient colors={[colors.primaryLight, '#F4F7FC']} style={styles.emptyIconCircle}>
                <Ionicons name="chatbubble-ellipses-outline" size={40} color={colors.primary} />
              </LinearGradient>
              <Text style={styles.emptyTitle}>No conversations yet</Text>
              <Text style={styles.emptySubtext}>
                Conversations will appear here after the patient uses the voice assistant.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  // Hero header
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  heroLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  heroAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  patientChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  heroPatientName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 0.2,
  },
  heroSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
    fontWeight: '500',
    marginTop: 2,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  clearBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.9)',
  },

  // Dropdown
  dropdown: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 6,
    zIndex: 10,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    gap: 10,
  },
  dropdownDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
  },
  dropdownDotActive: { backgroundColor: colors.primary },
  dropdownText: {
    flex: 1,
    fontSize: 16,
    color: colors.text,
    fontWeight: '500',
  },
  dropdownTextActive: { color: colors.primary, fontWeight: '700' },

  // Section headers
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 8,
  },
  sectionLine: {
    width: 3,
    height: 14,
    borderRadius: 2,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  sectionBadge: {
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  sectionBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },

  // Cards
  listContent: {
    paddingHorizontal: 14,
    paddingBottom: 100,
    flexGrow: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 14,
    marginBottom: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  cardEmergency: {
    borderLeftColor: colors.danger,
    borderColor: '#FECACA',
    backgroundColor: '#FFF8F8',
    shadowColor: colors.danger,
    shadowOpacity: 0.1,
  },
  cardConfused: {
    borderLeftColor: colors.amber,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFDF5',
    shadowColor: colors.amber,
    shadowOpacity: 0.1,
  },
  cardIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardIconEmergency: { backgroundColor: '#FEE2E2' },
  cardIconConfused: { backgroundColor: '#FEF3C7' },
  cardBody: {
    flex: 1,
    gap: 4,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTime: {
    fontSize: 13,
    color: colors.textMuted,
    fontWeight: '600',
  },
  flagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
  },
  flagBadgeEmergency: { backgroundColor: '#FEE2E2' },
  flagBadgeConfused: { backgroundColor: '#FEF3C7' },
  flagText: { fontSize: 10, fontWeight: '700' },
  flagTextEmergency: { color: '#991B1B' },
  flagTextConfused: { color: '#92400E' },
  tldr: {
    fontSize: 13,
    color: colors.text,
    lineHeight: 19,
    fontStyle: 'italic',
  },
  tldrLoading: {
    fontSize: 12,
    color: colors.textLight,
    fontStyle: 'italic',
  },
  preview: {
    fontSize: 13,
    color: colors.text,
    fontStyle: 'italic',
    marginBottom: 2,
  },
  tldrEmpty: {
    fontSize: 12,
    color: colors.textLight,
  },
  skeletonList: {
    padding: 14,
    paddingTop: 8,
  },
  msgCount: {
    fontSize: 11,
    color: colors.primary,
    fontWeight: '600',
  },

  // States
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: colors.textMuted,
  },
  errorText: {
    fontSize: 17,
    color: colors.text,
    textAlign: 'center',
    lineHeight: 25,
    marginBottom: 20,
  },
  retryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 20,
    paddingHorizontal: 28,
    paddingVertical: 13,
  },
  retryText: {
    fontSize: 16,
    color: colors.white,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingTop: 80,
    paddingHorizontal: 40,
    gap: 16,
  },
  emptyIconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
  },
  emptySubtext: {
    fontSize: 15,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 22,
  },

  // Clear confirm modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10,20,40,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  confirmCard: {
    backgroundColor: colors.surface,
    borderRadius: 28,
    padding: 28,
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 16,
  },
  confirmIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  confirmTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
  },
  confirmBody: {
    fontSize: 15,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 22,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
    width: '100%',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  confirmDeleteBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: colors.danger,
    alignItems: 'center',
    shadowColor: colors.danger,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  confirmDeleteText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
  },
});
