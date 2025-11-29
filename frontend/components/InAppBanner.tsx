import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated } from "react-native";

export default function InAppBanner({ title, message, onPress, visible }) {
  const slideAnim = React.useRef(new Animated.Value(-100)).current;

  React.useEffect(() => {
    if (visible) {
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
      }).start();

      const timer = setTimeout(() => {
        Animated.spring(slideAnim, { toValue: -100, useNativeDriver: true }).start();
      }, 5000);

      return () => clearTimeout(timer);
    }
  }, [visible]);

  if (!visible) return null;

  return (
    <Animated.View style={[styles.bannerContainer, { transform: [{ translateY: slideAnim }] }]}>
      <TouchableOpacity onPress={onPress} style={styles.bannerTouchable}>
        <Text style={styles.bannerTitle}>{title}</Text>
        <Text style={styles.bannerMessage}>{message}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bannerContainer: {
    position: "absolute",
    top: 40,
    left: 10,
    right: 10,
    backgroundColor: "#00B14F",
    padding: 15,
    borderRadius: 12,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    zIndex: 9999,
  },
  bannerTouchable: {},
  bannerTitle: { color: "#fff", fontWeight: "bold", fontSize: 16, marginBottom: 4 },
  bannerMessage: { color: "#fff", fontSize: 14 },
});
