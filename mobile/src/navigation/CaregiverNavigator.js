import React, { useState, useEffect } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../context/AppContext';
import { getAlerts, getLocationBreaches } from '../services/api';

import HistoryScreen from '../screens/caregiver/HistoryScreen';
import HistoryDetailScreen from '../screens/caregiver/HistoryDetailScreen';
import ContextScreen from '../screens/caregiver/ContextScreen';
import AlertsScreen from '../screens/caregiver/AlertsScreen';
import SafeZonesScreen from '../screens/caregiver/SafeZonesScreen';
import InsightsScreen from '../screens/caregiver/InsightsScreen';
import PatientStatusRail from '../components/PatientStatusRail';
import { colors } from '../constants/colors';

const Tab = createBottomTabNavigator();
const HistoryStack = createNativeStackNavigator();

function BackToRoleButton() {
  const { clearPatient } = useApp();
  const navigation = useNavigation();
  const handlePress = async () => {
    await clearPatient();
    navigation.getParent('CaregiverStack')?.navigate('PatientList');
  };
  return (
    <TouchableOpacity onPress={handlePress} style={styles.backButton} activeOpacity={0.7}>
      <Ionicons name="chevron-back" size={16} color="rgba(255,255,255,0.9)" />
      <Text style={styles.backButtonText}>Patients</Text>
    </TouchableOpacity>
  );
}

function SettingsButton() {
  const navigation = useNavigation();
  return (
    <TouchableOpacity
      onPress={() => navigation.getParent('CaregiverStack')?.navigate('Settings')}
      style={styles.settingsButton}
      activeOpacity={0.7}
    >
      <Ionicons name="settings-outline" size={22} color="rgba(255,255,255,0.9)" />
    </TouchableOpacity>
  );
}

function TabIcon({ name, label, focused, badge }) {
  return (
    <View style={styles.tabIconContainer}>
      {focused && (
        <LinearGradient
          colors={['rgba(58,123,213,0.15)', 'rgba(58,123,213,0.05)']}
          style={styles.tabActiveBackground}
        />
      )}
      <View>
        <Ionicons
          name={focused ? name : `${name}-outline`}
          size={22}
          color={focused ? colors.primary : colors.textLight}
        />
        {badge > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
          </View>
        )}
      </View>
      <Text style={[styles.tabLabel, focused && styles.tabLabelFocused]}>{label}</Text>
      {focused && <View style={styles.tabActiveDot} />}
    </View>
  );
}

function HistoryStackNavigator() {
  return (
    <HistoryStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.primaryDark },
        headerTintColor: colors.white,
        headerTitleStyle: { fontWeight: '700', fontSize: 18, color: colors.white },
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <HistoryStack.Screen
        name="HistoryList"
        component={HistoryScreen}
        options={{
          title: 'Conversation History',
          headerLeft: () => <BackToRoleButton />,
          headerRight: () => <SettingsButton />,
        }}
      />
      <HistoryStack.Screen
        name="HistoryDetail"
        component={HistoryDetailScreen}
        options={{ title: 'Conversation' }}
      />
    </HistoryStack.Navigator>
  );
}

