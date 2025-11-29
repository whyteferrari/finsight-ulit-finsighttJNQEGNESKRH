import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useEffect, useState, useRef } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from 'react-native';
import { API_BASE_URL } from './config';

interface BannerNotification {
  id: number;
  title: string;
  body: string;
  level?: 'soft' | 'mild' | 'heavy';
}

// 🔔 Global Notification Handler
import * as Notifications from "expo-notifications";
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const router = useRouter();

  const [banner, setBanner] = useState<BannerNotification | null>(null);
  const notificationQueue = useRef<BannerNotification[]>([]);
  const lastSeenIdRef = useRef<number | null>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const isShowingBanner = useRef(false);
  const isInitialLoad = useRef(true); // NEW: track first fetch

  const getBannerColor = (level?: BannerNotification['level']) => {
    switch (level) {
      case 'soft': return '#d4edda';
      case 'mild': return '#fff3cd';
      case 'heavy': return '#f8d7da';
      default: return '#00B14F';
    }
  };

  const fetchDatabaseNotifications = async () => {
    try {
      const userId = 1; // TODO: replace with actual logged-in user ID
      const res = await fetch(`${API_BASE_URL}/user-notifications?user_id=${userId}`);
      const data = await res.json();

      if (!Array.isArray(data)) return;

      if (data.length === 0) return;

      if (isInitialLoad.current) {
        // On first load, just set lastSeenIdRef to latest ID, skip showing banners
        const maxId = Math.max(...data.map((n: any) => n.id));
        lastSeenIdRef.current = maxId;
        isInitialLoad.current = false;
        return;
      }

      // Enqueue only new notifications
      data.forEach((notif: any) => {
        if (!lastSeenIdRef.current || notif.id > lastSeenIdRef.current) {
          notificationQueue.current.push({
            id: notif.id,
            title: notif.title,
            body: notif.message,
            level: notif.level,
          });
          lastSeenIdRef.current = Math.max(lastSeenIdRef.current || 0, notif.id);
        }
      });

      showNextBanner();
    } catch (err) {
      console.error('Error fetching notifications:', err);
    }
  };

  const showNextBanner = () => {
    if (isShowingBanner.current || notificationQueue.current.length === 0) return;

    const next = notificationQueue.current.shift();
    if (!next) return;

    isShowingBanner.current = true;
    setBanner(next);

    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 300,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start();

    setTimeout(() => {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 300,
        easing: Easing.in(Easing.ease),
        useNativeDriver: true,
      }).start(() => {
        setBanner(null);
        isShowingBanner.current = false;
        showNextBanner();
      });
    }, 5000);
  };

  const handleBannerPress = () => {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => setBanner(null));
    isShowingBanner.current = false;
    showNextBanner();
  };

  useEffect(() => {
    const setupNotifications = async () => {
      await Notifications.requestPermissionsAsync();
      await Notifications.cancelAllScheduledNotificationsAsync();
    };
    setupNotifications();

    fetchDatabaseNotifications(); // initial fetch
    const interval = setInterval(fetchDatabaseNotifications, 10_000);

    return () => clearInterval(interval);
  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      {banner && (
        <Animated.View style={[styles.banner, { opacity: fadeAnim, backgroundColor: getBannerColor(banner.level) }]}>
          <TouchableOpacity onPress={handleBannerPress}>
            <Text style={styles.bannerTitle}>{banner.title}</Text>
            <Text style={styles.bannerBody}>{banner.body}</Text>
          </TouchableOpacity>
        </Animated.View>
      )}

      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: 50,
    left: 20,
    right: 20,
    padding: 12,
    borderRadius: 8,
    zIndex: 999,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
  },
  bannerTitle: { fontWeight: 'bold', fontSize: 16, color: '#333' },
  bannerBody: { fontSize: 14, marginTop: 2, color: '#333' },
});
