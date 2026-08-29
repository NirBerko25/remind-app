import React, { useEffect, useRef, useState } from 'react';
import { View, Animated, Easing, StyleSheet, Platform } from 'react-native';
import { colors } from '../constants/colors';

// Deep, rich iris colors — large dark iris is the "button eye" cuteness key
const STATE_CONFIG = {
  idle:       { iris: '#1B3D7A',   squintY: 1,    glowColor: colors.primary   },
  listening:  { iris: '#0D5048',   squintY: 0.88, glowColor: '#52D4C0'        },
  processing: { iris: '#3D1F6E',   squintY: 0.42, glowColor: '#9B72E8'        },
  speaking:   { iris: '#0D5030',   squintY: 0.94, glowColor: colors.secondary },
};

// ── Eye ───────────────────────────────────────────────────────────────────────

function Eye({ scaleY, glowOpacity, glowColor, irisColor, irisScale, pupilX, pupilY, eyeSize, irisSize, pupilSize }) {
  const glowSize = eyeSize + 16;
  const lashTop  = (glowSize - eyeSize) / 2 - 2;

  return (
    <View style={{ width: glowSize, height: glowSize, alignItems: 'center', justifyContent: 'center' }}>
      {/* Soft glow halo */}
      <Animated.View style={{
        position: 'absolute', width: glowSize, height: glowSize,
        borderRadius: glowSize / 2, backgroundColor: glowColor, opacity: glowOpacity,
      }} />

      {/* Eyeball */}
      <Animated.View style={{
        width: eyeSize, height: eyeSize, borderRadius: eyeSize / 2,
        backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: '#DDE8F6',
        alignItems: 'center', justifyContent: 'center', transform: [{ scaleY }],
        shadowColor: '#1C2B3A', shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.14, shadowRadius: 8, elevation: 5,
        overflow: 'hidden',
      }}>
        {/* Subtle eyelid blush at top */}
        <View style={{
          position: 'absolute', top: 0, width: eyeSize, height: eyeSize * 0.35,
          borderTopLeftRadius: eyeSize / 2, borderTopRightRadius: eyeSize / 2,
          backgroundColor: 'rgba(255, 150, 140, 0.09)',
        }} />

        {/* Large dark iris — fills most of the eye */}
        <Animated.View style={{
          width: irisSize, height: irisSize, borderRadius: irisSize / 2,
          backgroundColor: irisColor,
          borderWidth: 1, borderColor: 'rgba(0,0,0,0.25)',
          transform: [{ scale: irisScale }],
          alignItems: 'center', justifyContent: 'center',
        }}>
          {/* Inner iris shine arc */}
          <View style={{
            position: 'absolute',
            width: irisSize * 0.58, height: irisSize * 0.28,
            borderRadius: irisSize * 0.28,
            backgroundColor: 'rgba(255,255,255,0.18)',
            top: irisSize * 0.08,
          }} />

          {/* Pupil */}
          <Animated.View style={{
            width: pupilSize, height: pupilSize, borderRadius: pupilSize / 2,
            backgroundColor: '#060C18',
            transform: [{ translateX: pupilX }, { translateY: pupilY }],
          }}>
            {/* Large bright sparkle — the key cute detail */}
            <View style={{
              position: 'absolute',
              width: pupilSize * 0.48, height: pupilSize * 0.48,
              borderRadius: pupilSize * 0.24,
              backgroundColor: 'rgba(255,255,255,0.96)',
              top: pupilSize * 0.08, left: pupilSize * 0.08,
            }} />
            {/* Tiny second sparkle */}
            <View style={{
              position: 'absolute',
              width: pupilSize * 0.20, height: pupilSize * 0.20,
              borderRadius: pupilSize * 0.10,
              backgroundColor: 'rgba(255,255,255,0.70)',
              bottom: pupilSize * 0.16, right: pupilSize * 0.12,
            }} />
          </Animated.View>
        </Animated.View>
      </Animated.View>

      {/* Upper eyelash arc */}
      <View pointerEvents="none" style={{
        position: 'absolute', top: lashTop,
        width: eyeSize + 4, height: (eyeSize + 4) * 0.50,
        borderTopLeftRadius: eyeSize + 4, borderTopRightRadius: eyeSize + 4,
        borderTopWidth: eyeSize > 30 ? 3 : 2,
        borderLeftWidth: 0, borderRightWidth: 0, borderBottomWidth: 0,
        borderColor: '#100800',
      }} />
    </View>
  );
}

