import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  Modal,
  TextInput,
  Switch,
  Alert,
  ActivityIndicator,
  ScrollView,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useApp } from '../../context/AppContext';
import { getPhotos, uploadPhoto, updatePhoto, deletePhoto } from '../../services/api';
import { colors } from '../../constants/colors';
import { API_BASE_URL } from '../../constants/config';

const SERVER_URL = API_BASE_URL.replace(/\/api$/, '');

function resolveImageUrl(imageUrl) {
  if (!imageUrl) return null;
  if (imageUrl.startsWith('http')) return imageUrl;
  return `${SERVER_URL}${imageUrl}`;
}

const EMPTY_FORM = { description: '', keywords: '', isCrisisApproved: false };

export default function AlbumScreen() {
  const { patientId } = useApp();
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  // Upload modal
  const [uploadModalVisible, setUploadModalVisible] = useState(false);
  const [pickedAsset, setPickedAsset] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  // Edit modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingPhoto, setEditingPhoto] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef(null);
  const mountedRef = useRef(true);
  useEffect(() => { return () => { mountedRef.current = false; }; }, []);

  const loadPhotos = useCallback(async () => {
    try {
      const data = await getPhotos(patientId);
      if (!mountedRef.current) return;
      setPhotos(data);
    } catch {
      // fail silently — empty state shown
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [patientId]);

  useEffect(() => { loadPhotos(); }, [loadPhotos]);

  // ── Photo picking ─────────────────────────────────────────────────────────

  const pickImage = async () => {
    if (Platform.OS === 'web') {
      // Create a hidden file input and trigger it
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const uri = URL.createObjectURL(file);
        setPickedAsset({ uri, file, type: file.type, name: file.name });
        setUploadModalVisible(true);
      };
      input.click();
      return;
    }

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Allow photo library access to upload photos.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
      allowsEditing: false,
    });
    if (!result.canceled && result.assets?.[0]) {
      setPickedAsset(result.assets[0]);
      setUploadModalVisible(true);
    }
  };

  // ── Upload ────────────────────────────────────────────────────────────────

  const handleUpload = async () => {
    if (!pickedAsset) return;
    if (!form.description.trim()) {
      Alert.alert('Description required', 'Please add a short description for this photo.');
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();

      if (Platform.OS === 'web' && pickedAsset.file) {
        fd.append('image', pickedAsset.file, pickedAsset.name || 'photo.jpg');
      } else {
        const filename = pickedAsset.uri.split('/').pop();
        const match = /\.(\w+)$/.exec(filename);
        const type = match ? `image/${match[1]}` : 'image/jpeg';
        fd.append('image', { uri: pickedAsset.uri, name: filename, type });
      }

      fd.append('description', form.description.trim());
      fd.append('contextKeywords', JSON.stringify(
        form.keywords.split(',').map(k => k.trim()).filter(Boolean)
      ));
      fd.append('isCrisisApproved', String(form.isCrisisApproved));

      await uploadPhoto(patientId, fd);
      setUploadModalVisible(false);
      setPickedAsset(null);
      setForm(EMPTY_FORM);
      await loadPhotos();
    } catch (err) {
      Alert.alert('Upload failed', err.message || 'Please try again.');
    } finally {
      setUploading(false);
    }
  };

  // ── Edit ──────────────────────────────────────────────────────────────────

  const openEdit = (photo) => {
    setEditingPhoto(photo);
    setEditForm({
      description: photo.description,
      keywords: photo.contextKeywords.join(', '),
      isCrisisApproved: photo.isCrisisApproved,
    });
    setEditModalVisible(true);
  };

  const handleSaveEdit = async () => {
    if (!editingPhoto) return;
    setSaving(true);
    try {
      await updatePhoto(patientId, editingPhoto.id, {
        description: editForm.description.trim(),
        contextKeywords: editForm.keywords.split(',').map(k => k.trim()).filter(Boolean),
        isCrisisApproved: editForm.isCrisisApproved,
      });
      setEditModalVisible(false);
      await loadPhotos();
    } catch (err) {
      Alert.alert('Save failed', err.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (photo) => {
    Alert.alert(
      'Delete photo',
      `Remove "${photo.description || 'this photo'}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deletePhoto(patientId, photo.id);
              await loadPhotos();
            } catch {
              Alert.alert('Error', 'Could not delete photo.');
            }
          },
        },
      ]
    );
  };

  // ── Render ────────────────────────────────────────────────────────────────

  const renderPhoto = ({ item }) => (
    <TouchableOpacity style={styles.photoCard} onPress={() => openEdit(item)} activeOpacity={0.85}>
      <Image
        source={{ uri: resolveImageUrl(item.imageUrl) }}
        style={styles.photoThumb}
        resizeMode="cover"
      />
      {item.isCrisisApproved && (
        <View style={styles.crisisbadge}>
          <Ionicons name="heart" size={12} color="#fff" />
        </View>
      )}
      <LinearGradient
        colors={['transparent', 'rgba(0,0,0,0.72)']}
        style={styles.photoGradient}
      />
      <View style={styles.photoMeta}>
        <Text style={styles.photoDesc} numberOfLines={2}>{item.description || 'No description'}</Text>
        {item.contextKeywords.length > 0 && (
          <Text style={styles.photoKeywords} numberOfLines={1}>
            {item.contextKeywords.join(' · ')}
          </Text>
        )}
      </View>
      <View onStartShouldSetResponder={() => true} onTouchEnd={(e) => e.stopPropagation()}>
        <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDelete(item)} activeOpacity={0.8}>
          <Ionicons name="trash-outline" size={16} color="rgba(255,255,255,0.8)" />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#DFF0FF', '#EBF1FA']} style={StyleSheet.absoluteFillObject} />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Reminiscence Album</Text>
          <Text style={styles.headerSub}>
            {photos.length} photo{photos.length !== 1 ? 's' : ''} · {photos.filter(p => p.isCrisisApproved).length} crisis-approved
          </Text>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={pickImage} activeOpacity={0.85}>
          <LinearGradient colors={colors.gradientPrimary} style={styles.addBtnGrad}>
            <Ionicons name="add" size={22} color="#fff" />
            <Text style={styles.addBtnText}>Add Photo</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>

      {/* Legend */}
      <View style={styles.legend}>
        <Ionicons name="heart" size={14} color={colors.danger} />
        <Text style={styles.legendText}>Heart badge = shown during SOS crisis</Text>
        <Ionicons name="sparkles" size={14} color={colors.primary} />
        <Text style={styles.legendText}>All photos can trigger AI memory prompts</Text>
      </View>

      {/* Grid */}
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 60 }} />
      ) : photos.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="images-outline" size={72} color={colors.textLight} />
          <Text style={styles.emptyTitle}>No photos yet</Text>
          <Text style={styles.emptyBody}>
            Upload personal photos from the patient's life — the AI will use them to spark memories during conversations.
          </Text>
          <TouchableOpacity style={styles.emptyAddBtn} onPress={pickImage} activeOpacity={0.85}>
            <Text style={styles.emptyAddBtnText}>Upload First Photo</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={photos}
          renderItem={renderPhoto}
          keyExtractor={item => item.id}
          numColumns={2}
          contentContainerStyle={styles.grid}
          showsVerticalScrollIndicator={false}
          columnWrapperStyle={styles.row}
        />
      )}

      {/* ── Upload Modal ── */}
      <Modal visible={uploadModalVisible} animationType="slide" transparent onRequestClose={() => setUploadModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Add Photo</Text>

            {pickedAsset && (
              <Image source={{ uri: pickedAsset.uri }} style={styles.previewImage} resizeMode="cover" />
            )}

            <Text style={styles.fieldLabel}>Description *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Wedding day in 1978"
              placeholderTextColor={colors.textLight}
              value={form.description}
              onChangeText={(v) => setForm(f => ({ ...f, description: v }))}
            />

            <Text style={styles.fieldLabel}>Keywords (comma-separated)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. wedding, family, Tel Aviv"
              placeholderTextColor={colors.textLight}
              value={form.keywords}
              onChangeText={(v) => setForm(f => ({ ...f, keywords: v }))}
            />

            <View style={styles.toggleRow}>
              <View style={styles.toggleInfo}>
                <Ionicons name="heart" size={18} color={colors.danger} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.toggleLabel}>Show during crisis (SOS)</Text>
                  <Text style={styles.toggleSub}>Carousel shown when SOS is triggered</Text>
                </View>
              </View>
              <Switch
                value={form.isCrisisApproved}
                onValueChange={(v) => setForm(f => ({ ...f, isCrisisApproved: v }))}
                trackColor={{ true: colors.danger, false: colors.border }}
                thumbColor={form.isCrisisApproved ? '#fff' : colors.textLight}
              />
            </View>

            <TouchableOpacity
              style={[styles.submitBtn, uploading && { opacity: 0.6 }]}
              onPress={handleUpload}
              disabled={uploading}
              activeOpacity={0.85}
            >
              <LinearGradient colors={colors.gradientPrimary} style={styles.submitBtnGrad}>
                {uploading
                  ? <ActivityIndicator color="#fff" size="small" />
                  : <Text style={styles.submitBtnText}>Upload Photo</Text>
                }
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => { setUploadModalVisible(false); setPickedAsset(null); setForm(EMPTY_FORM); }}
              activeOpacity={0.7}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Edit Modal ── */}
      <Modal visible={editModalVisible} animationType="slide" transparent onRequestClose={() => setEditModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Edit Photo</Text>

            {editingPhoto && (
              <Image
                source={{ uri: resolveImageUrl(editingPhoto.imageUrl) }}
                style={styles.previewImage}
                resizeMode="cover"
              />
            )}

            <Text style={styles.fieldLabel}>Description</Text>
            <TextInput
              style={styles.input}
              placeholder="Short description"
              placeholderTextColor={colors.textLight}
              value={editForm.description}
              onChangeText={(v) => setEditForm(f => ({ ...f, description: v }))}
            />

            <Text style={styles.fieldLabel}>Keywords (comma-separated)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. army, uniform, friends"
              placeholderTextColor={colors.textLight}
              value={editForm.keywords}
              onChangeText={(v) => setEditForm(f => ({ ...f, keywords: v }))}
            />

            <View style={styles.toggleRow}>
              <View style={styles.toggleInfo}>
                <Ionicons name="heart" size={18} color={colors.danger} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.toggleLabel}>Show during crisis (SOS)</Text>
                  <Text style={styles.toggleSub}>Carousel shown when SOS is triggered</Text>
                </View>
              </View>
              <Switch
                value={editForm.isCrisisApproved}
                onValueChange={(v) => setEditForm(f => ({ ...f, isCrisisApproved: v }))}
                trackColor={{ true: colors.danger, false: colors.border }}
                thumbColor={editForm.isCrisisApproved ? '#fff' : colors.textLight}
              />
            </View>

            <TouchableOpacity
              style={[styles.submitBtn, saving && { opacity: 0.6 }]}
              onPress={handleSaveEdit}
              disabled={saving}
              activeOpacity={0.85}
            >
              <LinearGradient colors={colors.gradientPrimary} style={styles.submitBtnGrad}>
                {saving
                  ? <ActivityIndicator color="#fff" size="small" />
                  : <Text style={styles.submitBtnText}>Save Changes</Text>
                }
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => setEditModalVisible(false)}
              activeOpacity={0.7}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const CARD_SIZE = 172;

const styles = StyleSheet.create({
  container: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 10,
  },
  headerTitle: { fontSize: 22, fontWeight: '800', color: colors.text },
  headerSub: { fontSize: 13, color: colors.textMuted, marginTop: 2 },

  addBtn: { borderRadius: 14, overflow: 'hidden' },
  addBtnGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },

  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingBottom: 12,
    flexWrap: 'wrap',
  },
  legendText: { fontSize: 12, color: colors.textMuted },

  grid: { paddingHorizontal: 16, paddingBottom: 32 },
  row: { gap: 12, marginBottom: 12 },

  photoCard: {
    width: CARD_SIZE,
    height: CARD_SIZE,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: colors.border,
  },
  photoThumb: { width: '100%', height: '100%', position: 'absolute' },
  photoGradient: { position: 'absolute', bottom: 0, left: 0, right: 0, height: CARD_SIZE * 0.6 },
  photoMeta: { position: 'absolute', bottom: 10, left: 10, right: 34 },
  photoDesc: { fontSize: 13, fontWeight: '700', color: '#fff', lineHeight: 18 },
  photoKeywords: { fontSize: 11, color: 'rgba(255,255,255,0.65)', marginTop: 2 },
  crisisbadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: colors.danger,
    borderRadius: 12,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  deleteBtn: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 10,
    padding: 6,
  },

  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, gap: 12 },
  emptyTitle: { fontSize: 22, fontWeight: '700', color: colors.text },
  emptyBody: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
  emptyAddBtn: {
    marginTop: 8,
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 32,
  },
  emptyAddBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    paddingBottom: 40,
  },
  modalHandle: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: 20,
  },
  modalTitle: { fontSize: 22, fontWeight: '800', color: colors.text, marginBottom: 16 },

  previewImage: {
    width: '100%',
    height: 180,
    borderRadius: 16,
    marginBottom: 16,
    backgroundColor: colors.borderLight,
  },

  fieldLabel: { fontSize: 13, fontWeight: '700', color: colors.textMuted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.6 },
  input: {
    backgroundColor: colors.background,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontSize: 16,
    color: colors.text,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },

  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.dangerLight,
    borderRadius: 16,
    padding: 14,
    marginBottom: 20,
    gap: 12,
  },
  toggleInfo: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  toggleLabel: { fontSize: 15, fontWeight: '700', color: colors.text },
  toggleSub: { fontSize: 12, color: colors.textMuted, marginTop: 1 },

  submitBtn: { borderRadius: 16, overflow: 'hidden', marginBottom: 10 },
  submitBtnGrad: { paddingVertical: 16, alignItems: 'center' },
  submitBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },

  cancelBtn: { alignItems: 'center', paddingVertical: 10 },
  cancelBtnText: { color: colors.textMuted, fontSize: 16, fontWeight: '600' },
});
