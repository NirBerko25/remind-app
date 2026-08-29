import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  Modal,
  TouchableOpacity,
  Alert,
  StatusBar,
  Animated,
  Easing,
  Image,
  Linking,
} from 'react-native';
import { Audio } from 'expo-av';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { Platform } from 'react-native';
import { colors } from '../../constants/colors';
import VoiceButton from '../../components/VoiceButton';
import SOSButton from '../../components/SOSButton';
import ConversationBubble from '../../components/ConversationBubble';
import LocationStatusBanner from '../../components/LocationStatusBanner';
import CrisisCarousel from '../../components/CrisisCarousel';
import AIFace from '../../components/AIFace';
import { sendMessage, transcribeAudio, triggerSOS, getContext, searchSong, getSafeZones, reportLocationBreach, reportLocationSafe, getCrisisPhotos, getPhotos, getCaregiverContact } from '../../services/api';
import { speakText, stopSpeaking, warmUpSpeech } from '../../services/speech';
import { API_BASE_URL } from '../../constants/config';
import { startGeofencing, stopGeofencing, updateZonesCache, isInsideZone } from '../../services/geofencing';
import * as Location from 'expo-location';

const MIC_STATES = {
  IDLE: 'idle',
  LISTENING: 'listening',
  PROCESSING: 'processing',
  SPEAKING: 'speaking',
};