// ── Eyebrow — thin, friendly outward tilt ─────────────────────────────────────

function Eyebrow({ W, H, browsY, tiltAnim }) {
  const rotateStr = tiltAnim.interpolate({ inputRange: [-20, 20], outputRange: ['-20deg', '20deg'] });
  return (
    <Animated.View style={{
      width: W, height: H,
      borderTopLeftRadius: W, borderTopRightRadius: W,
      borderTopWidth: 2, borderLeftWidth: 0, borderRightWidth: 0, borderBottomWidth: 0,
      borderColor: '#2C1810',
      transform: [{ translateY: browsY }, { rotate: rotateStr }],
    }} />
  );
}

// ── Mouth — simple gentle arc like the reference ──────────────────────────────

function Mouth({ state, mini, isAnnoyed }) {
  const baseW = mini ? 12 : 28;
  const baseH = mini ? 6  : 12;
  const bw    = mini ? 2  : 2.5;

  if (state === 'processing') {
    return (
      <View style={{
        width: baseW * 0.55, height: bw, borderRadius: bw,
        backgroundColor: '#9B72E8', marginTop: mini ? 4 : 9,
      }} />
    );
  }

  if (isAnnoyed && state === 'idle') {
    const fw = baseW * 0.80;
    const fh = baseH * 0.80;
    return (
      <View style={{
        width: fw, height: fh, borderRadius: fw / 2, borderWidth: bw,
        borderBottomColor: 'transparent',
        borderLeftColor: '#B85C38', borderRightColor: '#B85C38', borderTopColor: '#B85C38',
        marginTop: mini ? 5 : 11,
      }} />
    );
  }

  const c = state === 'speaking' ? colors.secondary : state === 'listening' ? '#52D4C0' : colors.primary;
  const W = state === 'speaking' ? baseW * 1.18 : baseW;
  const H = state === 'speaking' ? baseH * 1.18 : baseH;

  return (
    <View style={{
      width: W, height: H, borderRadius: W / 2, borderWidth: bw,
      borderTopColor: 'transparent', borderLeftColor: c, borderRightColor: c, borderBottomColor: c,
      marginTop: mini ? 3 : 8,
    }} />
  );
}

// ── StarSparkle (speaking state) ──────────────────────────────────────────────

