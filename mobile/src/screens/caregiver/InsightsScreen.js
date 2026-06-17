import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { getAnalytics } from '../../services/api';
import { colors } from '../../constants/colors';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatDate(dateStr) {
  if (!dateStr) return 'Never';
  const d = new Date(dateStr);
  const diff = Date.now() - d.getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function generateInsights(analytics) {
  if (!analytics) return [];
  const { summary, usageByHour, stateDistribution, safety } = analytics;
  const insights = [];
  const total = (stateDistribution.normal || 0) + (stateDistribution.confused || 0) + (stateDistribution.emergency || 0);

  const peak = usageByHour.reduce((max, h) => (h.count > max.count ? h : max), { hour: 0, count: 0 });
  if (peak.count > 0) {
    const period =
      peak.hour >= 5 && peak.hour < 12 ? 'morning'
      : peak.hour >= 12 && peak.hour < 17 ? 'afternoon'
      : peak.hour >= 17 && peak.hour < 21 ? 'evening'
      : 'night';
    insights.push({ icon: 'time-outline', text: `Most active in the ${period} (around ${peak.hour}:00)`, color: colors.primary });
  }

  if (total > 5) {
    const distressRate = Math.round(((stateDistribution.confused || 0) + (stateDistribution.emergency || 0)) / total * 100);
    if (distressRate < 10) {
      insights.push({ icon: 'happy-outline', text: 'Mostly calm and oriented in conversations', color: colors.secondary });
    } else if (distressRate < 30) {
      insights.push({ icon: 'alert-circle-outline', text: `Mild distress in ${distressRate}% of messages — worth monitoring`, color: colors.amber });
    } else {
      insights.push({ icon: 'warning-outline', text: `Elevated distress in ${distressRate}% of messages — consider care review`, color: colors.danger });
    }
  }

  if (summary.activeDaysLast30 >= 20) {
    insights.push({ icon: 'star-outline', text: 'Excellent engagement — using the app almost daily', color: colors.secondary });
  } else if (summary.activeDaysLast30 >= 10) {
    insights.push({ icon: 'thumbs-up-outline', text: 'Good regular app engagement this month', color: colors.primary });
  } else if (summary.activeDaysLast30 > 0) {
    insights.push({ icon: 'information-circle-outline', text: 'Occasional use — encourage more regular check-ins', color: colors.amber });
  }

  if (safety.totalSosEvents === 0 && safety.totalBreaches === 0) {
    insights.push({ icon: 'shield-checkmark-outline', text: 'No safety incidents recorded', color: colors.secondary });
  } else if (safety.unresolvedSos > 0) {
    insights.push({ icon: 'alert-outline', text: `${safety.unresolvedSos} unresolved SOS alert${safety.unresolvedSos > 1 ? 's' : ''} need attention`, color: colors.danger });
  }

  if (summary.avgSessionDurationMinutes >= 5) {
    insights.push({ icon: 'chatbubbles-outline', text: `Meaningful sessions — ${summary.avgSessionDurationMinutes} min average`, color: colors.primary });
  }

  return insights.slice(0, 4);
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function MetricCard({ icon, value, label, color, suffix = '' }) {
  return (
    <View style={styles.metricCard}>
      <View style={[styles.metricIcon, { backgroundColor: `${color}18` }]}>
        <Ionicons name={icon} size={20} color={color} />
      </View>
      <Text style={[styles.metricValue, { color }]}>
        {value}
        {suffix ? <Text style={[styles.metricSuffix, { color }]}>{suffix}</Text> : null}
      </Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function BarChart({ data, height = 64, getBarColor }) {
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: height + 20 }}>
      {data.map((item, i) => {
        const barH = item.value > 0 ? Math.max((item.value / max) * height, 4) : 0;
        const barColor = getBarColor ? getBarColor(item) : colors.primary;
        return (
          <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
            <View style={{ width: '75%', height: barH, backgroundColor: barColor, borderRadius: 4 }} />
            <Text style={[styles.barLabel, item.highlight && styles.barLabelHighlight]}>{item.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

function StatePill({ color, label, count, pct }) {
  return (
    <View style={styles.statePill}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
        <Text style={styles.statePillLabel}>{label}</Text>
      </View>
      <Text style={[styles.statePillPct, { color }]}>{pct}%</Text>
      <Text style={styles.statePillCount}>{count} msgs</Text>
    </View>
  );
}

function WellbeingBar({ normal, confused, emergency }) {
  const total = normal + confused + emergency;
  if (total === 0) {
    return (
      <View style={styles.emptyState}>
        <Ionicons name="chatbubble-ellipses-outline" size={32} color={colors.textLight} />
        <Text style={styles.emptyText}>No conversation data yet</Text>
      </View>
    );
  }
  const nPct = Math.round(normal / total * 100);
  const cPct = Math.round(confused / total * 100);
  const ePct = 100 - nPct - cPct;

  return (
    <View>
      <View style={styles.wellbeingTrack}>
        <View style={{ flex: nPct, backgroundColor: colors.secondary, borderRadius: nPct === 100 ? 6 : 0, borderTopLeftRadius: 6, borderBottomLeftRadius: 6 }} />
        <View style={{ flex: cPct, backgroundColor: colors.amber }} />
        <View style={{ flex: Math.max(ePct, 0), backgroundColor: colors.danger, borderTopRightRadius: 6, borderBottomRightRadius: 6 }} />
      </View>
      <View style={styles.statePillRow}>
        <StatePill color={colors.secondary} label="Calm" count={normal} pct={nPct} />
        <StatePill color={colors.amber} label="Confused" count={confused} pct={cPct} />
        <StatePill color={colors.danger} label="Distressed" count={emergency} pct={ePct} />
      </View>
    </View>
  );
}

function SafetyCard({ icon, value, label, color, badge }) {
  return (
    <View style={[styles.safetyCard, badge && { borderColor: `${color}44` }]}>
      <Ionicons name={icon} size={26} color={value > 0 || badge ? color : colors.textLight} />
      <Text style={[styles.safetyValue, { color: value > 0 || badge ? color : colors.text }]}>
        {value}
      </Text>
      <Text style={styles.safetyLabel}>{label}</Text>
      {badge ? (
        <View style={[styles.safetyBadge, { backgroundColor: color }]}>
          <Text style={styles.safetyBadgeText}>{badge} open</Text>
        </View>
      ) : null}
    </View>
  );
}

// ─── Main screen ─────────────────────────────────────────────────────────────

export default function InsightsScreen() {
  const { patientId } = useApp();
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await getAnalytics(patientId);
      setAnalytics(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [patientId]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = () => { setRefreshing(true); load(true); };

  // Build chart data
  const hourBars = analytics ? (() => {
    const blocks = [
      { label: 'Night', hours: [22, 23, 0, 1, 2, 3, 4, 5] },
      { label: 'Morn.', hours: [6, 7, 8, 9, 10, 11] },
      { label: 'Aft.', hours: [12, 13, 14, 15, 16, 17] },
      { label: 'Eve.', hours: [18, 19, 20, 21] },
    ];
    const blockData = blocks.map(b => ({
      label: b.label,
      value: b.hours.reduce((s, h) => s + (analytics.usageByHour[h]?.count || 0), 0),
    }));
    const max = Math.max(...blockData.map(b => b.value));
    return blockData.map(b => ({ ...b, highlight: b.value === max && max > 0 }));
  })() : [];

  const dayBars = analytics
    ? analytics.usageByDayOfWeek.map((d, i) => ({
        value: d.count,
        label: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][i],
        highlight: false,
      }))
    : [];

  const trendBars = analytics
    ? analytics.stateOverTime.slice(-7).map(d => ({
        value: d.sessions,
        label: new Date(d.date).toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2),
        hasDistress: d.confused + d.emergency > 0,
      }))
    : [];

  const insights = generateInsights(analytics);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading insights…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={48} color={colors.danger} />
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      showsVerticalScrollIndicator={false}
    >
      {/* ── Summary Metrics ── */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Overview</Text>
        <View style={styles.metricsGrid}>
          <MetricCard
            icon="chatbubble-ellipses-outline"
            value={analytics?.summary.totalConversations ?? 0}
            label="Sessions"
            color={colors.primary}
          />
          <MetricCard
            icon="chatbox-outline"
            value={analytics?.summary.totalMessages ?? 0}
            label="Messages"
            color={colors.primaryMid}
          />
          <MetricCard
            icon="timer-outline"
            value={analytics?.summary.avgSessionDurationMinutes ?? 0}
            label="Avg. Duration"
            color={colors.secondary}
            suffix=" min"
          />
          <MetricCard
            icon="calendar-outline"
            value={analytics?.summary.activeDaysLast30 ?? 0}
            label="Active Days"
            color={colors.amber}
            suffix="/30"
          />
        </View>
      </View>

      {/* ── Emotional Wellbeing ── */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Emotional Wellbeing</Text>
        <View style={styles.card}>
          <WellbeingBar
            normal={analytics?.stateDistribution.normal ?? 0}
            confused={analytics?.stateDistribution.confused ?? 0}
            emergency={analytics?.stateDistribution.emergency ?? 0}
          />
        </View>
      </View>

      {/* ── Time of Day ── */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Time of Day Activity</Text>
        <View style={styles.card}>
          <BarChart
            data={hourBars}
            height={72}
            getBarColor={(item) => item.highlight ? colors.primary : `${colors.primary}40`}
          />
          <Text style={styles.chartNote}>Peak period highlighted</Text>
        </View>
      </View>

      {/* ── 7-Day Trend ── */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>7-Day Session Trend</Text>
        <View style={styles.card}>
          <BarChart
            data={trendBars}
            height={72}
            getBarColor={(item) => item.hasDistress ? colors.amber : colors.secondary}
          />
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.secondary }]} />
              <Text style={styles.legendText}>Normal day</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.amber }]} />
              <Text style={styles.legendText}>Confusion signals</Text>
            </View>
          </View>
        </View>
      </View>

      {/* ── Weekly Pattern ── */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Day of Week Pattern</Text>
        <View style={styles.card}>
          <BarChart
            data={dayBars}
            height={56}
            getBarColor={() => colors.primaryMid}
          />
        </View>
      </View>

      {/* ── Safety Summary ── */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Safety Summary</Text>
        <View style={styles.safetyRow}>
          <SafetyCard
            icon="alert-circle"
            value={analytics?.safety.totalSosEvents ?? 0}
            label="SOS Events"
            color={colors.danger}
            badge={analytics?.safety.unresolvedSos > 0 ? analytics.safety.unresolvedSos : null}
          />
          <SafetyCard
            icon="location"
            value={analytics?.safety.totalBreaches ?? 0}
            label="Zone Exits"
            color={colors.amber}
          />
          <View style={styles.safetyCard}>
            <Ionicons name="time-outline" size={26} color={colors.textMuted} />
            <Text style={[styles.safetyValue, { fontSize: 14, color: colors.text }]}>
              {formatDate(analytics?.safety.lastAlertDate)}
            </Text>
            <Text style={styles.safetyLabel}>Last Alert</Text>
          </View>
        </View>
      </View>

      {/* ── Key Insights ── */}
      {insights.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Key Insights</Text>
          <View style={styles.card}>
            {insights.map((insight, i) => (
              <React.Fragment key={i}>
                <View style={styles.insightItem}>
                  <View style={[styles.insightIcon, { backgroundColor: `${insight.color}18` }]}>
                    <Ionicons name={insight.icon} size={16} color={insight.color} />
                  </View>
                  <Text style={styles.insightText}>{insight.text}</Text>
                </View>
                {i < insights.length - 1 && <View style={styles.divider} />}
              </React.Fragment>
            ))}
          </View>
        </View>
      )}

      <View style={{ height: 100 }} />
    </ScrollView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 16,
    paddingTop: 12,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: colors.background,
  },
  loadingText: {
    color: colors.textMuted,
    fontSize: 15,
  },
  errorText: {
    color: colors.danger,
    fontSize: 15,
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 10,
    marginLeft: 2,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    shadowColor: colors.primaryDeep,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    alignItems: 'flex-start',
    shadowColor: colors.primaryDeep,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  metricIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  metricValue: {
    fontSize: 28,
    fontWeight: '800',
    lineHeight: 32,
    letterSpacing: -0.5,
  },
  metricSuffix: {
    fontSize: 14,
    fontWeight: '600',
  },
  metricLabel: {
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: '500',
    marginTop: 3,
  },
  wellbeingTrack: {
    height: 12,
    borderRadius: 6,
    flexDirection: 'row',
    overflow: 'hidden',
    marginBottom: 16,
  },
  statePillRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statePill: {
    alignItems: 'center',
    flex: 1,
  },
  statePillLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text,
  },
  statePillPct: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  statePillCount: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 1,
  },
  barLabel: {
    fontSize: 10,
    color: colors.textLight,
    marginTop: 4,
    fontWeight: '400',
  },
  barLabelHighlight: {
    color: colors.primary,
    fontWeight: '700',
  },
  chartNote: {
    fontSize: 11,
    color: colors.textLight,
    textAlign: 'center',
    marginTop: 6,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    marginTop: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    color: colors.textMuted,
  },
  safetyRow: {
    flexDirection: 'row',
    gap: 10,
  },
  safetyCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.primaryDeep,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  safetyValue: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  safetyLabel: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '500',
    textAlign: 'center',
  },
  safetyBadge: {
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 2,
  },
  safetyBadgeText: {
    fontSize: 10,
    color: '#fff',
    fontWeight: '700',
  },
  insightItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  insightIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  insightText: {
    flex: 1,
    fontSize: 14,
    color: colors.text,
    lineHeight: 20,
    fontWeight: '500',
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderLight,
    marginVertical: 8,
    marginHorizontal: -4,
  },
  emptyState: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
  },
});