function getCurrentTime() {
  const now = new Date();
  return now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function getCurrentDate() {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

function getPhotoUrl(imageUrl) {
  if (!imageUrl) return null;
  if (imageUrl.startsWith('http')) return imageUrl;
  return `${API_BASE_URL.replace(/\/api$/, '')}${imageUrl}`;
}

export default function PatientHomeScreen() {
  const { patientName, patientId, unpair } = useApp();
  const [micState, setMicState] = useState(MIC_STATES.IDLE);
  const [messages, setMessages] = useState([]);
  const [currentTime, setCurrentTime] = useState(getCurrentTime());
  const [recording, setRecording] = useState(null);
  const [conversationId, setConversationId] = useState(null);
  const [sosModalVisible, setSosModalVisible] = useState(false);
  const [sosConfirmedVisible, setSosConfirmedVisible] = useState(false);
  const [sosLoading, setSosLoading] = useState(false);
  const [crisisPhotos, setCrisisPhotos] = useState([]);
  const [showCrisisCarousel, setShowCrisisCarousel] = useState(false);
  const [showPhotoGallery, setShowPhotoGallery] = useState(false);
  const [galleryPhotos, setGalleryPhotos] = useState([]);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [showCareAlert, setShowCareAlert] = useState(false);
  const [micLabel, setMicLabel] = useState('Tap to talk');
  const [showMicPermModal, setShowMicPermModal] = useState(false);
  const [patientContext, setPatientContext] = useState(null);
  const [songVideoId, setSongVideoId] = useState(null);
  const [caregiverContact, setCaregiverContact] = useState(null);
  const scrollViewRef = useRef(null);

  // Waveform animation bars
  const waveAnims = useRef([...Array(7)].map(() => new Animated.Value(0.3))).current;
  const waveLoopRef = useRef(null);
  const speakFallbackRef = useRef(null);
  const webRecognitionRef = useRef(null);
  const audioContextRef = useRef(null);
  const animFrameRef = useRef(null);

  // Update clock every minute
  useEffect(() => {
    const interval = setInterval(() => setCurrentTime(getCurrentTime()), 60000);
    return () => clearInterval(interval);
  }, []);


  // Audio permissions on mount
  useEffect(() => {
    setupAudio();
    return () => {
      stopSpeaking();
      clearTimeout(speakFallbackRef.current);
    };
  }, []);

  // Foreground location polling — works on web and native, always uses fresh zone data
  const lastBreachRef = useRef(0);
  const currentZoneNameRef = useRef(null); // tracks which safe zone patient is currently in
  const FOREGROUND_COOLDOWN_MS = 2 * 60 * 1000; // 2 minutes between alerts
  const POLL_INTERVAL_MS = 20 * 1000; // check every 20s

  useEffect(() => {
    if (!patientId) return;

    const checkLocation = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;

        const [loc, zones] = await Promise.all([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          getSafeZones(patientId),
        ]);

        await updateZonesCache(zones);
        if (!zones.length) return;
        startGeofencing();

        const { latitude, longitude } = loc.coords;
        const currentZone = zones.find(z => isInsideZone(z, latitude, longitude));
        currentZoneNameRef.current = currentZone?.name || null;
        if (currentZone) {
          reportLocationSafe(patientId).catch(() => {});
        } else {
          const now = Date.now();
          if (now - lastBreachRef.current < FOREGROUND_COOLDOWN_MS) return;
          lastBreachRef.current = now;
          await reportLocationBreach(patientId, latitude, longitude);
        }
      } catch {
        // location is non-critical
      }
    };

    // Kick off immediately, then poll
    checkLocation();
    const interval = setInterval(checkLocation, POLL_INTERVAL_MS);

    // Also start native background task (no-op on web)
    getSafeZones(patientId)
      .then(zones => { if (zones.length > 0) startGeofencing(); })
      .catch(() => {});

    return () => {
      clearInterval(interval);
      stopGeofencing();
    };
  }, [patientId]);

  // Load patient context on mount
  useEffect(() => {
    if (!patientId) return;
    getContext(patientId)
      .then((data) => {
        setPatientContext({
          name: data.name || '',
          age: data.age || null,
          dailyRoutine: data.dailyRoutine || data.daily_routine || '',
          medications: Array.isArray(data.medications)
            ? data.medications.map((m) =>
                typeof m === 'string' ? m : [m.name, m.dosage, m.time].filter(Boolean).join(' ')
              )
            : [],
          familyMembers: Array.isArray(data.family) ? data.family : [],
          notes: data.notes || '',
          favoriteSong: data.favoriteSong || null,
          language: data.language || 'he',
          homeCards: data.homeCards || null,
        });
      })
      .catch(() => {}); // fail silently — context is optional
  }, [patientId]);

  // Fetch caregiver contact for the call button
  useEffect(() => {
    if (!patientId) return;
    getCaregiverContact(patientId)
      .then(data => setCaregiverContact(data))
      .catch(() => {});
  }, [patientId]);

  const setupAudio = async () => {
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Microphone Access',
          'Please allow microphone access in Settings to use voice features.',
          [{ text: 'OK' }]
        );
        return;
      }
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });
    } catch (err) {
      console.error('Audio setup error:', err);
    }
  };

  // Waveform animation when listening
  useEffect(() => {
    if (micState === MIC_STATES.LISTENING) {
      if (Platform.OS === 'web') {
        // Real audio data drives the bars — start the visualizer
        startAudioVisualizer();
      } else {
        // Native: CSS pulse animation
        const animations = waveAnims.map((anim, i) =>
          Animated.loop(
            Animated.sequence([
              Animated.delay(i * 80),
              Animated.timing(anim, {
                toValue: 1,
                duration: 400 + i * 60,
                easing: Easing.inOut(Easing.sin),
                useNativeDriver: false,
              }),
              Animated.timing(anim, {
                toValue: 0.2,
                duration: 400 + i * 60,
                easing: Easing.inOut(Easing.sin),
                useNativeDriver: false,
              }),
            ])
          )
        );
        waveLoopRef.current = Animated.parallel(animations);
        waveLoopRef.current.start();
      }
    } else {
      waveLoopRef.current?.stop();
      stopAudioVisualizer();
    }
    return () => {
      waveLoopRef.current?.stop();
      stopAudioVisualizer();
    };
  }, [micState]);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, []);

  const addMessage = useCallback((text, sender) => {
    const msg = {
      id: Date.now().toString(),
      text,
      sender,
      timestamp: new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }),
    };
    setMessages((prev) => [...prev, msg]);
    scrollToBottom();
    return msg;
  }, [scrollToBottom]);

  const startAudioVisualizer = async () => {
    if (Platform.OS !== 'web') return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);
      audioContextRef.current = { ctx, analyser, stream };

      const data = new Uint8Array(analyser.frequencyBinCount);
      const NUM_BARS = waveAnims.length;

      const tick = () => {
        analyser.getByteFrequencyData(data);
        const slice = Math.floor(data.length / NUM_BARS);
        for (let i = 0; i < NUM_BARS; i++) {
          const avg = data.slice(i * slice, i * slice + slice)
            .reduce((a, b) => a + b, 0) / slice;
          const normalized = Math.max(0.15, Math.min(1, avg / 180));
          waveAnims[i].setValue(normalized);
        }
        animFrameRef.current = requestAnimationFrame(tick);
      };
      animFrameRef.current = requestAnimationFrame(tick);
    } catch (_) {
      // permission denied or not available — silent fallback to CSS animation
    }
  };

  const stopAudioVisualizer = () => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.stream?.getTracks().forEach((t) => t.stop());
      audioContextRef.current.ctx?.close();
      audioContextRef.current = null;
    }
    waveAnims.forEach((a) => a.setValue(0.3));
  };

  const handleMicPress = async () => {
    if (micState === MIC_STATES.LISTENING) {
      await stopRecording();
    } else if (micState === MIC_STATES.IDLE) {
      warmUpSpeech(); // activate Chrome's speech synthesis during this user gesture
      await startRecording();
    } else if (micState === MIC_STATES.SPEAKING) {
      clearTimeout(speakFallbackRef.current);
      stopSpeaking();
      setMicState(MIC_STATES.IDLE);
      setMicLabel('Tap to talk');
    }
  };

  // Shared: takes a transcript string → sends to AI → speaks response
  const processTranscript = async (transcript) => {
    if (!transcript || transcript.trim().length === 0) {
      setMicState(MIC_STATES.IDLE);
      setMicLabel('Tap to talk');
      addMessage("I couldn't hear that. Please try again.", 'ai');
      return;
    }

    addMessage(transcript, 'user');

    try {
      setMicState(MIC_STATES.PROCESSING);
      setMicLabel('Thinking...');

      // Only intercept when patient explicitly asks to SEE photos, not every mention
      const isPhotoRequest = /\b(show|see|look at|display|view|open)\b.{0,25}\b(picture|photo|image|photos|pictures|album|gallery)\b|\b(picture|photo|photos|pictures)\b.{0,15}\b(show|see|please)\b/i.test(transcript);
      if (isPhotoRequest && patientId) {
        const photos = await getPhotos(patientId);
        if (photos.length > 0) {
          setGalleryPhotos(photos);
          setGalleryIndex(0);
          setShowPhotoGallery(true);
          const aiText = photos.length === 1
            ? 'Here is your photo!'
            : `Here are your photos! I found ${photos.length} photos in your album.`;
          addMessage(aiText, 'ai');
          setMicState(MIC_STATES.SPEAKING);
          setMicLabel('Tap to stop');
          const resetToIdle = () => {
            clearTimeout(speakFallbackRef.current);
            setMicState(MIC_STATES.IDLE);
            setMicLabel('Tap to talk');
          };
          speakFallbackRef.current = setTimeout(resetToIdle, aiText.length * 90 + 3000);
          speakText(aiText, { language: patientContext?.language, onDone: resetToIdle, onStopped: resetToIdle, onError: resetToIdle })
            .catch(() => resetToIdle());
          return;
        }
      }

      const response = await sendMessage(patientId, transcript, conversationId, currentZoneNameRef.current);
      const aiText = response.message || response.response || 'I am here to help you.';
      const newConversationId = response.conversationId || conversationId;
      if (newConversationId && !conversationId) setConversationId(newConversationId);

      addMessage(aiText, 'ai');

      if (response.detectedState === 'confused' || response.detectedState === 'emergency') {
        setShowCareAlert(true);
      }

      setMicState(MIC_STATES.SPEAKING);
      setMicLabel('Tap to stop');

      const resetToIdle = () => {
        clearTimeout(speakFallbackRef.current);
        setMicState(MIC_STATES.IDLE);
        setMicLabel('Tap to talk');
      };
      speakFallbackRef.current = setTimeout(resetToIdle, aiText.length * 90 + 3000);
      speakText(aiText, { language: patientContext?.language, onDone: resetToIdle, onStopped: resetToIdle, onError: resetToIdle })
        .catch(() => resetToIdle());
    } catch (err) {
      console.error('Voice flow error:', err);
      setMicState(MIC_STATES.IDLE);
      setMicLabel('Tap to talk');
      addMessage("I'm having trouble connecting right now. Please try again in a moment.", 'ai');
    }
  };

  const startRecording = async () => {
    stopSpeaking();

    // ── Web: use browser's built-in SpeechRecognition (no API key needed) ──
    if (Platform.OS === 'web') {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        Alert.alert('Not supported', 'Speech recognition is not supported in this browser. Try Chrome.');
        return;
      }

      // Use MediaRecorder directly on web — more reliable than SpeechRecognition
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : 'audio/webm';
        const mediaRecorder = new MediaRecorder(stream, { mimeType });
        const chunks = [];

        mediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data);
        };

        mediaRecorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: mimeType });
          try {
            // Use apiClient (via transcribeAudio) so the Authorization header is included
            const blobUrl = URL.createObjectURL(blob);
            const result = await transcribeAudio(blobUrl, patientContext?.language || 'he');
            URL.revokeObjectURL(blobUrl);
            processTranscript(result.transcript || '');
          } catch (err) {
            console.error('[Transcribe] error:', err);
            processTranscript('');
          }
        };

        mediaRecorder.start();
        webRecognitionRef.current = mediaRecorder;
        setMicState(MIC_STATES.LISTENING);
        setMicLabel('Listening... Tap to stop');
      } catch (err) {
        if (err.name === 'NotAllowedError') setShowMicPermModal(true);
        else Alert.alert('Error', 'Could not access microphone.');
      }
      return;
    }

    // ── Native: expo-av recording ──
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') { setShowMicPermModal(true); return; }

      setMicState(MIC_STATES.LISTENING);
      setMicLabel('Listening... Tap to stop');

      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording: newRecording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      setRecording(newRecording);
    } catch (err) {
      console.error('Failed to start recording:', err);
      setMicState(MIC_STATES.IDLE);
      setMicLabel('Tap to talk');
      const isPermError = err?.name === 'NotAllowedError' ||
        err?.message?.toLowerCase().includes('permission');
      if (isPermError) setShowMicPermModal(true);
      else Alert.alert('Error', 'Could not start recording. Please try again.');
    }
  };

  const stopRecording = async () => {
    // ── Web: stop MediaRecorder ──
    if (Platform.OS === 'web') {
      if (webRecognitionRef.current) {
        const recorder = webRecognitionRef.current;
        webRecognitionRef.current = null;
        setMicState(MIC_STATES.PROCESSING);
        setMicLabel('Thinking...');
        recorder.stop(); // triggers onstop → Whisper transcription → processTranscript
      }
      return;
    }

    // ── Native: stop expo-av recording and upload ──
    if (!recording) return;
    try {
      setMicState(MIC_STATES.PROCESSING);
      setMicLabel('Thinking...');
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      setRecording(null);
      if (!uri) throw new Error('No recording URI');

      let transcript = null;
      try {
        const result = await transcribeAudio(uri, patientContext?.language || 'he');
        transcript = result.transcript;
      } catch (err) {
        console.error('Transcription error:', err);
      }
      await processTranscript(transcript);
    } catch (err) {
      console.error('Voice flow error:', err);
      setMicState(MIC_STATES.IDLE);
      setMicLabel('Tap to talk');
      addMessage("I'm having trouble connecting right now. Please try again in a moment.", 'ai');
    }
  };

  const handleSOSPress = () => {
    setSosModalVisible(true);
    speakText('Do you need help? Press Yes if you need help, or No if you are okay.', { rate: 0.75, volume: 1.0, pitch: 1.1 });
  };

  const handleSOSConfirm = async () => {
    setSosLoading(true);
    try {
      await triggerSOS(patientId);
      setSosModalVisible(false);
      setSosConfirmedVisible(true);
      speakText('Help is on the way. Your caregiver has been notified. Stay calm, you are safe.');
      // Search and load favorite song
      if (patientContext?.favoriteSong) {
        setSongVideoId(null);
        searchSong(patientContext.favoriteSong)
          .then(({ videoId }) => setSongVideoId(videoId))
          .catch(() => {});
      }
      // Fetch crisis-approved photos for the carousel
      getCrisisPhotos(patientId)
        .then((photos) => {
          if (photos.length > 0) {
            setCrisisPhotos(photos);
            setShowCrisisCarousel(true);
          }
        })
        .catch(() => {});
    } catch (err) {
      console.error('SOS error:', err);
      setSosModalVisible(false);
      Alert.alert('Could not reach caregiver', 'Please call emergency services directly.');
    } finally {
      setSosLoading(false);
    }
  };

  const handleSOSCancel = () => {
    setSosModalVisible(false);
  };

  const handleSOSConfirmedDismiss = () => {
    setShowCrisisCarousel(false);
    setSosConfirmedVisible(false);
    setSongVideoId(null);
    setCrisisPhotos([]);
    setMicState(MIC_STATES.IDLE);
    setMicLabel('Tap to talk');
  };

  const bubbleGlowColor = {
    idle:       colors.primary,
    listening:  '#52D4C0',
    processing: '#9B72E8',
    speaking:   colors.secondary,
  }[micState] ?? colors.primary;

  const stateLabel =
    micState === MIC_STATES.LISTENING  ? "I'm listening..." :
    micState === MIC_STATES.PROCESSING ? 'Just a moment...' :
    micState === MIC_STATES.SPEAKING   ? "I'm speaking..."  :
    messages.length > 0 ? 'Ready to listen' : 'How can I help you today?';

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      {/* ── Full-screen gradient background ── */}
      <LinearGradient
        colors={['#FFF8F2', '#FDE8D8']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      {/* ── Top bar ── */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.exitBtn} onPress={unpair} activeOpacity={0.7}>
          <Ionicons name="chevron-back" size={14} color={colors.textMuted} />
          <Text style={styles.exitText}>Exit</Text>
        </TouchableOpacity>
        <Text style={styles.topClock}>{currentTime}</Text>
        <LocationStatusBanner patientId={patientId} />
      </View>

      {/* ── AI Avatar card ── */}
      <View style={messages.length > 0 ? styles.avatarSectionMini : styles.avatarSection}>
        <LinearGradient
          colors={messages.length > 0 ? ['#E8F2FF', '#F4F7FC'] : ['#FFF0E6', '#FDDDD0']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[
            messages.length > 0 ? styles.avatarBubbleMini : styles.avatarBubble,
            { shadowColor: bubbleGlowColor, shadowOpacity: 0.5, shadowRadius: 32, elevation: 14 },
          ]}
        >
          <AIFace micState={micState} mini={messages.length > 0} />
        </LinearGradient>
        <View style={messages.length > 0 ? styles.avatarMetaMini : styles.avatarMeta}>
          <Text style={styles.greetingName}>
            Hi, {patientContext?.name || patientName || 'Friend'}!
          </Text>
          <Text style={styles.stateText}>{stateLabel}</Text>
          {messages.length === 0 && <Text style={styles.dateSmall}>{getCurrentDate()}</Text>}
        </View>
      </View>

      {/* ── Care alert ── */}
      {showCareAlert && (
        <TouchableOpacity style={styles.careAlert} onPress={() => setShowCareAlert(false)} activeOpacity={0.8}>
          <Ionicons name="warning" size={18} color="#92400E" style={{ marginRight: 8 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.careAlertText}>
              You seem a little confused. If you need help, press the red button below.
            </Text>
            <Text style={styles.careAlertDismiss}>Tap to dismiss</Text>
          </View>
        </TouchableOpacity>
      )}

      {/* ── Content: conversation OR cards + mic sandwich ── */}
      {messages.length > 0 ? (
        <>
          <ScrollView
            ref={scrollViewRef}
            style={styles.messagesContainer}
            contentContainerStyle={styles.messagesContent}
            showsVerticalScrollIndicator={false}
          >
            {messages.map((msg) => (
              <ConversationBubble
                key={msg.id}
                text={msg.text}
                sender={msg.sender}
                timestamp={msg.timestamp}
                large={true}
              />
            ))}
          </ScrollView>
        </>
      ) : (
        <>
          <View style={styles.infoGrid}>
            {(patientContext?.homeCards?.medications ?? true) && patientContext?.medications?.length > 0 && (
              <View style={styles.infoCard}>
                <View style={[styles.infoCardAccent, { backgroundColor: colors.primary }]} />
                <ScrollView style={styles.infoCardInner} showsVerticalScrollIndicator={false} nestedScrollEnabled>
                  <View style={styles.infoCardHeader}>
                    <Ionicons name="medical-outline" size={15} color={colors.primary} />
                    <Text style={styles.infoCardTitle}>Medications</Text>
                  </View>
                  {patientContext.medications.map((med, i) => (
                    <Text key={i} style={styles.infoCardItem}>· {med}</Text>
                  ))}
                </ScrollView>
              </View>
            )}
            {(patientContext?.homeCards?.family ?? true) && patientContext?.familyMembers?.length > 0 && (
              <View style={styles.infoCard}>
                <View style={[styles.infoCardAccent, { backgroundColor: colors.secondary }]} />
                <ScrollView style={styles.infoCardInner} showsVerticalScrollIndicator={false} nestedScrollEnabled>
                  <View style={styles.infoCardHeader}>
                    <Ionicons name="people-outline" size={15} color={colors.secondary} />
                    <Text style={[styles.infoCardTitle, { color: colors.secondary }]}>Your Family</Text>
                  </View>
                  {patientContext.familyMembers.map((m, i) => (
                    <Text key={i} style={styles.infoCardItem}>
                      · {m.name}{m.relation ? ` — ${m.relation}` : ''}
                    </Text>
                  ))}
                </ScrollView>
              </View>
            )}
            {(patientContext?.homeCards?.routine ?? true) && !!patientContext?.dailyRoutine && (
              <View style={styles.infoCard}>
                <View style={[styles.infoCardAccent, { backgroundColor: colors.amber }]} />
                <ScrollView style={styles.infoCardInner} showsVerticalScrollIndicator={false} nestedScrollEnabled>
                  <View style={styles.infoCardHeader}>
                    <Ionicons name="time-outline" size={15} color={colors.amber} />
                    <Text style={[styles.infoCardTitle, { color: colors.amber }]}>Routine</Text>
                  </View>
                  <Text style={styles.infoCardBody}>{patientContext.dailyRoutine}</Text>
                </ScrollView>
              </View>
            )}
            {(patientContext?.homeCards?.notes ?? true) && !!patientContext?.notes && (
              <View style={styles.infoCard}>
                <View style={[styles.infoCardAccent, { backgroundColor: colors.textMuted }]} />
                <ScrollView style={styles.infoCardInner} showsVerticalScrollIndicator={false} nestedScrollEnabled>
                  <View style={styles.infoCardHeader}>
                    <Ionicons name="document-text-outline" size={15} color={colors.textMuted} />
                    <Text style={[styles.infoCardTitle, { color: colors.textMuted }]}>Notes</Text>
                  </View>
                  <Text style={styles.infoCardBody}>{patientContext.notes}</Text>
                </ScrollView>
              </View>
            )}
          </View>
        </>
      )}

      {/* ── Waveform ── */}
      {micState === MIC_STATES.LISTENING && (
        <View style={styles.waveformContainer}>
          {waveAnims.map((anim, i) => (
            <Animated.View
              key={i}
              style={[
                styles.waveBar,
                {
                  transform: [{ scaleY: anim.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }],
                  opacity: anim,
                },
              ]}
            />
          ))}
        </View>
      )}

      {/* ── Mic area ── */}
      <View style={styles.micArea}>
        <VoiceButton state={micState} onPress={handleMicPress} disabled={false} />
        <Text style={styles.micLabel}>{micLabel}</Text>
        {micState === MIC_STATES.SPEAKING && (
          <TouchableOpacity
            style={styles.stopButton}
            onPress={() => {
              clearTimeout(speakFallbackRef.current);
              stopSpeaking();
              setMicState(MIC_STATES.IDLE);
              setMicLabel('Tap to talk');
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.stopButtonText}>Stop Speaking</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ── SOS + Call caregiver row ── */}
      <View style={styles.sosContainer}>
        <SOSButton onPress={handleSOSPress} />
        {caregiverContact?.phone ? (
          <View style={styles.callWrapper}>
            <TouchableOpacity
              style={styles.callBtn}
              onPress={() => {
                if (Platform.OS === 'web') {
                  Alert.alert(
                    `Call ${caregiverContact.name?.split(' ')[0] || 'Caregiver'}`,
                    caregiverContact.phone
                  );
                  return;
                }
                Linking.openURL(`tel:${caregiverContact.phone}`);
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="call" size={26} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.callLabel}>
              Call {caregiverContact.name?.split(' ')[0] || 'Caregiver'}
            </Text>
          </View>
        ) : null}
      </View>

      {/* SOS Confirmation Modal */}
      <Modal
        visible={sosModalVisible}
        transparent
        animationType="fade"
        onRequestClose={handleSOSCancel}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalEmoji}>🆘</Text>
            <Text style={styles.modalTitle}>Do you need help?</Text>
            <Text style={styles.modalBody}>
              This will send an alert to your caregiver right away.
            </Text>
            <TouchableOpacity
              style={styles.modalConfirmBtn}
              onPress={handleSOSConfirm}
              disabled={sosLoading}
              activeOpacity={0.85}
            >
              <Text style={styles.modalConfirmText}>
                {sosLoading ? 'Sending...' : 'Yes, I need help'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.modalCancelBtn}
              onPress={handleSOSCancel}
              activeOpacity={0.85}
            >
              <Text style={styles.modalCancelText}>No, I'm okay</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Crisis Carousel — full-screen overlay when crisis photos exist */}
      <Modal
        visible={sosConfirmedVisible && showCrisisCarousel}
        animationType="fade"
        onRequestClose={handleSOSConfirmedDismiss}
      >
        <CrisisCarousel photos={crisisPhotos} onDismiss={handleSOSConfirmedDismiss} />
        {/* Keep song playing under the carousel */}
        {patientContext?.favoriteSong && songVideoId && Platform.OS === 'web' && (
          // eslint-disable-next-line react-native/no-inline-styles
          <iframe
            src={`https://www.youtube.com/embed/${songVideoId}?autoplay=1&controls=0`}
            style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
            allow="autoplay; encrypted-media"
          />
        )}
      </Modal>

      {/* SOS Confirmed Modal — shown when no crisis photos */}
      <Modal
        visible={sosConfirmedVisible && !showCrisisCarousel}
        transparent
        animationType="fade"
        onRequestClose={handleSOSConfirmedDismiss}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, styles.modalCardSuccess]}>
            <Text style={styles.modalEmoji}>✅</Text>
            <Text style={styles.modalTitle}>Help is on the way!</Text>
            <Text style={styles.modalBody}>
              Your caregiver has been notified and will be with you soon.
              {'\n\n'}Stay calm — you are safe.
            </Text>

            {/* Favorite song — hidden iframe plays audio only, no visible player */}
            {patientContext?.favoriteSong && Platform.OS === 'web' && (
              <>
                <View style={styles.songPlayer}>
                  <Ionicons name="musical-notes" size={20} color={colors.secondary} />
                  <Text style={styles.songLabel}>
                    {songVideoId ? `Playing: ${patientContext.favoriteSong}` : 'Finding your favorite song...'}
                  </Text>
                </View>
                {songVideoId && (
                  // eslint-disable-next-line react-native/no-inline-styles
                  <iframe
                    src={`https://www.youtube.com/embed/${songVideoId}?autoplay=1&controls=0`}
                    style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
                    allow="autoplay; encrypted-media"
                  />
                )}
              </>
            )}

            <TouchableOpacity
              style={styles.modalOkBtn}
              onPress={handleSOSConfirmedDismiss}
              activeOpacity={0.85}
            >
              <Text style={styles.modalConfirmText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* Photo Gallery Modal */}
      <Modal
        visible={showPhotoGallery}
        animationType="fade"
        onRequestClose={() => setShowPhotoGallery(false)}
      >
        <View style={styles.galleryContainer}>
          <LinearGradient
            colors={['#0A1628', '#162D6E']}
            style={StyleSheet.absoluteFillObject}
          />
          <SafeAreaView style={{ flex: 1 }}>
            {/* Header */}
            <View style={styles.galleryHeader}>
              <TouchableOpacity
                style={styles.galleryCloseBtn}
                onPress={() => setShowPhotoGallery(false)}
                activeOpacity={0.8}
              >
                <Ionicons name="close" size={26} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.galleryTitle}>Your Photos</Text>
              <Text style={styles.galleryCount}>
                {galleryIndex + 1} / {galleryPhotos.length}
              </Text>
            </View>

            {/* Image */}
            <View style={styles.galleryImageWrap}>
              {galleryPhotos[galleryIndex] && (
                <Image
                  source={{ uri: getPhotoUrl(galleryPhotos[galleryIndex].imageUrl) }}
                  style={styles.galleryImage}
                  resizeMode="contain"
                />
              )}
            </View>

            {/* Description */}
            {!!galleryPhotos[galleryIndex]?.description && (
              <Text style={styles.galleryDescription}>
                {galleryPhotos[galleryIndex].description}
              </Text>
            )}

            {/* Navigation */}
            <View style={styles.galleryNav}>
              <TouchableOpacity
                style={[styles.galleryNavBtn, galleryIndex === 0 && styles.galleryNavBtnDisabled]}
                onPress={() => setGalleryIndex(i => Math.max(0, i - 1))}
                disabled={galleryIndex === 0}
                activeOpacity={0.7}
              >
                <Ionicons name="chevron-back" size={32} color={galleryIndex === 0 ? 'rgba(255,255,255,0.3)' : '#fff'} />
                <Text style={[styles.galleryNavText, galleryIndex === 0 && styles.galleryNavTextDim]}>Previous</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.galleryNavBtn, galleryIndex === galleryPhotos.length - 1 && styles.galleryNavBtnDisabled]}
                onPress={() => setGalleryIndex(i => Math.min(galleryPhotos.length - 1, i + 1))}
                disabled={galleryIndex === galleryPhotos.length - 1}
                activeOpacity={0.7}
              >
                <Text style={[styles.galleryNavText, galleryIndex === galleryPhotos.length - 1 && styles.galleryNavTextDim]}>Next</Text>
                <Ionicons name="chevron-forward" size={32} color={galleryIndex === galleryPhotos.length - 1 ? 'rgba(255,255,255,0.3)' : '#fff'} />
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      </Modal>

      {/* Microphone Permission Modal */}
      <Modal
        visible={showMicPermModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMicPermModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalEmoji}>🎤</Text>
            <Text style={styles.modalTitle}>Microphone Access Needed</Text>
            <Text style={styles.modalBody}>
              ReMind needs your microphone to hear your voice.
            </Text>
            <Text style={styles.permSteps}>
              {Platform.OS === 'web'
                ? '1. Click the 🔒 lock icon in your browser address bar\n2. Set Microphone to "Allow"\n3. Refresh the page and try again'
                : 'Go to Settings → ReMind → allow Microphone access, then try again.'}
            </Text>
            <TouchableOpacity
              style={styles.modalConfirmButton}
              onPress={() => setShowMicPermModal(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.modalConfirmText}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },

  // Top bar
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  exitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  exitText: { fontSize: 13, color: colors.textMuted, fontWeight: '600' },
  topClock: { fontSize: 34, fontWeight: '300', color: '#7A4E3A', letterSpacing: 1 },

  // Avatar section
  avatarSection: {
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 6,
    paddingTop: 4,
  },
  avatarSectionMini: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 14,
  },
  avatarBubble: {
    borderRadius: 52,
    padding: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(195,130,90,0.2)',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 10,
  },
  avatarBubbleMini: {
    borderRadius: 32,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 5,
  },
  avatarMeta: {
    alignItems: 'center',
    marginTop: 10,
  },
  avatarMetaMini: { flex: 1 },
  greetingName: {
    fontSize: 28,
    fontWeight: '700',
    color: '#B85C38',
    letterSpacing: 0.2,
  },
  stateText: {
    fontSize: 15,
    color: '#9E7060',
    fontWeight: '500',
    marginTop: 3,
  },
  dateSmall: {
    fontSize: 13,
    color: '#B09080',
    marginTop: 4,
  },

  // Care alert
  careAlert: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFF8E7',
    borderLeftWidth: 4,
    borderLeftColor: colors.amber,
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 20,
    padding: 14,
  },
  careAlertText: { fontSize: 16, color: '#92400E', lineHeight: 24, flex: 1 },
  careAlertDismiss: { fontSize: 12, color: '#B45309', marginTop: 4, fontStyle: 'italic' },

  // Messages
  messagesContainer: { flex: 1, paddingHorizontal: 12 },
  messagesContent: { paddingVertical: 16, flexGrow: 1, justifyContent: 'flex-end' },

  // Info cards — single-column pill style
  infoGrid: {
    flexDirection: 'column',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 10,
  },
  infoCard: {
    backgroundColor: '#FFFAF6',
    borderRadius: 28,
    width: '100%',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(195,130,90,0.15)',
    shadowColor: '#C08060',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.10,
    shadowRadius: 12,
    elevation: 3,
  },
  infoCardAccent: {
    height: 0,
    width: '100%',
  },
  infoCardInner: {
    padding: 14,
  },
  infoCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  infoCardTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B85C38',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  infoCardItem: { fontSize: 14, color: colors.text, lineHeight: 22, fontWeight: '500' },
  infoCardMore: { fontSize: 12, color: colors.textLight, fontStyle: 'italic', marginTop: 2 },
  infoCardBody: { fontSize: 13, color: colors.textMuted, lineHeight: 20 },

  // Waveform
  waveformContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    gap: 6,
    marginBottom: 4,
  },
  waveBar: { width: 5, height: 32, borderRadius: 3, backgroundColor: colors.primary },

  // Sandwich layout (no-messages state)
  sandwichRow: {
    flexDirection: 'row',
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 6,
  },
  sideColumn: {
    flex: 1,
    gap: 8,
    justifyContent: 'center',
  },
  micColumn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideCard: {
    width: '100%',
    height: 145,
  },
  sideCardInner: {
    padding: 10,
    flex: 1,
  },
  sideCardTitle: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  sideCardItem: { fontSize: 12, color: colors.text, lineHeight: 19, fontWeight: '500' },
  sideCardBody: { fontSize: 11, color: colors.textMuted, lineHeight: 17 },

  // Mic area
  micArea: { alignItems: 'center', paddingVertical: 8 },
  micLabel: { marginTop: 12, fontSize: 17, color: colors.textMuted, fontWeight: '500' },
  stopButton: {
    marginTop: 12,
    backgroundColor: colors.secondary,
    paddingVertical: 11,
    paddingHorizontal: 28,
    borderRadius: 28,
  },
  stopButtonText: { color: colors.white, fontSize: 16, fontWeight: '700' },

  // SOS + Call
  sosContainer: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 28, paddingHorizontal: 28, paddingBottom: 24, paddingTop: 48 },
  callWrapper: { alignItems: 'center', gap: 8 },
  callBtn: { width: 68, height: 68, borderRadius: 34, backgroundColor: '#22c55e', alignItems: 'center', justifyContent: 'center', shadowColor: '#16a34a', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 10, elevation: 8 },
  callLabel: { fontSize: 13, color: colors.textMuted, fontWeight: '600', textAlign: 'center' },
  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 32,
    width: '100%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 16,
  },
  modalCardSuccess: {
    borderTopWidth: 6,
    borderTopColor: colors.secondary,
  },
  modalEmoji: {
    fontSize: 56,
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
    marginBottom: 12,
  },
  modalBody: {
    fontSize: 20,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 30,
    marginBottom: 12,
  },
  permSteps: {
    fontSize: 15,
    color: colors.text,
    lineHeight: 24,
    marginBottom: 28,
    backgroundColor: colors.primaryLight,
    padding: 14,
    borderRadius: 12,
    width: '100%',
  },
  modalConfirmBtn: {
    backgroundColor: colors.danger,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 32,
    width: '100%',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalOkBtn: {
    backgroundColor: colors.secondary,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 32,
    width: '100%',
    alignItems: 'center',
  },
  modalConfirmText: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.white,
  },
  modalCancelBtn: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 32,
    width: '100%',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.border,
  },
  modalCancelText: {
    fontSize: 22,
    fontWeight: '600',
    color: colors.textMuted,
  },
  songPlayer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.secondaryLight,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
    width: '100%',
  },
  songLabel: {
    fontSize: 14,
    color: colors.secondary,
    fontWeight: '600',
    flex: 1,
  },
  // Photo gallery
  galleryContainer: { flex: 1 },
  galleryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  galleryCloseBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryTitle: { fontSize: 22, fontWeight: '700', color: '#fff' },
  galleryCount: { fontSize: 17, color: 'rgba(255,255,255,0.65)', fontWeight: '500', minWidth: 44, textAlign: 'right' },
  galleryImageWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  galleryImage: { width: '100%', height: '100%', borderRadius: 20 },
  galleryDescription: {
    fontSize: 18,
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
    paddingHorizontal: 24,
    paddingVertical: 14,
    lineHeight: 28,
  },
  galleryNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  galleryNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 22,
    minWidth: 130,
    justifyContent: 'center',
  },
  galleryNavBtnDisabled: { opacity: 0.4 },
  galleryNavText: { fontSize: 18, fontWeight: '700', color: '#fff' },
  galleryNavTextDim: { color: 'rgba(255,255,255,0.4)' },

  // alias used in mic permission modal
  modalConfirmButton: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 32,
    width: '100%',
    alignItems: 'center',
    marginTop: 8,
  },
});
