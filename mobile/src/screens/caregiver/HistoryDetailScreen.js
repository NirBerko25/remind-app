import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../constants/colors';
import { getConversationDetail, getConversationSummary } from '../../services/api';
import ConversationBubble from '../../components/ConversationBubble';

const EMERGENCY_KEYWORDS = ['emergency', 'help', 'hurt', 'pain', 'fell', 'danger', 'please help'];
const CONFUSED_KEYWORDS = ['lost', 'scared', "don't know", 'dont know', 'where am i', 'confused', 'frightened', 'afraid', 'alone', "can't remember", 'cant remember'];

function detectMessageState(text) {
  if (!text) return null;
  const lower = text.toLowerCase();
  if (EMERGENCY_KEYWORDS.some(k => lower.includes(k))) return 'emergency';
  if (CONFUSED_KEYWORDS.some(k => lower.includes(k))) return 'confused';
  return null;
}

function toMs(value) {
  const n = Number(value);
  return n < 1e12 ? n * 1000 : n;
}

function formatTimestamp(value) {
  if (!value) return '';
  return new Date(toMs(value)).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatDateLabel(value) {
  if (!value) return '';
  const date = new Date(toMs(value));
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(todayStart - 86400000);

  if (date >= todayStart) return 'Today';
  if (date >= yesterday) return 'Yesterday';
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}

function getDateKey(value) {
  if (!value) return '';
  const d = new Date(toMs(value));
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

// Insert date-divider items between messages from different days
function buildRenderList(messages) {
  const items = [];
  let lastKey = null;
  messages.forEach((msg, i) => {
    const ts = msg.timestamp || msg.createdAt;
    const key = getDateKey(ts);
    if (key && key !== lastKey) {
      items.push({ _type: 'divider', label: formatDateLabel(ts), id: `divider-${key}` });
      lastKey = key;
    }
    items.push({ ...msg, _type: 'message', _index: i });
  });
  return items;
}

function DateDivider({ label }) {
  return (
    <View style={styles.divider}>
      <View style={styles.dividerLine} />
      <Text style={styles.dividerLabel}>{label}</Text>
      <View style={styles.dividerLine} />
    </View>
  );
}

export default function HistoryDetailScreen({ route, navigation }) {
  const { conversationId, date } = route.params;
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const flatListRef = useRef(null);

  useEffect(() => {
    navigation.setOptions({ title: date || 'Conversation', headerBackTitle: 'Back' });
    loadDetail();
  }, [conversationId]);

  const loadDetail = async () => {
    try {
      setError(null);
      setLoading(true);
      const data = await getConversationDetail(conversationId);
      const msgs = data.messages || data || [];
      setMessages(Array.isArray(msgs) ? msgs : []);

      // Only fetch summary if the main detail request succeeded
      setSummaryLoading(true);
      try {
        const sumData = await getConversationSummary(conversationId);
        setSummary(sumData.summary || sumData.tldr || null);
      } catch (_) {
        setSummary(null);
      } finally {
        setSummaryLoading(false);
      }
    } catch (err) {
      setError('Could not load this conversation. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const renderList = buildRenderList(messages);

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading conversation…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Ionicons name="warning-outline" size={48} color={colors.amber} style={{ marginBottom: 12 }} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={loadDetail}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        ref={flatListRef}
        data={renderList}
        keyExtractor={(item) => item.id || item._id || String(item._index ?? item.label)}
        renderItem={({ item }) => {
          if (item._type === 'divider') {
            return <DateDivider label={item.label} />;
          }
          const sender =
            item.sender === 'assistant' || item.role === 'assistant' || item.sender === 'ai'
              ? 'ai' : 'user';
          const text = item.text || item.content || item.message || '';
          const timestamp = formatTimestamp(item.timestamp || item.createdAt);
          const flagged = sender === 'user' ? detectMessageState(text) : null;
          return (
            <ConversationBubble text={text} sender={sender} timestamp={timestamp} large={false} flagged={flagged} />
          );
        }}
        contentContainerStyle={styles.listContent}
        onLayout={() => flatListRef.current?.scrollToEnd({ animated: false })}
        ListHeaderComponent={
          <View style={styles.summaryCard}>
            <LinearGradient
              colors={['#1E4FA8', '#3A7BD5']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={styles.summaryHeader}
            >
              <Ionicons name="sparkles" size={14} color="rgba(255,255,255,0.9)" />
              <Text style={styles.summaryTitle}>AI Summary</Text>
            </LinearGradient>
            <View style={styles.summaryBody}>
              {summaryLoading ? (
                <View style={styles.summaryLoading}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={styles.summaryLoadingText}>Generating summary…</Text>
                </View>
              ) : summary ? (
                <Text style={styles.summaryText}>{summary}</Text>
              ) : (
                <Text style={styles.summaryEmpty}>No summary available.</Text>
              )}
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <LinearGradient colors={[colors.primaryLight, '#F4F7FC']} style={styles.emptyIconCircle}>
              <Ionicons name="chatbubble-ellipses-outline" size={36} color={colors.primary} />
            </LinearGradient>
            <Text style={styles.emptyText}>No messages in this conversation.</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  loadingText: { marginTop: 12, fontSize: 16, color: colors.textMuted },
  errorText: { fontSize: 17, color: colors.text, textAlign: 'center', lineHeight: 26, marginBottom: 20 },
  retryButton: { backgroundColor: colors.primary, borderRadius: 20, paddingHorizontal: 28, paddingVertical: 14 },
  retryText: { fontSize: 16, color: colors.white, fontWeight: '600' },

  listContent: { padding: 12, paddingBottom: 32, flexGrow: 1 },

  // Date divider
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 14,
    paddingHorizontal: 4,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.borderLight,
  },
  dividerLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    backgroundColor: colors.background,
    paddingHorizontal: 8,
  },

  // Summary card
  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  summaryTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#fff',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  summaryBody: { padding: 16 },
  summaryText: { fontSize: 15, color: colors.text, lineHeight: 23 },
  summaryEmpty: { fontSize: 14, color: colors.textMuted, fontStyle: 'italic' },
  summaryLoading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  summaryLoadingText: { fontSize: 14, color: colors.textMuted, fontStyle: 'italic' },

  // Empty state
  emptyContainer: { alignItems: 'center', paddingTop: 60, gap: 14 },
  emptyIconCircle: {
    width: 80, height: 80, borderRadius: 40,
    alignItems: 'center', justifyContent: 'center',
  },
  emptyText: { fontSize: 16, color: colors.textMuted, textAlign: 'center' },
});
