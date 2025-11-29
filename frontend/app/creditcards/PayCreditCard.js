import React, { useState, useEffect } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import DropDownPicker from "react-native-dropdown-picker";
import { Ionicons } from "@expo/vector-icons";
import { API_BASE_URL } from "../config";

export default function PayCreditCard() {
  const router = useRouter();
  const { userId, cardId } = useLocalSearchParams();
  const numericUserId = Number(userId);
  const numericCardId = Number(cardId);

  // Card info
  const [cardData, setCardData] = useState(null);

  // Wallet selection
  const [walletOpen, setWalletOpen] = useState(false);
  const [walletValue, setWalletValue] = useState(null);
  const [walletItems, setWalletItems] = useState([]);

  // Form fields
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentDate, setPaymentDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [isRecurring, setIsRecurring] = useState(false);

  // Recurring frequency
  const [frequencyOpen, setFrequencyOpen] = useState(false);
  const [frequencyValue, setFrequencyValue] = useState(null);
  const [frequencyItems] = useState([
    { label: "Weekly", value: "Weekly" },
    { label: "Bi-Weekly", value: "Bi-Weekly" },
    { label: "Monthly", value: "Monthly" }
  ]);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchCardDetails();
    fetchWallets();
  }, []);

  const fetchCardDetails = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/credit-cards/${numericCardId}?user_id=${numericUserId}`
      );
      const data = await response.json();
      if (response.ok) {
        setCardData(data);
        // Pre-fill with current balance
        setAmount(data.current_balance.toString());
      }
    } catch (error) {
      console.error("Error fetching card details:", error);
    }
  };

  const fetchWallets = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/wallets?user_id=${numericUserId}`);
      const data = await response.json();
      
      if (response.ok && Array.isArray(data)) {
        setWalletItems(
          data.map((w) => {
            const balance = (w.total_income || 0) - (w.total_expenses || 0);
            return {
              label: `${w.wallet_name} (₱${balance.toLocaleString()})`,
              value: w.wallet_id
            };
          })
        );
      }
    } catch (error) {
      console.error("Error fetching wallets:", error);
    }
  };

  const handlePayFullBalance = () => {
    if (cardData) {
      setAmount(cardData.current_balance.toString());
    }
  };

  const handlePayMinimum = () => {
    if (cardData && cardData.minimum_payment > 0) {
      setAmount(cardData.minimum_payment.toString());
    }
  };

  const handleSave = async () => {
    if (!walletValue) {
      return Alert.alert("Missing Info", "Please select a wallet");
    }
    if (!amount || parseFloat(amount) <= 0) {
      return Alert.alert("Invalid Amount", "Please enter a valid payment amount");
    }
    if (!paymentDate) {
      return Alert.alert("Missing Date", "Please select a payment date");
    }
    if (isRecurring && !frequencyValue) {
      return Alert.alert("Missing Frequency", "Please select recurring frequency");
    }

    // Check if payment exceeds current balance
    if (parseFloat(amount) > cardData.current_balance) {
      Alert.alert(
        "Payment Exceeds Balance",
        `Your current balance is ₱${cardData.current_balance.toLocaleString()}. Are you sure you want to pay ₱${parseFloat(amount).toLocaleString()}?`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Continue", onPress: () => processPayment() }
        ]
      );
      return;
    }

    processPayment();
  };

  const processPayment = async () => {
    try {
      setSaving(true);

      const payload = {
        user_id: numericUserId,
        wallet_id: walletValue,
        amount: parseFloat(amount),
        payment_date: paymentDate,
        notes: notes || null,
        is_recurring: isRecurring,
        recurring_frequency: isRecurring ? frequencyValue : null
      };

      const response = await fetch(
        `${API_BASE_URL}/credit-cards/${numericCardId}/pay`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setSaving(false);
        return Alert.alert("Error", data.message || "Failed to process payment");
      }

      Alert.alert(
        "Success",
        `Payment of ₱${parseFloat(amount).toLocaleString()} processed successfully!\n\nNew Balance: ₱${data.new_balance.toLocaleString()}`,
        [{ text: "OK", onPress: () => router.back() }]
      );
    } catch (error) {
      console.error("Error processing payment:", error);
      Alert.alert("Error", "Failed to connect to server");
      setSaving(false);
    }
  };

  if (!cardData) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView 
        style={styles.scrollView} 
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#00B14F" />
          </TouchableOpacity>
          <Text style={styles.title}>Pay Credit Card</Text>
          <View style={styles.placeholder} />
        </View>

        {/* Card Info Summary */}
        <View style={styles.summaryCard}>
          <Text style={styles.cardName}>
            {cardData.card_provider} - {cardData.card_alias || "Card"}
          </Text>
          <View style={styles.balanceRow}>
            <Text style={styles.balanceLabel}>Current Balance:</Text>
            <Text style={styles.balanceAmount}>
              ₱{parseFloat(cardData.current_balance).toLocaleString()}
            </Text>
          </View>
          {cardData.minimum_payment > 0 && (
            <View style={styles.balanceRow}>
              <Text style={styles.balanceLabel}>Minimum Payment:</Text>
              <Text style={styles.minPayment}>
                ₱{parseFloat(cardData.minimum_payment).toLocaleString()}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.formCard}>
          {/* Quick Amount Buttons */}
          <Text style={styles.label}>Quick Select</Text>
          <View style={styles.quickButtonsRow}>
            <TouchableOpacity
              style={styles.quickButton}
              onPress={handlePayFullBalance}
            >
              <Text style={styles.quickButtonText}>Full Balance</Text>
            </TouchableOpacity>
            {cardData.minimum_payment > 0 && (
              <TouchableOpacity
                style={[styles.quickButton, styles.quickButtonSecondary]}
                onPress={handlePayMinimum}
              >
                <Text style={styles.quickButtonTextSecondary}>Minimum</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Wallet Selection */}
          <Text style={styles.label}>Pay From Wallet *</Text>
          <DropDownPicker
            open={walletOpen}
            value={walletValue}
            items={walletItems}
            setOpen={setWalletOpen}
            setValue={setWalletValue}
            placeholder="Select wallet"
            style={styles.dropdown}
            dropDownContainerStyle={styles.dropdownContainer}
            zIndex={5000}
            listMode="SCROLLVIEW"
            scrollViewProps={{
              nestedScrollEnabled: true,
            }}
          />

          {/* Amount */}
          <Text style={styles.label}>Payment Amount *</Text>
          <TextInput
            style={styles.input}
            placeholder="0.00"
            value={amount}
            onChangeText={(t) => setAmount(t.replace(/[^0-9.]/g, ""))}
            keyboardType="decimal-pad"
          />

          {/* Notes */}
          <Text style={styles.label}>Notes (Optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Payment notes..."
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={3}
          />

          {/* Date */}
          <Text style={styles.label}>Payment Date *</Text>
          <TextInput
            style={styles.input}
            value={paymentDate}
            onChangeText={setPaymentDate}
            placeholder="YYYY-MM-DD"
          />

          {/* Recurring Toggle */}
          <TouchableOpacity
            style={styles.checkboxRow}
            onPress={() => setIsRecurring(!isRecurring)}
          >
            <Ionicons
              name={isRecurring ? "checkbox" : "square-outline"}
              size={24}
              color="#00B14F"
            />
            <Text style={styles.checkboxLabel}>Recurring Payment</Text>
          </TouchableOpacity>

          {/* Frequency */}
          {isRecurring && (
            <>
              <Text style={styles.label}>Frequency *</Text>
              <DropDownPicker
                open={frequencyOpen}
                value={frequencyValue}
                items={frequencyItems}
                setOpen={setFrequencyOpen}
                setValue={setFrequencyValue}
                placeholder="Select frequency"
                style={styles.dropdown}
                dropDownContainerStyle={styles.dropdownContainer}
                listMode="SCROLLVIEW"
                scrollViewProps={{
                  nestedScrollEnabled: true,
                }}
                zIndex={4000}
              />
            </>
          )}

          {/* Save Button */}
          <TouchableOpacity
            style={[styles.saveButton, saving && { opacity: 0.7 }]}
            onPress={handleSave}
            disabled={saving}
          >
            <Ionicons name="checkmark-circle" size={20} color="#fff" style={{ marginRight: 6 }} />
            <Text style={styles.saveButtonText}>
              {saving ? "Processing..." : "Process Payment"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.cancelButton} onPress={() => router.back()}>
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: "#f5f5f5" 
  },
  scrollView: {
    flex: 1,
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
    color: "#00B14F",
  },
  placeholder: {
    width: 40,
  },
  loadingText: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    marginTop: 50,
  },
  summaryCard: {
    backgroundColor: "#fff",
    margin: 20,
    marginBottom: 10,
    borderRadius: 15,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 3,
  },
  cardName: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 15,
  },
  balanceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  balanceLabel: {
    fontSize: 14,
    color: "#666",
  },
  balanceAmount: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#E74C3C",
  },
  minPayment: {
    fontSize: 16,
    fontWeight: "600",
    color: "#F39C12",
  },
  formCard: {
    backgroundColor: "#fff",
    margin: 20,
    marginTop: 10,
    borderRadius: 20,
    padding: 25,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 6,
    elevation: 5,
  },
  quickButtonsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 20,
  },
  quickButton: {
    flex: 1,
    backgroundColor: "#00B14F",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  quickButtonSecondary: {
    backgroundColor: "#4A90E2",
  },
  quickButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
  },
  quickButtonTextSecondary: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
  },
  label: { 
    fontSize: 14, 
    color: "#555", 
    marginBottom: 8, 
    fontWeight: "600", 
    marginTop: 15 
  },
  input: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
    fontSize: 16,
    backgroundColor: "#f9f9f9",
  },
  textArea: {
    height: 80,
    textAlignVertical: "top",
  },
  dropdown: {
    backgroundColor: "#fff",
    borderColor: "#ddd",
    marginBottom: 16,
    borderRadius: 10,
  },
  dropdownContainer: {
    backgroundColor: "#fff",
    borderColor: "#ddd",
    maxHeight: 200,
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 15,
  },
  checkboxLabel: {
    fontSize: 16,
    marginLeft: 10,
    color: "#333",
  },
  saveButton: {
    backgroundColor: "#00B14F",
    paddingVertical: 16,
    borderRadius: 30,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    shadowColor: "#00B14F",
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 5 },
    shadowRadius: 8,
    elevation: 5,
    marginTop: 20,
  },
  saveButtonText: { 
    color: "#fff", 
    fontSize: 18, 
    fontWeight: "bold" 
  },
  cancelButton: {
    backgroundColor: "#fff",
    paddingVertical: 14,
    borderRadius: 30,
    alignItems: "center",
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#ccc",
  },
  cancelButtonText: { 
    color: "#666", 
    fontSize: 16, 
    fontWeight: "600" 
  },
});