export default function CaregiverNavigator() {
  const { patientId } = useApp();
  const [alertBadge, setAlertBadge] = useState(0);

  useEffect(() => {
    const fetchCount = async () => {
      try {
        const [sos, breaches] = await Promise.all([
          getAlerts().catch(() => []),
          getLocationBreaches(patientId).catch(() => []),
        ]);
        const sosList = Array.isArray(sos) ? sos : sos.alerts || [];
        const breachList = Array.isArray(breaches) ? breaches : [];
        const active = [...sosList, ...breachList].filter(a => !a.resolved).length;
        setAlertBadge(active);
      } catch {}
    };
    fetchCount();
    const t = setInterval(fetchCount, 30000);
    return () => clearInterval(t);
  }, [patientId]);

  return (
    <View style={styles.root}>
      <PatientStatusRail />
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarStyle: styles.tabBar,
          tabBarShowLabel: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarBackground: () => (
            <View style={StyleSheet.absoluteFillObject}>
              <LinearGradient
                colors={['#FFFFFF', '#F4F8FF']}
                style={StyleSheet.absoluteFillObject}
              />
            </View>
          ),
        }}
      >
        <Tab.Screen
          name="History"
          component={HistoryStackNavigator}
          options={{
            tabBarIcon: ({ focused }) => (
              <TabIcon name="chatbubble-ellipses" label="History" focused={focused} />
            ),
          }}
        />
        <Tab.Screen
          name="Context"
          component={ContextScreen}
          options={{
            headerShown: true,
            headerTitle: 'Patient Profile',
            headerStyle: { backgroundColor: colors.primaryDark },
            headerTintColor: colors.white,
            headerTitleStyle: { fontWeight: '700', fontSize: 18, color: colors.white },
            headerLeft: () => <BackToRoleButton />,
            headerRight: () => <SettingsButton />,
            tabBarIcon: ({ focused }) => (
              <TabIcon name="person-circle" label="Profile" focused={focused} />
            ),
          }}
        />
        <Tab.Screen
          name="Alerts"
          component={AlertsScreen}
          options={{
            headerShown: true,
            headerTitle: 'Alerts',
            headerStyle: { backgroundColor: colors.primaryDark },
            headerTintColor: colors.white,
            headerTitleStyle: { fontWeight: '700', fontSize: 18, color: colors.white },
            headerLeft: () => <BackToRoleButton />,
            headerRight: () => <SettingsButton />,
            tabBarIcon: ({ focused }) => (
              <TabIcon name="notifications" label="Alerts" focused={focused} badge={alertBadge} />
            ),
          }}
        />
        <Tab.Screen
          name="SafeZones"
          component={SafeZonesScreen}
          options={{
            headerShown: true,
            headerTitle: 'Safe Zones',
            headerStyle: { backgroundColor: colors.primaryDark },
            headerTintColor: colors.white,
            headerTitleStyle: { fontWeight: '700', fontSize: 18, color: colors.white },
            headerLeft: () => <BackToRoleButton />,
            headerRight: () => <SettingsButton />,
            tabBarIcon: ({ focused }) => (
              <TabIcon name="map" label="Zones" focused={focused} />
            ),
          }}
        />
        <Tab.Screen
          name="Insights"
          component={InsightsScreen}
          options={{
            headerShown: true,
            headerTitle: 'Patient Insights',
            headerStyle: { backgroundColor: colors.primaryDark },
            headerTintColor: colors.white,
            headerTitleStyle: { fontWeight: '700', fontSize: 18, color: colors.white },
            headerLeft: () => <BackToRoleButton />,
            headerRight: () => <SettingsButton />,
            tabBarIcon: ({ focused }) => (
              <TabIcon name="bar-chart" label="Insights" focused={focused} />
            ),
          }}
        />
      </Tab.Navigator>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  backButtonText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 15,
    fontWeight: '600',
  },
  settingsButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tabBar: {
    backgroundColor: 'transparent',
    borderTopWidth: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: 82,
    paddingBottom: 12,
    paddingTop: 6,
    shadowColor: '#1C2B3A',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 28,
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  tabIconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
    paddingHorizontal: 14,
    paddingBottom: 2,
    position: 'relative',
    borderRadius: 16,
    overflow: 'hidden',
  },
  tabActiveBackground: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 16,
  },
  tabActiveDot: {
    position: 'absolute',
    bottom: -6,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.primary,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#fff',
  },
  tabLabel: {
    fontSize: 10,
    color: colors.textLight,
    marginTop: 2,
    fontWeight: '500',
    letterSpacing: 0.2,
  },
  tabLabelFocused: {
    color: colors.primary,
    fontWeight: '700',
  },
});
