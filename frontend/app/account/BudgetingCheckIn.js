import React, { useState, useEffect } from "react";
import { View, Text, Alert, StyleSheet, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { API_BASE_URL } from "../config"; 


export default function BudgetingCheckIn() {
  const { userId } = useLocalSearchParams();
  const router = useRouter();
  const numericUserId = Number(userId);

  useEffect(() => {
    console.log("🔍 Received userId from navigation:", userId);
    console.log("🔍 Parsed numericUserId:", numericUserId);
  }, [userId]);

  const [q1, setQ1] = useState(null);
  const [q2, setQ2] = useState(null);
  const [q3, setQ3] = useState(null);
  const [q4, setQ4] = useState(null);

  const options1 = ["Student", "Employee / Working", "Unemployed"];
  const options2 = ["Overspending", "Saving", "Tracking Expenses"];
  const options3 = [
    "Essentials (food, bills)",
    "Wants (shopping, entertainment)",
    "Savings",
  ];
  const options4 = ["Very confident", "Somewhat confident", "Not confident at all"];

  const renderOptions = (options, selected, setSelected) => {
    return options.map((option, index) => (
      <TouchableOpacity
        key={index}
        style={styles.optionContainer}
        onPress={() => setSelected(option)}
      >
        <View style={styles.circle}>
          {selected === option && <View style={styles.checkedCircle} />}
        </View>
        <Text style={styles.optionText}>{option}</Text>
      </TouchableOpacity>
    ));
  };

  const handleSubmit = async () => {
    if (!q1 || !q2 || !q3 || !q4) {
      Alert.alert("Missing Info", "Please answer all questions before proceeding.");
      return;
    }

    if (!numericUserId) {
      Alert.alert("Error", "User ID is missing. Please log in again.");
      return;
    }

    // Map the display values to backend values
    const descriptionMap = {
      "Student": "student",
      "Employee / Working": "employee",
      "Unemployed": "unemployed"
    };

    const challengeMap = {
      "Overspending": "overspending",
      "Saving": "saving",
      "Tracking Expenses": "tracking"
    };

    const spendingMap = {
      "Essentials (food, bills)": "essentials",
      "Wants (shopping, entertainment)": "wants",
      "Savings": "savings"
    };

    const confidenceMap = {
      "Very confident": 10,
      "Somewhat confident": 5,
      "Not confident at all": 1
    };

    const payload = {
      user_id: numericUserId,
      user_description: descriptionMap[q1],
      budgeting_challenges: challengeMap[q2],
      spending_priority: spendingMap[q3],
      confidence_level: confidenceMap[q4],
    };

    try {
      const res = await fetch(`${API_BASE_URL}/budget-checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`Unexpected server response: ${text}`);
      }

      console.log("✅ Server response:", data);

      Alert.alert(
        "Success",
        "Check-in saved!",
        [
          {
            text: "OK",
            onPress: () => router.push(`/Homepage?userId=${numericUserId}`),
          },
        ],
        { cancelable: false }
      );

    } catch (err) {
      console.error("❌ Check-in error:", err);
      Alert.alert("Error", err.message || "Failed to connect to server");
    }
  };

  return (
    <KeyboardAvoidingView 
      style={styles.keyboardView}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.header}>Budgeting Check-in</Text>

        <Text style={styles.question}>Which of these best describes you?</Text>
        {renderOptions(options1, q1, setQ1)}

        <Text style={styles.question}>What is your biggest challenge in budgeting?</Text>
        {renderOptions(options2, q2, setQ2)}

        <Text style={styles.question}>What do you usually spend the most on?</Text>
        {renderOptions(options3, q3, setQ3)}

        <Text style={styles.question}>How confident are you in achieving your financial goals?</Text>
        {renderOptions(options4, q4, setQ4)}

        <TouchableOpacity
          style={styles.proceedButton}
          onPress={handleSubmit}
        >
          <Text style={styles.proceedText}>Proceed</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboardView: {
    flex: 1,
    backgroundColor: "#fff",
  },
  scrollView: {
    flex: 1,
  },
  container: {
    paddingHorizontal: 24,
    paddingTop: 40,
    paddingBottom: 40,
  },
  header: {
    fontSize: 24,
    fontWeight: "bold",
    marginBottom: 20,
    alignSelf: "center",
    color: "#00C37E",
  },
  question: {
    fontSize: 18,
    fontWeight: "600",
    marginTop: 20,
    marginBottom: 10,
    color: "#333",
  },
  optionContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  circle: {
    height: 24,
    width: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#00C37E",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  checkedCircle: {
    height: 12,
    width: 12,
    borderRadius: 6,
    backgroundColor: "#00C37E",
  },
  optionText: {
    fontSize: 16,
    color: "#555",
  },
  proceedButton: {
    marginTop: 30,
    backgroundColor: "#00C37E",
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: "center",
  },
  proceedText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
  },
});