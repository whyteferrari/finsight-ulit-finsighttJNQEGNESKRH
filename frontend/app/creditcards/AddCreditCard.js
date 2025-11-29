import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { API_BASE_URL } from "../config";

export default function AddCreditCard() {
  const router = useRouter();
  const { userId } = useLocalSearchParams();
  const numericUserId = Number(userId);

  const [cardProvider, setCardProvider] = useState("");
  const [cardAlias, setCardAlias] = useState("");
  const [billingDay, setBillingDay] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [creditLimit, setCreditLimit] = useState("");
  const [interestRate, setInterestRate] = useState("");
  const [minimumPayment, setMinimumPayment] = useState("");
  const [cardLastFour, setCardLastFour] = useState("");
  const [cardColor, setCardColor] = useState("#4A90E2");

  const colorOptions = [
    { color: "#4A90E2", name: "Blue" },
    { color: "#E74C3C", name: "Red" },
    { color: "#9B59B6", name: "Purple" },
    { color: "#3498DB", name: "Light Blue" },
    { color: "#1ABC9C", name: "Teal" },
    { color: "#F39C12", name: "Orange" },
    { color: "#34495E", name: "Gray" },
    { color: "#E67E22", name: "Dark Orange" },
    { color: "#FFFFFF", name: "White" },
    { color: "#FF69B4", name: "Pink" },
    { color: "#2ECC71", name: "Green" },
    { color: "#E91E63", name: "Hot Pink" },
  ];

  const handleSave = async () => {
    if (!cardProvider.trim()) {
      Alert.alert("Validation Error", "Please enter card provider");
      return;
    }

    if (!billingDay || parseInt(billingDay) < 1 || parseInt(billingDay) > 31) {
      Alert.alert("Validation Error", "Billing day must be between 1 and 31");
      return;
    }

    if (!dueDay || parseInt(dueDay) < 1 || parseInt(dueDay) > 31) {
      Alert.alert("Validation Error", "Due day must be between 1 and 31");
      return;
    }

    if (!creditLimit || parseFloat(creditLimit) <= 0) {
      Alert.alert("Validation Error", "Credit limit must be greater than 0");
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/credit-cards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: numericUserId,
          card_provider: cardProvider.trim(),
          card_alias: cardAlias.trim() || null,
          billing_day: parseInt(billingDay),
          due_day: parseInt(dueDay),
          credit_limit: parseFloat(creditLimit),
          interest_rate: interestRate ? parseFloat(interestRate) : 0,
          minimum_payment: minimumPayment ? parseFloat(minimumPayment) : 0,
          card_last_four: cardLastFour.trim() || null,
          card_color: cardColor
        }),
      });

      const data = await response.json();

      if (response.ok) {
        Alert.alert("Success", "Credit card added successfully!", [
          { 
            text: "OK", 
            onPress: () => router.push(`/Homepage?userId=${numericUserId}&activeTab=creditCards`)
          }
        ]);
      } else {
        Alert.alert("Error", data.message || "Failed to add credit card");
      }
    } catch (error) {
      console.error("Error adding credit card:", error);
      Alert.alert("Error", "Failed to add credit card");
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#00B14F" />
          </TouchableOpacity>
          <Text style={styles.title}>Add Credit Card</Text>
          <View style={styles.placeholder} />
        </View>

        {/* Preview Card at Top */}
        <View style={styles.previewSection}>
          <View style={[
            styles.previewCard, 
            { 
              backgroundColor: cardColor,
              borderWidth: cardColor === "#FFFFFF" ? 1 : 0,
              borderColor: cardColor === "#FFFFFF" ? "#ddd" : "transparent"
            }
          ]}>
            <View style={styles.previewCardHeader}>
              <View>
                <Text style={[
                  styles.previewCardProvider,
                  cardColor === "#FFFFFF" ? { color: '#333' } : {}
                ]}>
                  {cardProvider || "Card Provider"}
                </Text>
                <Text style={[
                  styles.previewCardAlias,
                  cardColor === "#FFFFFF" ? { color: 'rgba(51,51,51,0.7)' } : {}
                ]}>
                  {cardAlias || "Card Alias"}
                </Text>
              </View>
              <Ionicons 
                name="card" 
                size={24} 
                color={cardColor === "#FFFFFF" ? '#666' : '#fff'} 
              />
            </View>
            
            <Text style={[
              styles.previewCardNumber,
              cardColor === "#FFFFFF" ? { color: '#333' } : {}
            ]}>
              •••• •••• •••• {cardLastFour || "••••"}
            </Text>

            <View style={styles.previewCardFooter}>
              <View>
                <Text style={[
                  styles.previewCardLabel,
                  cardColor === "#FFFFFF" ? { color: 'rgba(51,51,51,0.5)' } : {}
                ]}>
                  BILLING
                </Text>
                <Text style={[
                  styles.previewCardValue,
                  cardColor === "#FFFFFF" ? { color: '#333' } : {}
                ]}>
                  Day {billingDay || "—"}
                </Text>
              </View>
              <View>
                <Text style={[
                  styles.previewCardLabel,
                  cardColor === "#FFFFFF" ? { color: 'rgba(51,51,51,0.5)' } : {}
                ]}>
                  DUE
                </Text>
                <Text style={[
                  styles.previewCardValue,
                  cardColor === "#FFFFFF" ? { color: '#333' } : {}
                ]}>
                  Day {dueDay || "—"}
                </Text>
              </View>
              <View>
                <Text style={[
                  styles.previewCardLabel,
                  cardColor === "#FFFFFF" ? { color: 'rgba(51,51,51,0.5)' } : {}
                ]}>
                  LIMIT
                </Text>
                <Text style={[
                  styles.previewCardValue,
                  cardColor === "#FFFFFF" ? { color: '#333' } : {}
                ]}>
                  ₱{creditLimit ? parseFloat(creditLimit).toLocaleString() : "0"}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.formCard}>
          {/* Card Provider */}
          <Text style={styles.label}>Card Provider *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., Visa, Mastercard, BPI"
            value={cardProvider}
            onChangeText={setCardProvider}
          />

          {/* Card Alias */}
          <Text style={styles.label}>Card Alias (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., Personal Card, Business Card"
            value={cardAlias}
            onChangeText={setCardAlias}
          />

          {/* Last 4 Digits */}
          <Text style={styles.label}>Last 4 Digits (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="1234"
            value={cardLastFour}
            onChangeText={setCardLastFour}
            keyboardType="number-pad"
            maxLength={4}
          />

          {/* Billing Day */}
          <Text style={styles.label}>Billing Day (1-31) *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., 15"
            value={billingDay}
            onChangeText={setBillingDay}
            keyboardType="number-pad"
            maxLength={2}
          />
          <Text style={styles.hint}>Day of month when billing cycle starts</Text>

          {/* Due Day */}
          <Text style={styles.label}>Payment Due Day (1-31) *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., 10"
            value={dueDay}
            onChangeText={setDueDay}
            keyboardType="number-pad"
            maxLength={2}
          />
          <Text style={styles.hint}>Day of month when payment is due</Text>

          {/* Credit Limit */}
          <Text style={styles.label}>Credit Limit *</Text>
          <TextInput
            style={styles.input}
            placeholder="0.00"
            value={creditLimit}
            onChangeText={setCreditLimit}
            keyboardType="decimal-pad"
          />

          {/* Interest Rate */}
          <Text style={styles.label}>Interest Rate (%) - Optional</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., 24.5"
            value={interestRate}
            onChangeText={setInterestRate}
            keyboardType="decimal-pad"
          />
          <Text style={styles.hint}>Annual percentage rate</Text>

          {/* Minimum Payment */}
          <Text style={styles.label}>Minimum Payment - Optional</Text>
          <TextInput
            style={styles.input}
            placeholder="0.00"
            value={minimumPayment}
            onChangeText={setMinimumPayment}
            keyboardType="decimal-pad"
          />

          {/* Card Color */}
          <Text style={styles.label}>Card Color</Text>
          <View style={styles.colorPicker}>
            {colorOptions.map((option) => (
              <TouchableOpacity
                key={option.color}
                style={[
                  styles.colorOption,
                  { backgroundColor: option.color },
                  cardColor === option.color && styles.selectedColor,
                  option.color === "#FFFFFF" && styles.whiteColorBorder
                ]}
                onPress={() => setCardColor(option.color)}
              >
                {cardColor === option.color && (
                  <Ionicons 
                    name="checkmark" 
                    size={24} 
                    color={option.color === "#FFFFFF" ? "#333" : "#fff"} 
                  />
                )}
              </TouchableOpacity>
            ))}
          </View>

          {/* Save Button */}
          <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
            <Ionicons name="add-circle" size={24} color="#fff" />
            <Text style={styles.saveButtonText}>Add Credit Card</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  backButton: {
    padding: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
  },
  placeholder: {
    width: 40,
  },
  previewSection: {
    padding: 20,
    paddingBottom: 10,
  },
  previewCard: {
    padding: 20,
    borderRadius: 15,
    minHeight: 180,
    justifyContent: "space-between",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 5,
  },
  previewCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  previewCardProvider: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#fff",
  },
  previewCardAlias: {
    fontSize: 14,
    color: "rgba(255,255,255,0.9)",
    marginTop: 4,
  },
  previewCardNumber: {
    fontSize: 20,
    color: "#fff",
    letterSpacing: 2,
    marginTop: 10,
  },
  previewCardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 15,
  },
  previewCardLabel: {
    fontSize: 9,
    color: "rgba(255,255,255,0.7)",
    letterSpacing: 0.5,
  },
  previewCardValue: {
    fontSize: 13,
    fontWeight: "600",
    color: "#fff",
    marginTop: 4,
  },
  formCard: {
    backgroundColor: "#fff",
    margin: 20,
    marginTop: 0,
    borderRadius: 15,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 5,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8,
    marginTop: 15,
  },
  input: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    backgroundColor: "#f9f9f9",
  },
  hint: {
    fontSize: 12,
    color: "#999",
    marginTop: 4,
    fontStyle: "italic",
  },
  colorPicker: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 10,
  },
  colorOption: {
    width: 55,
    height: 55,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "transparent",
  },
  selectedColor: {
    borderColor: "#00B14F",
    shadowColor: "#00B14F",
    shadowOpacity: 0.4,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 5,
  },
  whiteColorBorder: {
    borderWidth: 2,
    borderColor: "#ddd",
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "#00B14F",
    paddingVertical: 16,
    borderRadius: 12,
    marginTop: 30,
    shadowColor: "#00B14F",
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 5,
  },
  saveButtonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
  },
});