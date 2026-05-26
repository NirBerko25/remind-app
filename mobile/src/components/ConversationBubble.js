import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../constants/colors';

export default function ConversationBubble({ text, sender, timestamp, large = false, flagged = null }) {
  const isUser = sender === 'user';
  const isEmergency = flagged === 'emergency';
  const isConfused = flagged === 'confused';
  const isFlagged = isEmergency || isConfused;

  return (
    <View style={[styles.wrapper, isUser ? styles.wrapperUser : styles.wrapperAI]}>
      {!isUser && (
        <View style={styles.avatarAI}>
          <Ionicons name="sparkles" size={13} color={colors.primary} />
        </View>
      )}
      <View style={styles.bubbleColumn}>
        {isFlagged && (
          <View style={[styles.flagBadge, isEmergency ? styles.flagBadgeEmergency : styles.flagBadgeConfused]}>
            <Ionicons
              name={isEmergency ? 'warning-outline' : 'help-circle-outline'}
              size={11}
              color={isEmergency ? '#991B1B' : '#92400E'}
            />
            <Text style={[styles.flagBadgeText, isEmergency ? styles.flagBadgeTextEmergency : styles.flagBadgeTextConfused]}>
              {isEmergency ? 'Distress detected' : 'Confusion detected'}
            </Text>
          </View>
        )}

        {isEmergency ? (
          <LinearGradient
            colors={['#DC2626', '#EF4444']}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={[styles.bubble, styles.bubbleUser, large && styles.bubbleLarge]}
          >
            <Text style={[styles.text, styles.textWhite, large && styles.textLarge]}>{text}</Text>
          </LinearGradient>
        ) : isConfused ? (
          <LinearGradient
            colors={['#D97706', '#F59E0B']}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={[styles.bubble, styles.bubbleUser, large && styles.bubbleLarge]}
          >
            <Text style={[styles.text, styles.textWhite, large && styles.textLarge]}>{text}</Text>
          </LinearGradient>
        ) : isUser ? (
          <LinearGradient
            colors={['#3A7BD5', '#6699E8']}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
            style={[styles.bubble, styles.bubbleUser, large && styles.bubbleLarge]}
          >
            <Text style={[styles.text, styles.textWhite, large && styles.textLarge]}>{text}</Text>
          </LinearGradient>
        ) : (
          <View style={[styles.bubble, styles.bubbleAI, large && styles.bubbleLarge]}>
            <Text style={[styles.text, styles.textAI, large && styles.textLarge]}>{text}</Text>
          </View>
        )}

        {timestamp ? (
          <Text style={[styles.timestamp, isUser ? styles.timestampRight : styles.timestampLeft]}>
            {timestamp}
          </Text>
        ) : null}
      </View>
      {isUser && (
        <View style={[
          styles.avatarUser,
          isEmergency && styles.avatarEmergency,
          isConfused && styles.avatarConfused,
        ]}>
          <Text style={styles.avatarUserText}>Me</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginVertical: 4,
    paddingHorizontal: 8,
  },
  wrapperUser: { justifyContent: 'flex-end' },
  wrapperAI: { justifyContent: 'flex-start' },

  bubbleColumn: {
    maxWidth: '72%',
    flexShrink: 1,
  },

  bubble: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleLarge: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderRadius: 22,
  },
  bubbleUser: {
    borderBottomRightRadius: 4,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  bubbleAI: {
    backgroundColor: colors.surface,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },

  text: {
    fontSize: 15,
    lineHeight: 22,
  },
  textLarge: {
    fontSize: 22,
    lineHeight: 32,
  },
  textWhite: {
    color: '#fff',
    fontWeight: '500',
  },
  textAI: {
    color: colors.text,
  },

  timestamp: {
    fontSize: 11,
    color: colors.textLight,
    marginTop: 4,
  },
  timestampRight: {
    textAlign: 'right',
    marginRight: 4,
  },
  timestampLeft: {
    textAlign: 'left',
    marginLeft: 4,
  },

  // Avatars
  avatarAI: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
    marginRight: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarUser: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
    marginLeft: 6,
  },
  avatarEmergency: { backgroundColor: '#DC2626' },
  avatarConfused: { backgroundColor: '#D97706' },
  avatarUserText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 0.3,
  },

  // Flag badges
  flagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 4,
  },
  flagBadgeEmergency: { backgroundColor: '#FEE2E2' },
  flagBadgeConfused: { backgroundColor: '#FEF3C7' },
  flagBadgeText: { fontSize: 11, fontWeight: '700' },
  flagBadgeTextEmergency: { color: '#991B1B' },
  flagBadgeTextConfused: { color: '#92400E' },
});