function StarSparkle({ size, opacity, style }) {
  return (
    <Animated.View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center', opacity }, style]}>
      <View style={{ position: 'absolute', width: size, height: size * 0.28, borderRadius: 2, backgroundColor: '#FFD84D' }} />
      <View style={{ position: 'absolute', width: size * 0.28, height: size, borderRadius: 2, backgroundColor: '#FFD84D' }} />
      <View style={{ position: 'absolute', width: size * 0.82, height: size * 0.20, borderRadius: 2, backgroundColor: '#FFD84D', transform: [{ rotate: '45deg' }] }} />
      <View style={{ position: 'absolute', width: size * 0.82, height: size * 0.20, borderRadius: 2, backgroundColor: '#FFD84D', transform: [{ rotate: '-45deg' }] }} />
    </Animated.View>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

export default function AIFace({ micState = 'idle', mini = false }) {
  const EYE_SIZE   = mini ? 24 : 50;   // bigger eyes
  const IRIS_SIZE  = mini ? 18 : 38;   // large iris = button-eye cuteness
  const PUPIL_SIZE = mini ? 7  : 13;
  const MAX_PUPIL  = mini ? 3  : 6;
  const BROW_W     = mini ? 10 : 20;
  const BROW_H     = mini ? 3  : 6;
  const CHEEK_W    = mini ? 12 : 24;
  const CHEEK_H    = mini ? 6  : 11;

  const [isAnnoyed, setIsAnnoyed] = useState(false);

  const leftScaleY      = useRef(new Animated.Value(1)).current;
  const rightScaleY     = useRef(new Animated.Value(1)).current;
  const irisScale       = useRef(new Animated.Value(1)).current;
  const pupilX          = useRef(new Animated.Value(0)).current;
  const pupilY          = useRef(new Animated.Value(0)).current;
  const glowOpacity     = useRef(new Animated.Value(0)).current;
  const cheekOpacity    = useRef(new Animated.Value(0.18)).current;
  const browsY          = useRef(new Animated.Value(0)).current;
  const bounceY         = useRef(new Animated.Value(0)).current;
  const sparkleOp1      = useRef(new Animated.Value(0)).current;
  const sparkleOp2      = useRef(new Animated.Value(0)).current;
  const sparkleOp3      = useRef(new Animated.Value(0)).current;
  const leftBrowTilt    = useRef(new Animated.Value(-7)).current;
  const rightBrowTilt   = useRef(new Animated.Value(7)).current;

  const loopRef         = useRef(null);
  const blinkRef        = useRef(null);
  const driftRef        = useRef(null);
  const blinkGenRef     = useRef(0);
  const driftGenRef     = useRef(0);
  const faceRef         = useRef(null);
  const faceCenterRef   = useRef({ x: 0, y: 0 });
  const trackingRef     = useRef(true);
  const isAnnoyedRef    = useRef(false);
  const annoyedCoolRef  = useRef(null);
  const lastMouseRef    = useRef({ x: 0, y: 0, t: 0 });
  const fastStartRef    = useRef(null);
  const micStateRef     = useRef(micState);
  const setIsAnnoyedFn  = useRef(setIsAnnoyed);

  useEffect(() => { micStateRef.current = micState; }, [micState]);
  useEffect(() => { setIsAnnoyedFn.current = setIsAnnoyed; }, []);

  const VELOCITY_THRESHOLD = 1.1; // px/ms — fast swipe
  const RELEASE_DELAY_MS   = 1800;

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const handler = (e) => {
      const now = Date.now();
      const last = lastMouseRef.current;
      const dist = Math.sqrt((e.pageX - last.x) ** 2 + (e.pageY - last.y) ** 2);
      const dt   = Math.max(now - last.t, 1);
      const vel  = dist / dt;
      lastMouseRef.current = { x: e.pageX, y: e.pageY, t: now };

      // Pupil tracking when not annoyed and idle
      if (trackingRef.current && !isAnnoyedRef.current) {
        const { x: cx, y: cy } = faceCenterRef.current;
        if (cx && cy) {
          const tx = Math.max(-MAX_PUPIL, Math.min(MAX_PUPIL, ((e.pageX - cx) / 80) * MAX_PUPIL));
          const ty = Math.max(-MAX_PUPIL, Math.min(MAX_PUPIL, ((e.pageY - cy) / 80) * MAX_PUPIL));
          Animated.parallel([
            Animated.spring(pupilX, { toValue: tx, useNativeDriver: true, tension: 120, friction: 10 }),
            Animated.spring(pupilY, { toValue: ty, useNativeDriver: true, tension: 120, friction: 10 }),
          ]).start();
        }
      }

      // Annoyance: requires 5 continuous seconds of fast shaking (idle only)
      if (micStateRef.current === 'idle') {
        if (vel > VELOCITY_THRESHOLD) {
          clearTimeout(annoyedCoolRef.current);
          annoyedCoolRef.current = null;

          if (fastStartRef.current === null) fastStartRef.current = now;

          if (now - fastStartRef.current >= 5000 && !isAnnoyedRef.current) {
            isAnnoyedRef.current = true;
            setIsAnnoyedFn.current(true);
            Animated.parallel([
              Animated.spring(leftBrowTilt,  { toValue: 13,   useNativeDriver: true, tension: 180, friction: 7 }),
              Animated.spring(rightBrowTilt, { toValue: -13,  useNativeDriver: true, tension: 180, friction: 7 }),
              Animated.spring(browsY,        { toValue: 6,    useNativeDriver: true, tension: 180, friction: 7 }),
              Animated.spring(leftScaleY,    { toValue: 0.72, useNativeDriver: true, tension: 180, friction: 7 }),
              Animated.spring(rightScaleY,   { toValue: 0.72, useNativeDriver: true, tension: 180, friction: 7 }),
              Animated.spring(cheekOpacity,  { toValue: 0.32, useNativeDriver: true, tension: 120, friction: 8 }),
              Animated.spring(pupilX,        { toValue: 0,    useNativeDriver: true, tension: 140, friction: 10 }),
              Animated.spring(pupilY,        { toValue: 0,    useNativeDriver: true, tension: 140, friction: 10 }),
            ]).start();
          }
        } else {
          // Movement slowed — reset the sustain counter
          fastStartRef.current = null;

          // Schedule release if currently annoyed and no release already pending
          if (isAnnoyedRef.current && !annoyedCoolRef.current) {
            annoyedCoolRef.current = setTimeout(() => {
              annoyedCoolRef.current = null;
              isAnnoyedRef.current = false;
              setIsAnnoyedFn.current(false);
              Animated.parallel([
                Animated.spring(leftBrowTilt,  { toValue: -7,   useNativeDriver: true, tension: 80, friction: 12 }),
                Animated.spring(rightBrowTilt, { toValue: 7,    useNativeDriver: true, tension: 80, friction: 12 }),
                Animated.spring(browsY,        { toValue: 0,    useNativeDriver: true, tension: 80, friction: 12 }),
                Animated.spring(leftScaleY,    { toValue: 1,    useNativeDriver: true, tension: 80, friction: 12 }),
                Animated.spring(rightScaleY,   { toValue: 1,    useNativeDriver: true, tension: 80, friction: 12 }),
                Animated.spring(cheekOpacity,  { toValue: 0.18, useNativeDriver: true, tension: 80, friction: 12 }),
              ]).start();
            }, RELEASE_DELAY_MS);
          }
        }
      }
    };
    window.addEventListener('mousemove', handler);
    return () => {
      window.removeEventListener('mousemove', handler);
      clearTimeout(annoyedCoolRef.current);
    };
  }, []);

  const stopAll = () => {
    blinkGenRef.current += 1;
    driftGenRef.current += 1;
    loopRef.current?.stop(); loopRef.current = null;
    clearTimeout(blinkRef.current); blinkRef.current = null;
    clearTimeout(driftRef.current); driftRef.current = null;
    clearTimeout(annoyedCoolRef.current); annoyedCoolRef.current = null;
    fastStartRef.current = null;
    if (isAnnoyedRef.current) {
      isAnnoyedRef.current = false;
      setIsAnnoyedFn.current(false);
    }
  };

  const doBlink = (onDone) => {
    const isDouble = Math.random() < 0.2;
    Animated.sequence([
      Animated.parallel([
        Animated.timing(leftScaleY,  { toValue: 0.04, duration: 80,  useNativeDriver: true }),
        Animated.timing(rightScaleY, { toValue: 0.04, duration: 80,  useNativeDriver: true }),
      ]),
      Animated.delay(40),
      Animated.parallel([
        Animated.timing(leftScaleY,  { toValue: 1, duration: 100, useNativeDriver: true }),
        Animated.timing(rightScaleY, { toValue: 1, duration: 100, useNativeDriver: true }),
      ]),
      ...(isDouble ? [
        Animated.delay(70),
        Animated.parallel([
          Animated.timing(leftScaleY,  { toValue: 0.04, duration: 70, useNativeDriver: true }),
          Animated.timing(rightScaleY, { toValue: 0.04, duration: 70, useNativeDriver: true }),
        ]),
        Animated.delay(40),
        Animated.parallel([
          Animated.timing(leftScaleY,  { toValue: 1, duration: 90, useNativeDriver: true }),
          Animated.timing(rightScaleY, { toValue: 1, duration: 90, useNativeDriver: true }),
        ]),
      ] : []),
    ]).start(onDone);
  };

  const scheduleIdleBlink = () => {
    const gen = blinkGenRef.current;
    blinkRef.current = setTimeout(() => {
      if (blinkGenRef.current !== gen) return;
      doBlink(() => scheduleIdleBlink());
    }, 1600 + Math.random() * 2600);
  };

  const scheduleIdleDrift = () => {
    if (Platform.OS === 'web') return;
    const gen = driftGenRef.current;
    driftRef.current = setTimeout(() => {
      if (driftGenRef.current !== gen) return;
      const tx = (Math.random() - 0.5) * MAX_PUPIL * 1.2;
      const ty = (Math.random() - 0.5) * MAX_PUPIL * 0.7;
      Animated.parallel([
        Animated.timing(pupilX, { toValue: tx, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pupilY, { toValue: ty, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]).start(() => scheduleIdleDrift());
    }, 1000 + Math.random() * 2000);
  };

  const fadeSparkles = (toValue, dur = 320) => Animated.parallel([
    Animated.timing(sparkleOp1, { toValue, duration: dur,       useNativeDriver: true }),
    Animated.timing(sparkleOp2, { toValue, duration: dur + 100, useNativeDriver: true }),
    Animated.timing(sparkleOp3, { toValue, duration: dur + 200, useNativeDriver: true }),
  ]);

  useEffect(() => {
    stopAll();
    const cfg = STATE_CONFIG[micState] || STATE_CONFIG.idle;

    if (micState === 'idle') {
      trackingRef.current = true;
      fadeSparkles(0).start();
      Animated.parallel([
        Animated.timing(leftScaleY,    { toValue: 1,    duration: 240, useNativeDriver: true }),
        Animated.timing(rightScaleY,   { toValue: 1,    duration: 240, useNativeDriver: true }),
        Animated.timing(irisScale,     { toValue: 1,    duration: 240, useNativeDriver: true }),
        Animated.timing(glowOpacity,   { toValue: 0,    duration: 300, useNativeDriver: true }),
        Animated.timing(cheekOpacity,  { toValue: 0.18, duration: 300, useNativeDriver: true }),
        Animated.timing(browsY,        { toValue: 0,    duration: 300, useNativeDriver: true }),
        Animated.timing(leftBrowTilt,  { toValue: -7,   duration: 300, useNativeDriver: true }),
        Animated.timing(rightBrowTilt, { toValue: 7,    duration: 300, useNativeDriver: true }),
      ]).start(() => { scheduleIdleBlink(); scheduleIdleDrift(); });
      loopRef.current = Animated.loop(Animated.sequence([
        Animated.timing(bounceY, { toValue: mini ? -1.5 : -3, duration: 1700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bounceY, { toValue: 0,                duration: 1700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]));
      loopRef.current.start();
    }

    if (micState === 'listening') {
      trackingRef.current = false;
      fadeSparkles(0).start();
      Animated.timing(bounceY, { toValue: 0, duration: 200, useNativeDriver: true }).start();
      Animated.parallel([
        Animated.timing(leftScaleY,   { toValue: cfg.squintY,        duration: 240, useNativeDriver: true }),
        Animated.timing(rightScaleY,  { toValue: cfg.squintY,        duration: 240, useNativeDriver: true }),
        Animated.timing(glowOpacity,  { toValue: 0.26,               duration: 360, useNativeDriver: true }),
        Animated.timing(cheekOpacity, { toValue: 0.14,               duration: 300, useNativeDriver: true }),
        Animated.timing(browsY,       { toValue: -3,                 duration: 280, useNativeDriver: true }),
        Animated.timing(pupilX,       { toValue: 0,                  duration: 300, useNativeDriver: true }),
        Animated.timing(pupilY,       { toValue: mini ? -1.5 : -2.5, duration: 300, useNativeDriver: true }),
      ]).start();
      loopRef.current = Animated.loop(Animated.sequence([
        Animated.timing(irisScale, { toValue: 1.08, duration: 500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(irisScale, { toValue: 0.95, duration: 500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]));
      loopRef.current.start();
      const blink = () => { blinkRef.current = setTimeout(() => doBlink(blink), 2400 + Math.random() * 2000); };
      blink();
    }

    if (micState === 'processing') {
      trackingRef.current = false;
      fadeSparkles(0).start();
      Animated.timing(bounceY, { toValue: 0, duration: 200, useNativeDriver: true }).start();
      Animated.parallel([
        Animated.timing(leftScaleY,   { toValue: cfg.squintY,    duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(rightScaleY,  { toValue: cfg.squintY,    duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(irisScale,    { toValue: 0.88,           duration: 320, useNativeDriver: true }),
        Animated.timing(pupilY,       { toValue: mini ? -2 : -3, duration: 320, useNativeDriver: true }),
        Animated.timing(glowOpacity,  { toValue: 0.20,           duration: 300, useNativeDriver: true }),
        Animated.timing(cheekOpacity, { toValue: 0.10,           duration: 300, useNativeDriver: true }),
        Animated.timing(browsY,       { toValue: 2,              duration: 280, useNativeDriver: true }),
      ]).start();
      loopRef.current = Animated.loop(Animated.sequence([
        Animated.timing(pupilX, { toValue: -MAX_PUPIL,       duration: 620, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pupilX, { toValue:  MAX_PUPIL,       duration: 620, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pupilX, { toValue: -MAX_PUPIL * 0.3, duration: 420, useNativeDriver: true }),
        Animated.timing(pupilX, { toValue: 0,                duration: 340, useNativeDriver: true }),
        Animated.delay(220),
      ]));
      loopRef.current.start();
    }

    if (micState === 'speaking') {
      trackingRef.current = false;
      Animated.timing(bounceY, { toValue: 0, duration: 200, useNativeDriver: true }).start();
      Animated.parallel([
        Animated.timing(leftScaleY,   { toValue: cfg.squintY, duration: 220, useNativeDriver: true }),
        Animated.timing(rightScaleY,  { toValue: cfg.squintY, duration: 220, useNativeDriver: true }),
        Animated.timing(irisScale,    { toValue: 1,           duration: 220, useNativeDriver: true }),
        Animated.timing(glowOpacity,  { toValue: 0.20,        duration: 300, useNativeDriver: true }),
        Animated.timing(cheekOpacity, { toValue: 0.34,        duration: 300, useNativeDriver: true }),
        Animated.timing(browsY,       { toValue: -2,          duration: 260, useNativeDriver: true }),
        Animated.timing(pupilX,       { toValue: 0,           duration: 300, useNativeDriver: true }),
        Animated.timing(pupilY,       { toValue: 0,           duration: 300, useNativeDriver: true }),
      ]).start();
      loopRef.current = Animated.loop(Animated.sequence([
        Animated.timing(irisScale, { toValue: 1.05, duration: 420, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(irisScale, { toValue: 0.97, duration: 420, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]));
      loopRef.current.start();
      Animated.loop(Animated.sequence([
        Animated.delay(200),
        fadeSparkles(1, 350),
        Animated.delay(500),
        fadeSparkles(0, 350),
        Animated.delay(400),
      ])).start();
      const blink = () => { blinkRef.current = setTimeout(() => doBlink(blink), 1800 + Math.random() * 2600); };
      blink();
    }

    return () => stopAll();
  }, [micState]);

  const cfg      = STATE_CONFIG[micState] || STATE_CONFIG.idle;
  const gap      = mini ? 6 : 14;
  const glowSize = EYE_SIZE + 16;
  const STAR     = mini ? 8 : 13;

  return (
    <View
      ref={faceRef}
      onLayout={() => {
        faceRef.current?.measure?.((x, y, w, h, px, py) => {
          faceCenterRef.current = { x: px + w / 2, y: py + h / 2 };
        });
      }}
      style={styles.faceContainer}
    >
      {/* Speaking sparkle stars */}
      {!mini && (
        <>
          <StarSparkle size={STAR}        opacity={sparkleOp1} style={{ position: 'absolute', top: -4,  left:  0  }} />
          <StarSparkle size={STAR * 0.65} opacity={sparkleOp2} style={{ position: 'absolute', top: 6,   right: -2 }} />
          <StarSparkle size={STAR * 0.80} opacity={sparkleOp3} style={{ position: 'absolute', bottom: 4, right: 4  }} />
        </>
      )}

      <Animated.View style={[styles.face, { gap, transform: [{ translateY: bounceY }] }]}>
        {/* Eyebrows */}
        <View style={{ flexDirection: 'row', gap, marginBottom: mini ? -4 : -8 }}>
          <View style={{ width: glowSize, alignItems: 'center' }}>
            <Eyebrow W={BROW_W} H={BROW_H} browsY={browsY} tiltAnim={leftBrowTilt} />
          </View>
          <View style={{ width: glowSize, alignItems: 'center' }}>
            <Eyebrow W={BROW_W} H={BROW_H} browsY={browsY} tiltAnim={rightBrowTilt} />
          </View>
        </View>

        {/* Eyes */}
        <View style={[styles.eyesRow, { gap }]}>
          <Eye
            scaleY={leftScaleY} glowOpacity={glowOpacity} glowColor={cfg.glowColor}
            irisColor={cfg.iris} irisScale={irisScale} pupilX={pupilX} pupilY={pupilY}
            eyeSize={EYE_SIZE} irisSize={IRIS_SIZE} pupilSize={PUPIL_SIZE}
          />
          <Eye
            scaleY={rightScaleY} glowOpacity={glowOpacity} glowColor={cfg.glowColor}
            irisColor={cfg.iris} irisScale={irisScale} pupilX={pupilX} pupilY={pupilY}
            eyeSize={EYE_SIZE} irisSize={IRIS_SIZE} pupilSize={PUPIL_SIZE}
          />
        </View>

        {/* Cheeks — subtle rosy ovals at outer-lower eye edge */}
        <View style={{
          flexDirection: 'row',
          width: glowSize * 2 + gap,
          justifyContent: 'space-between',
          paddingHorizontal: mini ? 4 : 10,
          marginTop: mini ? -10 : -20,
          marginBottom: mini ? -4 : -6,
        }}>
          <Animated.View style={[styles.cheek, { width: CHEEK_W, height: CHEEK_H, opacity: cheekOpacity }]} />
          <Animated.View style={[styles.cheek, { width: CHEEK_W, height: CHEEK_H, opacity: cheekOpacity }]} />
        </View>

        {/* Mouth */}
        <Mouth state={micState} mini={mini} isAnnoyed={isAnnoyed} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  faceContainer: { alignItems: 'center', justifyContent: 'center' },
  face:          { alignItems: 'center', justifyContent: 'center' },
  eyesRow:       { flexDirection: 'row', alignItems: 'center' },
  cheek: {
    position: 'relative',
    borderRadius: 20,
    backgroundColor: '#FF5A5A',
  },
});
