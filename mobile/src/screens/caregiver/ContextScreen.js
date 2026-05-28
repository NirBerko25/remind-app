import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Switch,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { colors } from '../../constants/colors';
import { getContext, updateContext } from '../../services/api';
import AlbumScreen from './AlbumScreen';

// Section label above each card group
function SectionLabel({ title, icon }) {
  return (
    <View style={styles.sectionLabel}>
      <Ionicons name={icon} size={12} color={colors.textMuted} />
      <Text style={styles.sectionLabelText}>{title.toUpperCase()}</Text>
    </View>
  );
}

// White rounded card wrapper — auto-inserts hairline dividers between children
function FormCard({ children }) {
  const arr = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.formCard}>
      {arr.map((child, i) => (
        <View key={i}>
          {i > 0 && <View style={styles.cardDivider} />}
          {child}
        </View>
      ))}
    </View>
  );
}

// Single input row inside a card (label above, input below)
function CardField({ label, children }) {
  return (
    <View style={styles.cardField}>
      {!!label && <Text style={styles.cardFieldLabel}>{label}</Text>}
      {children}
    </View>
  );
}

// Focused-aware text input
function FocusInput({ style, multiline, ...props }) {
  const [focused, setFocused] = React.useState(false);
  return (
    <TextInput
      {...props}
      style={[
        styles.cardInput,
        multiline && styles.cardTextArea,
        focused && styles.cardInputFocused,
        style,
      ]}
      multiline={multiline}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    />
  );
}

