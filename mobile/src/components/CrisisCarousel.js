import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Animated,
  Dimensions,
  TouchableOpacity,
  StatusBar,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { API_BASE_URL } from '../constants/config';

const SERVER_URL = API_BASE_URL.replace(/\/api$/, '');
const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const AUTO_ADVANCE_MS = 6000;

function resolveImageUrl(imageUrl) {
  if (!imageUrl) return null;
  if (imageUrl.startsWith('http')) return imageUrl;
  return `${SERVER_URL}${imageUrl}`;
}

export default function CrisisCarousel({ photos = [], onDismiss }) {
  const [index, setIndex] = useState(0);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const timerRef = useRef(null);

  const advance = (nextIndex) => {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 600,
      useNativeDriver: true,
    }).start(() => {
      setIndex(nextIndex);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }).start();
    });
  };

  useEffect(() => {
    if (photos.length <= 1) return;
    timerRef.current = setInterval(() => {
      setIndex((prev) => {
        const next = (prev + 1) % photos.length;
        advance(next);
        return prev; // actual state update inside advance → setIndex
      });
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(timerRef.current);
  }, [photos.length]);

  const goTo = (nextIndex) => {
    clearInterval(timerRef.current);
    advance(nextIndex);
    if (photos.length > 1) {
      timerRef.current = setInterval(() => {
        setIndex((prev) => {
          const next = (prev + 1) % photos.length;
          advance(next);
          return prev;
        });
      }, AUTO_ADVANCE_MS);
    }
  };

  if (!photos.length) {
    return (
      <View style={styles.emptyContainer}>
        <LinearGradient colors={['#1C2B3A', '#0A1628']} style={StyleSheet.absoluteFillObject} />
        <Ionicons name="heart" size={64} color="rgba(255,255,255,0.3)" />
        <Text style={styles.emptyTitle}>You are loved</Text>
        <Text style={styles.emptySubtitle}>Help is on the way. Stay calm.</Text>
        <TouchableOpacity style={styles.dismissBtn} onPress={onDismiss}>
          <Text style={styles.dismissBtnText}>I'm okay</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const photo = photos[index];
  const imageUri = resolveImageUrl(photo?.imageUrl);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* Background image */}
      <Animated.View style={[StyleSheet.absoluteFillObject, { opacity: fadeAnim }]}>
        {imageUri ? (
          <Image
            source={{ uri: imageUri }}
            style={styles.bgImage}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.bgImage, { backgroundColor: '#1C2B3A' }]} />
        )}
      </Animated.View>

      {/* Dark gradient overlay — stronger at top and bottom */}
      <LinearGradient
        colors={['rgba(0,0,0,0.55)', 'transparent', 'rgba(0,0,0,0.85)']}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Dismiss button */}
      <TouchableOpacity style={styles.closeBtn} onPress={onDismiss} activeOpacity={0.8}>
        <Ionicons name="close" size={22} color="rgba(255,255,255,0.9)" />
      </TouchableOpacity>

      {/* Dot indicators */}
      {photos.length > 1 && (
        <View style={styles.dots}>
          {photos.map((_, i) => (
            <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      )}

      {/* Caption area */}
      <Animated.View style={[styles.captionArea, { opacity: fadeAnim }]}>
        {photo?.description ? (
          <Text style={styles.captionText}>{photo.description}</Text>
        ) : null}
        {photo?.contextKeywords?.length > 0 && (
          <View style={styles.keywordRow}>
            {photo.contextKeywords.map((kw, i) => (
              <View key={i} style={styles.keyword}>
                <Text style={styles.keywordText}>{kw}</Text>
              </View>
            ))}
          </View>
        )}
      </Animated.View>

      {/* Prev / Next taps */}
      {photos.length > 1 && (
        <>
          <TouchableOpacity
            style={styles.prevArea}
            onPress={() => goTo((index - 1 + photos.length) % photos.length)}
            activeOpacity={1}
          />
          <TouchableOpacity
            style={styles.nextArea}
            onPress={() => goTo((index + 1) % photos.length)}
            activeOpacity={1}
          />
        </>
      )}

      {/* Calming footer */}
      <View style={styles.calming}>
        <Ionicons name="heart" size={16} color="rgba(255,255,255,0.5)" />
        <Text style={styles.calmingText}>You are safe. Help is coming.</Text>
        <Ionicons name="heart" size={16} color="rgba(255,255,255,0.5)" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A1628' },

  bgImage: {
    width: SCREEN_W,
    height: SCREEN_H,
  },

  closeBtn: {
    position: 'absolute',
    top: 52,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },

  dots: {
    position: 'absolute',
    top: 62,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 8,
    zIndex: 10,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  dotActive: {
    backgroundColor: '#fff',
    width: 20,
  },

  captionArea: {
    position: 'absolute',
    bottom: 80,
    left: 24,
    right: 24,
    alignItems: 'center',
  },
  captionText: {
    fontSize: 32,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
    lineHeight: 42,
    letterSpacing: 0.3,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
    marginBottom: 14,
  },
  keywordRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  keyword: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  keywordText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 14,
    fontWeight: '600',
  },

  prevArea: { position: 'absolute', left: 0, top: 0, bottom: 0, width: SCREEN_W * 0.35 },
  nextArea: { position: 'absolute', right: 0, top: 0, bottom: 0, width: SCREEN_W * 0.35 },

  calming: {
    position: 'absolute',
    bottom: 28,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  calmingText: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 14,
    fontWeight: '500',
    letterSpacing: 0.5,
  },

  // Empty state
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 40,
  },
  emptyTitle: {
    fontSize: 36,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 20,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    lineHeight: 30,
  },
  dismissBtn: {
    marginTop: 32,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 40,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  dismissBtnText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
  },
});
