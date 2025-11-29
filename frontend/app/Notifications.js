import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { API_BASE_URL } from "./config";

export default function NotificationsPage() {
  const { userId } = useLocalSearchParams();
  const numericUserId = Number(userId);

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Polling every minute
  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60 * 1000); // 1 min
    return () => clearInterval(interval);
  }, []);

  const fetchNotifications = async () => {
    if (!numericUserId) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ user_id: numericUserId });
      const response = await fetch(`${API_BASE_URL}/user-notifications?${params}`);
      const data = await response.json();

      if (!Array.isArray(data)) {
        console.error("Notifications data is not an array:", data);
        setNotifications([]);
        return;
      }

      const enriched = data.map((notif) => {
        const daysPassed = calculateDaysPassed(notif.start_date);
        const dailyAvg = daysPassed > 0 ? notif.totalSpent / daysPassed : notif.totalSpent;
        const daysLeft = dailyAvg > 0 ? Math.ceil((notif.totalBudget - notif.totalSpent) / dailyAvg) : null;
        const forecastDate = daysLeft ? addDays(new Date(), daysLeft) : null;

        return {
          ...notif,
          forecast: forecastDate
            ? forecastDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })
            : null,
          timeAgo: formatTimeAgo(notif.start_date),
        };
      });

      setNotifications(enriched);
    } catch (error) {
      console.error("Error fetching notifications:", error);
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchNotifications();
    setRefreshing(false);
  };

  const markAllAsRead = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/notifications-mark-all-read`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: numericUserId }),
      });
      const result = await response.json();
      if (result.success) setNotifications([]);
    } catch (error) {
      console.error("Error marking all notifications as read:", error);
    }
  };

  const calculateDaysPassed = (startDate) => {
    if (!startDate) return 1;
    const start = new Date(startDate);
    const today = new Date();
    const diff = today - start;
    return Math.max(Math.floor(diff / (1000 * 60 * 60 * 24)), 1);
  };

  const addDays = (date, days) => {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
  };

  const formatTimeAgo = (dateString) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    const now = new Date();
    const diffSeconds = Math.floor((now - date) / 1000);

    if (diffSeconds < 60) return `${diffSeconds} sec ago`;
    const min = Math.floor(diffSeconds / 60);
    if (min < 60) return `${min} min ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr} hr ago`;
    const days = Math.floor(hr / 24);
    if (days < 30) return `${days} day${days > 1 ? "s" : ""} ago`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months} month${months > 1 ? "s" : ""} ago`;
    const years = Math.floor(months / 12);
    return `${years} year${years > 1 ? "s" : ""} ago`;
  };

  const getNotifStyle = (level) => {
    switch (level) {
      case "soft":
        return { backgroundColor: "#d4edda", borderColor: "#c3e6cb" };
      case "mild":
        return { backgroundColor: "#fff3cd", borderColor: "#ffeeba" };
      case "heavy":
        return { backgroundColor: "#f8d7da", borderColor: "#f5c6cb" };
      default:
        return {};
    }
  };

  const hasNewNotifications = notifications.length > 0;

  return (
    <View style={styles.mainContainer}>
      <View style={styles.container}>
        {/* Header Row with Clear Button */}
        <View style={styles.headerRow}>
          <Text style={styles.header}>
            Notifications {hasNewNotifications && <Text style={styles.redDot}>•</Text>}
          </Text>

          <TouchableOpacity
            style={[
              styles.readAllButton,
              !hasNewNotifications && styles.readAllButtonDisabled,
            ]}
            onPress={hasNewNotifications ? markAllAsRead : undefined}
            disabled={!hasNewNotifications}
          >
            <Text
              style={[
                styles.readAllButtonText,
                !hasNewNotifications && styles.readAllButtonTextDisabled,
              ]}
            >
              Clear All
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView 
          style={styles.scrollView}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={["#00B14F"]} // Android
              tintColor="#00B14F" // iOS
            />
          }
        >
          {loading && (
            <View style={styles.emptyStateContainer}>
              <Text style={styles.emptyStateText}>Loading...</Text>
            </View>
          )}

          {!loading && notifications.length === 0 && (
            <View style={styles.emptyStateContainer}>
              <Text style={styles.emptyStateText}>No notifications yet.</Text>
              <Text style={styles.emptyStateSubtext}>Pull down to refresh</Text>
            </View>
          )}

          {notifications.map((notif, index) => (
            <View key={index} style={[styles.notificationCard, getNotifStyle(notif.level)]}>
              <Text style={styles.notifTitle}>{notif.title}</Text>
              <Text style={styles.notifMessage}>{notif.message}</Text>

              <Text style={styles.notifBudget}>
                Wallet: <Text style={{ fontWeight: "bold" }}>{notif.budget_name}</Text>
              </Text>

              {notif.totalSpent !== undefined && notif.totalBudget !== undefined && (
                <Text style={styles.notifBudget}>
                  ₱{parseFloat(notif.totalSpent).toLocaleString()} spent of ₱
                  {parseFloat(notif.totalBudget).toLocaleString()}
                </Text>
              )}

              {notif.percentUsed && <Text style={styles.notifBudget}>Used: {notif.percentUsed}%</Text>}
              {notif.forecast && <Text style={styles.notifForecast}>Forecast: Budget may run out by {notif.forecast}</Text>}
              {notif.timeAgo && <Text style={styles.notifTimeAgo}>{notif.timeAgo}</Text>}
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mainContainer: { flex: 1, backgroundColor: "#f5f5f5" },
  container: { flex: 1, padding: 20, paddingBottom: 80 },
  
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  
  header: { 
    fontSize: 24, 
    fontWeight: "bold", 
    color: "#00B14F",
    flex: 1,
  },
  
  redDot: {
    color: "#FF3B30",
    fontSize: 28,
  },
  
  readAllButton: {
    backgroundColor: "#007BFF",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  
  readAllButtonDisabled: {
    backgroundColor: "#ccc",
  },
  
  readAllButtonText: { 
    color: "#fff", 
    fontWeight: "bold", 
    fontSize: 13 
  },
  
  readAllButtonTextDisabled: {
    color: "#666",
  },
  
  scrollView: {
    flex: 1,
  },
  
  emptyStateContainer: { 
    alignItems: "center", 
    marginTop: 60,
    paddingHorizontal: 20,
  },
  
  emptyStateText: { 
    fontSize: 16, 
    color: "#999",
    marginBottom: 8,
  },
  
  emptyStateSubtext: { 
    fontSize: 14, 
    color: "#bbb",
    fontStyle: "italic",
  },
  
  notificationCard: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  
  notifTitle: { 
    fontSize: 16, 
    fontWeight: "bold", 
    color: "#333", 
    marginBottom: 6 
  },
  
  notifMessage: { 
    fontSize: 14, 
    color: "#333", 
    marginBottom: 6 
  },
  
  notifBudget: { 
    fontSize: 12, 
    color: "#555", 
    fontWeight: "600" 
  },
  
  notifForecast: { 
    fontSize: 12, 
    color: "#555", 
    fontStyle: "italic" 
  },
  
  notifTimeAgo: { 
    fontSize: 12, 
    color: "#888", 
    marginTop: 4 
  },
});