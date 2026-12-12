// Bottom tab bar: Home · My Health · Track · Insights · Profile,
// plus a floating teal "+" button that opens the Add / Upload sheet
// from any tab.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { ColorValue, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, shadow } from '../../src/design/tokens';

type IconName = keyof typeof Ionicons.glyphMap;

function tabIcon(name: IconName, focusedName: IconName) {
  // Expo SDK 58 passes the tab colour as a ColorValue (not always a plain string).
  return ({ color, focused, size }: { color: ColorValue; focused: boolean; size: number }) => (
    <Ionicons name={focused ? focusedName : name} size={size} color={color as string} />
  );
}

const TAB_BAR_HEIGHT = 56;

export default function TabsLayout() {
  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.inkMuted,
          tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            height: TAB_BAR_HEIGHT + insets.bottom,
            paddingTop: 6,
          },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: tabIcon('home-outline', 'home') }} />
        <Tabs.Screen
          name="health"
          options={{ title: 'My Health', tabBarIcon: tabIcon('folder-open-outline', 'folder-open') }}
        />
        <Tabs.Screen name="track" options={{ title: 'Track', tabBarIcon: tabIcon('pulse-outline', 'pulse') }} />
        <Tabs.Screen
          name="insights"
          options={{ title: 'Insights', tabBarIcon: tabIcon('sparkles-outline', 'sparkles') }}
        />
        <Tabs.Screen
          name="profile"
          options={{ title: 'Profile', tabBarIcon: tabIcon('person-circle-outline', 'person-circle') }}
        />
      </Tabs>

      <Pressable
        onPress={() => router.push('/upload')}
        accessibilityRole="button"
        accessibilityLabel="Add or upload a health record"
        style={({ pressed }) => [
          styles.fab,
          { bottom: TAB_BAR_HEIGHT + insets.bottom + 16 },
          pressed && { transform: [{ scale: 0.96 }] },
        ]}
      >
        <Ionicons name="add" size={32} color={colors.white} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 20,
    width: 60,
    height: 60,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
    shadowOpacity: 0.2,
    elevation: 6,
  },
});
