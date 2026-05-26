import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet } from 'react-native';

function SkeletonBox({ style }) {
  const opacity = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: false }),
        Animated.timing(opacity, { toValue: 0.4, duration: 700, useNativeDriver: false }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, []);

  return <Animated.View style={[styles.box, style, { opacity }]} />;
}

export function SkeletonConversationCard() {
  return (
    <View style={styles.card}>
      <SkeletonBox style={styles.icon} />
      <View style={styles.lines}>
        <SkeletonBox style={[styles.line, { width: '45%' }]} />
        <SkeletonBox style={[styles.line, { width: '80%', marginTop: 8 }]} />
        <SkeletonBox style={[styles.line, { width: '30%', marginTop: 6 }]} />
      </View>
    </View>
  );
}

export function SkeletonAlertCard() {
  return (
    <View style={styles.alertCard}>
      <View style={styles.alertLeft}>
        <SkeletonBox style={styles.icon} />
        <SkeletonBox style={[styles.line, { width: 40, marginTop: 6 }]} />
      </View>
      <View style={styles.lines}>
        <SkeletonBox style={[styles.line, { width: '55%' }]} />
        <SkeletonBox style={[styles.line, { width: '35%', marginTop: 8 }]} />
        <SkeletonBox style={[styles.line, { width: '70%', marginTop: 8 }]} />
        <SkeletonBox style={[styles.line, { width: '40%', height: 30, marginTop: 12, borderRadius: 15 }]} />
      </View>
    </View>
  );
}

export function SkeletonProfileField() {
  return (
    <View style={styles.field}>
      <SkeletonBox style={[styles.line, { width: '25%', height: 10, marginBottom: 8 }]} />
      <SkeletonBox style={[styles.line, { width: '70%', height: 18 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: '#D0DCF0',
    borderRadius: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#EBF1FA',
    borderLeftWidth: 3,
    borderLeftColor: '#D0DCF0',
  },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EBF1FA',
    borderLeftWidth: 4,
    borderLeftColor: '#D0DCF0',
  },
  alertLeft: {
    width: 56,
    alignItems: 'center',
    gap: 6,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  lines: {
    flex: 1,
  },
  line: {
    height: 13,
    borderRadius: 6,
  },
  field: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
});
