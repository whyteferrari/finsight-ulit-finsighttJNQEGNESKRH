import React, { useState, useEffect } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, Modal } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { API_BASE_URL } from "../config";

export default function EditCreditCard() {
  const router = useRouter();
  const { userId, cardId } = useLocalSearchParams();
  const numericUserId = Number(userId);
  const numericCardId = Number(cardId);

  const [loading, setLoading] = useState(true);
  const [cardProvider, setCardProvider] = useState("");
  const [cardAlias, setCardAlias] = useState("");
  const [billingDay, setBillingDay] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [creditLimit, setCreditLimit] = useState("");
  const [interestRate, setInterestRate] = useState("");
  const [minimumPayment, setMinimumPayment] = useState("");
  const [cardLastFour, setCardLastFour] = useState("");
  const [cardColor, setCardColor] = useState("#4A90E2");
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [customColor, setCustomColor] = useState("");

  const colorOptions = [
    "#4A90E2", // Blue
    "#E74C3C", // Red
    "#9B59B6", // Purple
    "#3498DB", // Light Blue
    "#1ABC9C", // Teal
    "#F39C12", // Orange
    "#34495E", // Dark Gray
    "#E67E22", // Dark Orange
    "#FFFFFF", // White
    "#FF69B4", // Pink
    "#2ECC71", // Green
    "#E91E63", // Hot Pink
  ];

  useEffect(() => {
    fetchCardDetails();
  }, []);

  const fetchCardDetails = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/credit-cards/${numericCardId}?user_id=${numericUserId}`
      );
      const data = await response.json();

      if (response.ok) {
        setCardProvider(data.card_provider || "");
        setCardAlias(data.card_alias || "");
        setBillingDay(data.billing_day?.toString() || "");
        setDueDay(data.due_day?.toString() || "");
        setCreditLimit(data.credit_limit?.toString() || "");
        setInterestRate(data.interest_rate?.toString() || "");
        setMinimumPayment(data.minimum_payment?.toString() || "");
        setCardLastFour(data.card_last_four || "");
        setCardColor(data.card_color || "#4A90E2");
      } else {
        Alert.alert("Error", "Failed to fetch card details");
      }
    } catch (error) {
      console.error("Error fetching card details:", error);
      Alert.alert("Error", "Failed to load card details");
    } finally {
      setLoading(false);
    }
  };

  const handleCustomColor = () => {
    if (customColor.match(/^#[0-9A-F]{6}$/i)) {
      setCardColor(customColor);
      setShowColorPicker(false);
      setCustomColor("");
    } else {
      Alert.alert("Invalid Color", "Please enter a valid hex color (e.g., #FF5733)");
    }
  };

  const handleUpdate = async () => {
    // Validation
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
      const response = await fetch(`${API_BASE_URL}/credit-cards/${numericCardId}`, {
        method: "PUT",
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
        Alert.alert("Success", "Credit card updated successfully!", [
          { 
            text: "OK", 
            onPress: () => router.back()
          }
        ]);
      } else {
        Alert.alert("Error", data.message || "Failed to update credit card");
      }
    } catch (error) {
      console.error("Error updating credit card:", error);
      Alert.alert("Error", "Failed to update credit card");
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#00B14F" />
          </TouchableOpacity>
          <Text style={styles.title}>Edit Credit Card</Text>
          <View style={styles.placeholder} />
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
            {colorOptions.map((color) => (
              <TouchableOpacity
                key={color}
                style={[
                  styles.colorOption,
                  { backgroundColor: color },
                  cardColor === color && styles.selectedColor,
                  color === "#FFFFFF" && styles.whiteColorBorder
                ]}
                onPress={() => setCardColor(color)}
              >
                {cardColor === color && (
                  <Ionicons 
                    name="checkmark" 
                    size={20} 
                    color={color === "#FFFFFF" ? "#333" : "#fff"} 
                  />
                )}
              </TouchableOpacity>
            ))}
            
            {/* Custom Color Picker Button */}
            <TouchableOpacity
              style={[styles.colorOption, styles.customColorOption]}
              onPress={() => setShowColorPicker(true)}
            >
              <Ionicons name="color-palette" size={24} color="#666" />
            </TouchableOpacity>
          </View>

          {/* Preview Card */}
          <View style={styles.previewSection}>
            <Text style={styles.previewLabel}>Preview</Text>
            <View style={[styles.previewCard, { backgroundColor: cardColor }]}>
              <Text style={[
                styles.previewCardProvider,
                cardColor === "#FFFFFF" && styles.darkText
              ]}>
                {cardProvider || "Card Provider"}
              </Text>
              <Text style={[
                styles.previewCardAlias,
                cardColor === "#FFFFFF" && styles.darkTextAlpha
              ]}>
                {cardAlias || "Card Alias"}
              </Text>
              <Text style={[
                styles.previewCardNumber,
                cardColor === "#FFFFFF" && styles.darkText
              ]}>
                •••• •••• •••• {cardLastFour || "••••"}
              </Text>
              <View style={styles.previewCardInfo}>
                <View>
                  <Text style={[
                    styles.previewCardLabel,
                    cardColor === "#FFFFFF" && styles.darkTextAlpha
                  ]}>Billing</Text>
                  <Text style={[
                    styles.previewCardValue,
                    cardColor === "#FFFFFF" && styles.darkText
                  ]}>
                    {billingDay ? `Day ${billingDay}` : "—"}
                  </Text>
                </View>
                <View>
                  <Text style={[
                    styles.previewCardLabel,
                    cardColor === "#FFFFFF" && styles.darkTextAlpha
                  ]}>Due</Text>
                  <Text style={[
                    styles.previewCardValue,
                    cardColor === "#FFFFFF" && styles.darkText
                  ]}>
                    {dueDay ? `Day ${dueDay}` : "—"}
                  </Text>
                </View>
                <View>
                  <Text style={[
                    styles.previewCardLabel,
                    cardColor === "#FFFFFF" && styles.darkTextAlpha
                  ]}>Limit</Text>
                  <Text style={[
                    styles.previewCardValue,
                    cardColor === "#FFFFFF" && styles.darkText
                  ]}>
                    ₱{creditLimit ? parseFloat(creditLimit).toLocaleString() : "0"}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionButtons}>
            <TouchableOpacity 
              style={[styles.button, styles.cancelButton]} 
              onPress={() => router.back()}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.button, styles.updateButton]} 
              onPress={handleUpdate}
            >
              <Text style={styles.updateButtonText}>Update Card</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Custom Color Picker Modal */}
      <Modal
        visible={showColorPicker}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowColorPicker(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.colorPickerModal}>
            <Text style={styles.modalTitle}>Custom Color</Text>
            <Text style={styles.modalHint}>Enter hex color code (e.g., #FF5733)</Text>
            
            <TextInput
              style={styles.colorInput}
              placeholder="#000000"
              value={customColor}
              onChangeText={(text) => setCustomColor(text.toUpperCase())}
              maxLength={7}
              autoCapitalize="characters"
            />
            
            {customColor.length === 7 && customColor.match(/^#[0-9A-F]{6}$/i) && (
              <View style={styles.colorPreview}>
                <View style={[styles.colorPreviewBox, { backgroundColor: customColor }]} />
                <Text style={styles.colorPreviewText}>Preview</Text>
              </View>
            )}
            
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelModalButton]}
                onPress={() => {
                  setShowColorPicker(false);
                  setCustomColor("");
                }}
              >
                <Text style={styles.cancelModalButtonText}>Cancel</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.modalButton, styles.applyButton]}
                onPress={handleCustomColor}
              >
                <Text style={styles.applyButtonText}>Apply</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  formCard: {
    backgroundColor: "#fff",
    margin: 20,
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
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "transparent",
  },
  selectedColor: {
    borderColor: "#00B14F",
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 5,
  },
  whiteColorBorder: {
    borderWidth: 2,
    borderColor: "#ddd",
  },
  customColorOption: {
    backgroundColor: "#f0f0f0",
    borderWidth: 2,
    borderColor: "#ddd",
    borderStyle: "dashed",
  },
  previewSection: {
    marginTop: 25,
  },
  previewLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
    marginBottom: 12,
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
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.1)",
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
    marginTop: 20,
  },
  previewCardInfo: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 15,
  },
  previewCardLabel: {
    fontSize: 10,
    color: "rgba(255,255,255,0.7)",
  },
  previewCardValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#fff",
    marginTop: 2,
  },
  darkText: {
    color: "#333",
  },
  darkTextAlpha: {
    color: "rgba(51,51,51,0.7)",
  },
  actionButtons: {
    flexDirection: "row",
    gap: 15,
    marginTop: 30,
  },
  button: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 3,
  },
  cancelButton: {
    backgroundColor: "#f0f0f0",
  },
  updateButton: {
    backgroundColor: "#00B14F",
  },
  cancelButtonText: {
    color: "#666",
    fontSize: 16,
    fontWeight: "bold",
  },
  updateButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  loadingText: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    marginTop: 50,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  colorPickerModal: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 25,
    width: "100%",
    maxWidth: 400,
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 8,
    textAlign: "center",
  },
  modalHint: {
    fontSize: 13,
    color: "#666",
    marginBottom: 20,
    textAlign: "center",
  },
  colorInput: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 10,
    padding: 15,
    fontSize: 18,
    backgroundColor: "#f9f9f9",
    textAlign: "center",
    fontFamily: "monospace",
  },
  colorPreview: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    marginTop: 15,
    padding: 12,
    backgroundColor: "#f9f9f9",
    borderRadius: 10,
  },
  colorPreviewBox: {
    width: 40,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#ddd",
  },
  colorPreviewText: {
    fontSize: 14,
    color: "#666",
    fontWeight: "600",
  },
  modalButtons: {
    flexDirection: "row",
    gap: 12,
    marginTop: 25,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
  },
  cancelModalButton: {
    backgroundColor: "#f0f0f0",
  },
  applyButton: {
    backgroundColor: "#00B14F",
  },
  cancelModalButtonText: {
    color: "#666",
    fontSize: 16,
    fontWeight: "600",
  },
  applyButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
});