function ListItemRow({ value, onRemove, index }) {
  return (
    <View style={styles.listItemRow}>
      <Text style={styles.listItemText} numberOfLines={2}>{value}</Text>
      <TouchableOpacity
        style={styles.removeBtn}
        onPress={() => onRemove(index)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Ionicons name="close" size={14} color={colors.danger} />
      </TouchableOpacity>
    </View>
  );
}

function AddItemRow({ placeholder, onAdd }) {
  const [value, setValue] = useState('');
  const handleAdd = () => {
    if (value.trim()) { onAdd(value.trim()); setValue(''); }
  };
  return (
    <View style={styles.addRow}>
      <TextInput
        style={styles.addInput}
        value={value}
        onChangeText={setValue}
        placeholder={placeholder}
        placeholderTextColor={colors.textLight}
        onSubmitEditing={handleAdd}
        returnKeyType="done"
      />
      <TouchableOpacity
        onPress={handleAdd}
        disabled={!value.trim()}
        style={[styles.addBtn, !value.trim() && styles.addBtnDisabled]}
      >
        <Text style={[styles.addBtnText, !value.trim() && styles.addBtnTextDisabled]}>Add</Text>
      </TouchableOpacity>
    </View>
  );
}

function FamilyMemberRow({ member, onRemove, index }) {
  return (
    <View style={styles.listItemRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.listItemText}>{member.name}</Text>
        <Text style={styles.listItemSub}>{member.relation}</Text>
      </View>
      <TouchableOpacity
        style={styles.removeBtn}
        onPress={() => onRemove(index)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Ionicons name="close" size={14} color={colors.danger} />
      </TouchableOpacity>
    </View>
  );
}

function AddFamilyRow({ onAdd }) {
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const canAdd = name.trim().length > 0 && relation.trim().length > 0;
  const handleAdd = () => {
    if (!canAdd) return;
    onAdd({ name: name.trim(), relation: relation.trim() });
    setName('');
    setRelation('');
  };
  return (
    <View style={styles.addFamilyBlock}>
      <TextInput
        style={styles.addFamilyInput}
        value={name}
        onChangeText={setName}
        placeholder="Name"
        placeholderTextColor={colors.textLight}
        returnKeyType="next"
      />
      <TextInput
        style={styles.addFamilyInput}
        value={relation}
        onChangeText={setRelation}
        placeholder="Role (e.g. Son, Daughter)"
        placeholderTextColor={colors.textLight}
        returnKeyType="done"
        onSubmitEditing={handleAdd}
      />
      <TouchableOpacity
        onPress={handleAdd}
        activeOpacity={0.8}
        style={[styles.addFamilyBtn, !canAdd && styles.addFamilyBtnDisabled]}
      >
        <Ionicons name="person-add-outline" size={16} color={canAdd ? colors.primary : colors.textLight} />
        <Text style={[styles.addFamilyBtnText, !canAdd && { color: colors.textLight }]}>Add person</Text>
      </TouchableOpacity>
    </View>
  );
}

const DEFAULT_CONTEXT = {
  name: '', age: '', gender: '',
  language: 'he',
  dailyRoutine: '', wakeSleepTimes: '', dietaryNotes: '', physicalLimitations: '',
  medications: [],
  familyMembers: [],
  personalityNotes: '', calmPhrases: '',
  favoriteTopics: [], avoidTopics: [],
  baselineRules: '',
  notes: '',
  favoriteSong: '',
  homeCards: { medications: true, family: true, routine: true, notes: true },
};

const TABS = [
  { key: 'profile',  label: 'Profile',    icon: 'person-outline' },
  { key: 'daily',    label: 'Daily Life', icon: 'time-outline' },
  { key: 'family',   label: 'Family',     icon: 'people-outline' },
  { key: 'care',     label: 'Care Notes', icon: 'heart-outline' },
  { key: 'display',  label: 'Display',    icon: 'eye-outline' },
  { key: 'album',    label: 'Album',      icon: 'images-outline' },
];

export default function ContextScreen() {
  const { patientId } = useApp();
  const [context, setContext] = useState(DEFAULT_CONTEXT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [activeTab, setActiveTab] = useState('profile');
  const originalContextRef = useRef(null);
  const saveSuccessTimerRef = useRef(null);

  useEffect(() => { loadContext(); }, [patientId]);

  useEffect(() => {
    return () => { clearTimeout(saveSuccessTimerRef.current); };
  }, []);

  const loadContext = async () => {
    try {
      setError(null);
      setLoading(true);
      const data = await getContext(patientId);
      const normalized = {
        name: data.name || '',
        age: data.age ? String(data.age) : '',
        gender: data.gender || '',
        language: data.language || 'he',
        dailyRoutine: data.dailyRoutine || data.daily_routine || '',
        wakeSleepTimes: data.wakeSleepTimes || data.wake_sleep_times || '',
        dietaryNotes: data.dietaryNotes || data.dietary_notes || '',
        physicalLimitations: data.physicalLimitations || data.physical_limitations || '',
        medications: Array.isArray(data.medications)
          ? data.medications.map((m) =>
              typeof m === 'string' ? m : [m.name, m.dosage, m.time].filter(Boolean).join(' ')
            )
          : [],
        familyMembers: Array.isArray(data.family) ? data.family : [],
        personalityNotes: data.personalityNotes || data.personality_notes || '',
        calmPhrases: data.calmPhrases || data.calm_phrases || '',
        favoriteTopics: Array.isArray(data.favoriteTopics || data.favorite_topics)
          ? (data.favoriteTopics || data.favorite_topics) : [],
        avoidTopics: Array.isArray(data.avoidTopics || data.avoid_topics)
          ? (data.avoidTopics || data.avoid_topics) : [],
        baselineRules: data.baselineRules || data.baseline_rules || '',
        notes: data.notes || '',
        favoriteSong: data.favoriteSong || '',
        homeCards: data.homeCards || { medications: true, family: true, routine: true, notes: true },
      };
      setContext(normalized);
      originalContextRef.current = JSON.stringify(normalized);
      setIsDirty(false);
    } catch (err) {
      setError('Could not load patient profile. Check your connection.');
      console.error('ContextScreen load error:', err);
    } finally {
      setLoading(false);
    }
  };

  const updateField = (field, value) => {
    setContext((prev) => {
      const updated = { ...prev, [field]: value };
      setIsDirty(JSON.stringify(updated) !== originalContextRef.current);
      return updated;
    });
    setSaveSuccess(false);
  };

  const handleSave = async () => {
    if (!isDirty) return;
    try {
      setSaving(true);
      setError(null);
      await updateContext(patientId, {
        ...context,
        family: context.familyMembers,
        age: context.age ? parseInt(context.age, 10) : undefined,
        gender: context.gender || null,
        wakeSleepTimes: context.wakeSleepTimes || null,
        dietaryNotes: context.dietaryNotes || null,
        physicalLimitations: context.physicalLimitations || null,
        personalityNotes: context.personalityNotes || null,
        calmPhrases: context.calmPhrases || null,
        favoriteTopics: context.favoriteTopics,
        avoidTopics: context.avoidTopics,
        favoriteSong: context.favoriteSong || null,
        homeCards: context.homeCards,
      });
      originalContextRef.current = JSON.stringify(context);
      setIsDirty(false);
      setSaveSuccess(true);
      saveSuccessTimerRef.current = setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      setError('Could not save changes. Please try again.');
      Alert.alert('Save Failed', 'Could not save changes. Please try again.');
      console.error('ContextScreen save error:', err);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading patient profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={90}
      >
        {/* ── Profile hero ── */}
        <LinearGradient
          colors={colors.gradientHeader}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.profileHero}
        >
          <View style={styles.profileAvatar}>
            <Ionicons name="person" size={26} color={colors.primaryDark} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.profileHeroName} numberOfLines={1}>
              {context.name || 'Patient Profile'}
            </Text>
            {!!context.age && (
              <Text style={styles.profileHeroSub}>Age {context.age}</Text>
            )}
          </View>
          {/* Status badges */}
          {isDirty && (
            <View style={styles.heroBadgeDirty}>
              <Text style={styles.heroBadgeText}>Unsaved</Text>
            </View>
          )}
          {saveSuccess && (
            <View style={styles.heroBadgeSaved}>
              <Ionicons name="checkmark-circle" size={13} color="#166534" />
              <Text style={[styles.heroBadgeText, { color: '#166534' }]}>Saved</Text>
            </View>
          )}
        </LinearGradient>

        {/* ── Tab bar ── */}
        <View style={styles.tabBar}>
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tabItem, active && styles.tabItemActive]}
                onPress={() => setActiveTab(tab.key)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={active ? tab.icon.replace('-outline', '') : tab.icon}
                  size={16}
                  color={active ? colors.primary : colors.textLight}
                />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Error banner */}
        {error && (
          <View style={styles.errorBanner}>
            <Ionicons name="warning-outline" size={14} color="#991B1B" />
            <Text style={styles.errorBannerText}>{error}</Text>
          </View>
        )}

        {/* ── Album tab — bypasses outer ScrollView (has its own FlatList) ── */}
        {activeTab === 'album' && <AlbumScreen />}

        {/* ── All other tab content ── */}
        <ScrollView
          style={[styles.scroll, activeTab === 'album' && { display: 'none' }]}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── PROFILE tab ── */}
          {activeTab === 'profile' && (
            <>
              <SectionLabel title="Basic Information" icon="person-outline" />
              <FormCard>
                <CardField label="Full Name">
                  <FocusInput
                    value={context.name}
                    onChangeText={(v) => updateField('name', v)}
                    placeholder="Patient's full name"
                    placeholderTextColor={colors.textLight}
                    returnKeyType="next"
                  />
                </CardField>
                <CardField label="Age">
                  <FocusInput
                    value={context.age}
                    onChangeText={(v) => updateField('age', v)}
                    placeholder="e.g. 78"
                    placeholderTextColor={colors.textLight}
                    keyboardType="numeric"
                    returnKeyType="done"
                  />
                </CardField>
              </FormCard>

              <SectionLabel title="Gender" icon="male-female-outline" />
              <FormCard>
                {['Male', 'Female', 'Other'].map((g) => (
                  <TouchableOpacity
                    key={g}
                    style={styles.langRow}
                    onPress={() => updateField('gender', context.gender === g ? '' : g)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.langRowText}>{g}</Text>
                    {context.gender === g && (
                      <Ionicons name="checkmark" size={18} color={colors.primary} />
                    )}
                  </TouchableOpacity>
                ))}
              </FormCard>

              <SectionLabel title="Speaking Language" icon="globe-outline" />
              <FormCard>
                <TouchableOpacity style={styles.langRow} onPress={() => updateField('language', 'he')} activeOpacity={0.7}>
                  <Text style={styles.langRowText}>עברית — Hebrew</Text>
                  {context.language === 'he' && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                </TouchableOpacity>
                <TouchableOpacity style={styles.langRow} onPress={() => updateField('language', 'en')} activeOpacity={0.7}>
                  <Text style={styles.langRowText}>English</Text>
                  {context.language === 'en' && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                </TouchableOpacity>
              </FormCard>
              <Text style={styles.hint}>The AI assistant will speak in this language.</Text>
            </>
          )}

          {/* ── DAILY LIFE tab ── */}
          {activeTab === 'daily' && (
            <>
              <SectionLabel title="Daily Routine" icon="time-outline" />
              <FormCard>
                <CardField>
                  <FocusInput
                    value={context.dailyRoutine}
                    onChangeText={(v) => updateField('dailyRoutine', v)}
                    placeholder="Describe their typical day — morning rituals, meals, activities, rest times..."
                    placeholderTextColor={colors.textLight}
                    multiline
                    numberOfLines={6}
                    textAlignVertical="top"
                  />
                </CardField>
              </FormCard>

              <SectionLabel title="Wake & Sleep Times" icon="moon-outline" />
              <FormCard>
                <CardField>
                  <FocusInput
                    value={context.wakeSleepTimes}
                    onChangeText={(v) => updateField('wakeSleepTimes', v)}
                    placeholder="e.g. Wakes at 7:00am, nap after lunch, in bed by 9:00pm"
                    placeholderTextColor={colors.textLight}
                    returnKeyType="done"
                  />
                </CardField>
              </FormCard>

              <SectionLabel title="Dietary Notes" icon="nutrition-outline" />
              <FormCard>
                <CardField>
                  <FocusInput
                    value={context.dietaryNotes}
                    onChangeText={(v) => updateField('dietaryNotes', v)}
                    placeholder="e.g. Diabetic diet, no salt, soft foods only, allergic to nuts"
                    placeholderTextColor={colors.textLight}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                  />
                </CardField>
              </FormCard>

              <SectionLabel title="Physical Limitations" icon="accessibility-outline" />
              <FormCard>
                <CardField>
                  <FocusInput
                    value={context.physicalLimitations}
                    onChangeText={(v) => updateField('physicalLimitations', v)}
                    placeholder="e.g. Uses a walker, hard of hearing on the left, vision impaired"
                    placeholderTextColor={colors.textLight}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                  />
                </CardField>
              </FormCard>

              <SectionLabel title="Medications" icon="medical-outline" />
              <FormCard>
                {context.medications.length === 0 && (
                  <View style={styles.emptyCardRow}>
                    <Text style={styles.emptyCardText}>No medications added</Text>
                  </View>
                )}
                {context.medications.map((med, index) => (
                  <ListItemRow
                    key={index}
                    value={med}
                    index={index}
                    onRemove={(i) => updateField('medications', context.medications.filter((_, k) => k !== i))}
                  />
                ))}
                <CardField>
                  <AddItemRow
                    placeholder="Add medication (e.g. Aricept 10mg daily)"
                    onAdd={(v) => updateField('medications', [...context.medications, v])}
                  />
                </CardField>
              </FormCard>

              <SectionLabel title="Favorite Song" icon="musical-notes-outline" />
              <FormCard>
                <CardField label="Song name">
                  <FocusInput
                    value={context.favoriteSong}
                    onChangeText={(v) => updateField('favoriteSong', v)}
                    placeholder="e.g. Yesterday by The Beatles"
                    placeholderTextColor={colors.textLight}
                    returnKeyType="done"
                  />
                </CardField>
              </FormCard>
              <Text style={styles.hint}>Played automatically during SOS alerts.</Text>
            </>
          )}

          {/* ── FAMILY tab ── */}
          {activeTab === 'family' && (
            <>
              <SectionLabel title="Family Members & Relations" icon="people-outline" />
              <FormCard>
                {context.familyMembers.length === 0 && (
                  <View style={styles.emptyCardRow}>
                    <Text style={styles.emptyCardText}>No relations added yet</Text>
                  </View>
                )}
                {context.familyMembers.map((member, index) => (
                  <FamilyMemberRow
                    key={index}
                    member={member}
                    index={index}
                    onRemove={(i) => updateField('familyMembers', context.familyMembers.filter((_, k) => k !== i))}
                  />
                ))}
                <AddFamilyRow
                  onAdd={(v) => updateField('familyMembers', [...context.familyMembers, v])}
                />
              </FormCard>
            </>
          )}

          {/* ── CARE NOTES tab ── */}
          {activeTab === 'care' && (
            <>
              <SectionLabel title="About Them" icon="person-circle-outline" />
              <FormCard>
                <CardField>
                  <FocusInput
                    value={context.personalityNotes}
                    onChangeText={(v) => updateField('personalityNotes', v)}
                    placeholder="Who are they? Describe their personality, life story, career, passions, what makes them unique — the more the AI knows, the more personal the conversations..."
                    placeholderTextColor={colors.textLight}
                    multiline
                    numberOfLines={5}
                    textAlignVertical="top"
                  />
                </CardField>
              </FormCard>

              <SectionLabel title="What Comforts Them" icon="heart-outline" />
              <FormCard>
                <CardField>
                  <FocusInput
                    value={context.calmPhrases}
                    onChangeText={(v) => updateField('calmPhrases', v)}
                    placeholder={'Phrases, words, or topics that calm or reassure them.\ne.g. "You are safe and loved", talking about the garden, humming old songs'}
                    placeholderTextColor={colors.textLight}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                  />
                </CardField>
              </FormCard>

              <SectionLabel title="Topics They Love" icon="chatbubble-ellipses-outline" />
              <Text style={styles.hint}>The AI will naturally bring these up in conversation.</Text>
              <FormCard>
                {context.favoriteTopics.length === 0 && (
                  <View style={styles.emptyCardRow}>
                    <Text style={styles.emptyCardText}>No topics added yet</Text>
                  </View>
                )}
                {context.favoriteTopics.map((topic, index) => (
                  <ListItemRow
                    key={index}
                    value={topic}
                    index={index}
                    onRemove={(i) => updateField('favoriteTopics', context.favoriteTopics.filter((_, k) => k !== i))}
                  />
                ))}
                <CardField>
                  <AddItemRow
                    placeholder="e.g. Grandchildren, cooking, old movies, gardening"
                    onAdd={(v) => updateField('favoriteTopics', [...context.favoriteTopics, v])}
                  />
                </CardField>
              </FormCard>

              <SectionLabel title="Topics to Avoid" icon="ban-outline" />
              <Text style={styles.hint}>The AI will never raise these subjects.</Text>
              <FormCard>
                {context.avoidTopics.length === 0 && (
                  <View style={styles.emptyCardRow}>
                    <Text style={styles.emptyCardText}>No topics added yet</Text>
                  </View>
                )}
                {context.avoidTopics.map((topic, index) => (
                  <ListItemRow
                    key={index}
                    value={topic}
                    index={index}
                    onRemove={(i) => updateField('avoidTopics', context.avoidTopics.filter((_, k) => k !== i))}
                  />
                ))}
                <CardField>
                  <AddItemRow
                    placeholder="e.g. Their late spouse, driving, money, recent losses"
                    onAdd={(v) => updateField('avoidTopics', [...context.avoidTopics, v])}
                  />
                </CardField>
              </FormCard>

              <SectionLabel title="Care Instructions" icon="shield-checkmark-outline" />
              <FormCard>
                <CardField>
                  <FocusInput
                    value={context.baselineRules}
                    onChangeText={(v) => updateField('baselineRules', v)}
                    placeholder={'Specific guidance for the AI.\ne.g. "Never correct her when she confuses names", "Always remind him he is safe at home", "Keep responses under 2 sentences"'}
                    placeholderTextColor={colors.textLight}
                    multiline
                    numberOfLines={5}
                    textAlignVertical="top"
                  />
                </CardField>
              </FormCard>
            </>
          )}

          {/* ── DISPLAY tab ── */}
          {activeTab === 'display' && (
            <>
              <SectionLabel title="Patient Home Screen" icon="phone-portrait-outline" />
              <View style={styles.displayHint}>
                <Ionicons name="information-circle-outline" size={15} color={colors.primary} />
                <Text style={styles.displayHintText}>
                  Choose which cards appear on {context.name || 'the patient'}'s home screen.
                </Text>
              </View>
              <FormCard>
                {[
                  { key: 'medications', label: 'Medications', sub: 'Today\'s medication list', icon: 'medical-outline', color: colors.primary },
                  { key: 'family',      label: 'Your Family',  sub: 'Family members & relations', icon: 'people-outline', color: colors.secondary },
                  { key: 'routine',     label: 'Routine',      sub: 'Daily schedule summary',     icon: 'time-outline',   color: colors.amber },
                  { key: 'notes',       label: 'Notes',        sub: 'Additional notes',           icon: 'document-text-outline', color: colors.textMuted },
                ].map(({ key, label, sub, icon, color }) => {
                  const enabled = context.homeCards?.[key] ?? true;
                  return (
                    <View key={key} style={styles.displayRow}>
                      <View style={[styles.displayIconWrap, { backgroundColor: `${color}18` }]}>
                        <Ionicons name={icon} size={18} color={color} />
                      </View>
                      <View style={styles.displayRowText}>
                        <Text style={styles.displayRowLabel}>{label}</Text>
                        <Text style={styles.displayRowSub}>{sub}</Text>
                      </View>
                      <Switch
                        value={enabled}
                        onValueChange={(val) =>
                          updateField('homeCards', { ...context.homeCards, [key]: val })
                        }
                        trackColor={{ false: colors.borderLight, true: `${colors.primary}55` }}
                        thumbColor={enabled ? colors.primary : colors.textLight}
                      />
                    </View>
                  );
                })}
              </FormCard>
              <Text style={styles.hint}>
                Disabled cards are hidden but still used by the AI assistant.
              </Text>
            </>
          )}

          {/* ── Save Button (all tabs) ── */}
          <TouchableOpacity
            onPress={handleSave}
            disabled={!isDirty || saving}
            activeOpacity={0.85}
            style={[styles.saveWrapper, (!isDirty || saving) && styles.saveWrapperDisabled]}
          >
            {isDirty && !saving ? (
              <LinearGradient
                colors={colors.gradientPrimary}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.saveBtn}
              >
                <Ionicons name="checkmark-circle" size={20} color={colors.white} />
                <Text style={styles.saveBtnText}>Save Changes</Text>
              </LinearGradient>
            ) : (
              <View style={[styles.saveBtn, styles.saveBtnInactive]}>
                {saving
                  ? <ActivityIndicator color={colors.primary} size="small" />
                  : <Text style={styles.saveBtnTextInactive}>All Changes Saved</Text>
                }
              </View>
            )}
          </TouchableOpacity>

          <View style={{ height: 32 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  loadingText: { marginTop: 12, fontSize: 17, color: colors.textMuted },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.dangerLight,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  errorBannerText: { fontSize: 12, color: '#991B1B', fontWeight: '500' },

  // Profile hero
  profileHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  profileAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileHeroName: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: 0.2,
  },
  profileHeroSub: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 1,
    fontWeight: '500',
  },
  heroBadgeDirty: {
    backgroundColor: '#FEF3C7',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  heroBadgeSaved: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  heroBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },

  // Tab bar
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.primaryLight,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: 4,
    paddingTop: 4,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    gap: 3,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    borderRadius: 8,
  },
  tabItemActive: {
    borderBottomColor: colors.primary,
    backgroundColor: 'rgba(58,123,213,0.08)',
  },
  tabLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: colors.textMuted,
    letterSpacing: 0.1,
  },
  tabLabelActive: {
    color: colors.primaryDark,
    fontWeight: '800',
  },

  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingTop: 8 },

  // Section labels
  sectionLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 24,
    marginBottom: 8,
    marginLeft: 4,
  },
  sectionLabelText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 0.9,
  },

  // Form card
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardDivider: {
    height: 1,
    backgroundColor: colors.borderLight,
    marginLeft: 16,
  },
  cardField: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  cardFieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
    marginBottom: 4,
    letterSpacing: 0.3,
  },
  cardInput: {
    fontSize: 16,
    color: colors.text,
    padding: 0,
    backgroundColor: 'transparent',
  },
  cardInputFocused: {
    borderBottomWidth: 2,
    borderBottomColor: colors.primary,
    paddingBottom: 4,
  },
  cardTextArea: {
    minHeight: 100,
    paddingTop: 2,
    lineHeight: 24,
  },

  // Empty state inside card
  emptyCardRow: {
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  emptyCardText: {
    fontSize: 14,
    color: colors.textLight,
    fontStyle: 'italic',
  },

  // List item inside card
  listItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 10,
  },
  listItemText: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
    lineHeight: 22,
    fontWeight: '500',
  },
  listItemSub: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 2,
  },
  removeBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Add medication row (inside card)
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addInput: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
    paddingVertical: 8,
    backgroundColor: 'transparent',
  },
  addBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: colors.primaryLight,
  },
  addBtnDisabled: { backgroundColor: 'transparent' },
  addBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  addBtnTextDisabled: { color: colors.textLight },

  // Add family/relations block
  addFamilyBlock: {
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  addFamilyInput: {
    backgroundColor: colors.background,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  addFamilyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primaryLight,
    borderRadius: 12,
    paddingVertical: 10,
    marginTop: 2,
  },
  addFamilyBtnDisabled: {
    backgroundColor: colors.borderLight,
  },
  addFamilyBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },

  // Language selector rows (iOS-style list)
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  langRowText: {
    fontSize: 16,
    color: colors.text,
    fontWeight: '500',
  },

  hint: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 6,
    marginLeft: 4,
    lineHeight: 18,
  },

  // Display tab
  displayHint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: colors.primaryLight,
    borderRadius: 14,
    padding: 12,
    marginTop: 8,
    marginBottom: 4,
  },
  displayHintText: {
    flex: 1,
    fontSize: 13,
    color: colors.primaryDark,
    lineHeight: 19,
  },
  displayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  displayIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  displayRowText: { flex: 1 },
  displayRowLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
  displayRowSub: { fontSize: 12, color: colors.textMuted, marginTop: 1 },

  // Save button
  saveWrapper: {
    marginTop: 32,
    borderRadius: 28,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  saveWrapperDisabled: { shadowOpacity: 0, elevation: 0 },
  saveBtn: {
    borderRadius: 28,
    paddingVertical: 17,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  saveBtnInactive: {
    backgroundColor: colors.borderLight,
  },
  saveBtnText: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.white,
    letterSpacing: 0.3,
  },
  saveBtnTextInactive: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.textMuted,
  },
});
