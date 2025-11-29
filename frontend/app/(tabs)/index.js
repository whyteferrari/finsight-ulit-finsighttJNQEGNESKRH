import React from "react";
import { View, Text, StyleSheet, TouchableOpacity, Image } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";

export default function Splash() {
  const router = useRouter();

  return (
    <LinearGradient
      colors={["#00B14F", "#5BE389"]}
      style={styles.gradient}
    >
      <View style={styles.container}>
        {/* Top content (Logo + Title) */}
        <View style={styles.topContent}>
          <Image
            source={require("../../assets/images/piggy.png")}
            style={styles.logo}
            resizeMode="contain"
          />

          <Text style={styles.title}>FinSight</Text>
        </View>

        {/* Bottom Buttons */}
        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={styles.button}
            onPress={() => router.push("account/Signup")}
          >
            <Text style={styles.buttonText}>Create account</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.button}
            onPress={() => router.push("account/Login")}
          >
            <Text style={styles.buttonText}>Log In</Text>
          </TouchableOpacity>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  container: {
    flex: 1,
    justifyContent: "flex-start", // pushes top and bottom apart
    alignItems: "center",
    paddingVertical: 60, // adjusts distance from top/bottom edges
  },
  topContent: {
    alignItems: "center",
    marginTop: 30, // pushes logo+title downward
  },
  logo: {
    width: 140,
    height: 140,
    marginBottom: 15,
  },
  title: {
    fontSize: 30,
    fontWeight: "bold",
    color: "#fff",
    textShadowColor: "rgba(0,0,0,0.25)",
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 4,
  },
  buttonContainer: {
    width: "80%",
    marginTop: 310,
    marginBottom: 60,
  },
  button: {
    backgroundColor: "#fff",
    borderRadius: 30,
    width: "100%",
    paddingVertical: 12,
    alignItems: "center",
    marginBottom: 15,
    elevation: 3,
  },
  buttonText: {
    color: "#00B14F",
    fontSize: 16,
    fontWeight: "600",
  },
});