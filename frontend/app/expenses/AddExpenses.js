import React, { useState, useEffect } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import DropDownPicker from "react-native-dropdown-picker";
import { Ionicons } from "@expo/vector-icons";
import { API_BASE_URL } from "../config";

export default function AddExpense() {
  const router = useRouter();
  const { userId } = useLocalSearchParams();
  const numericUserId = Number(userId);

  // Payment method selection
  const [methodOpen, setMethodOpen] = useState(false);
  const [methodValue, setMethodValue] = useState(null);
  const [methodItems] = useState([
    { label: "Wallet", value: "wallet" },
    { label: "Credit Card", value: "credit_card" }
  ]);

  // Wallet/Credit Card selection
  const [sourceOpen, setSourceOpen] = useState(false);
  const [sourceValue, setSourceValue] = useState(null);
  const [sourceItems, setSourceItems] = useState([]);
  const [wallets, setWallets] = useState([]);
  const [creditCards, setCreditCards] = useState([]);

  // Category selection
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [categoryValue, setCategoryValue] = useState(null);
  const [categoryItems, setCategoryItems] = useState([]);

  // Form fields
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [expenseDate, setExpenseDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [isRecurring, setIsRecurring] = useState(false);

  // Recurring frequency
  const [frequencyOpen, setFrequencyOpen] = useState(false);
  const [frequencyValue, setFrequencyValue] = useState(null);
  const [frequencyItems] = useState([
    { label: "Weekly", value: "Weekly" },
    { label: "Monthly", value: "Monthly" },
    { label: "Yearly", value: "Yearly" }
  ]);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchWallets();
    fetchCreditCards();
    fetchCategories();
  }, []);

  useEffect(() => {
    // Update source dropdown based on method
    if (methodValue === "wallet") {
      setSourceItems(
        wallets.map((w) => ({
          label: `${w.wallet_name} (${w.wallet_type})`,
          value: w.wallet_id
        }))
      );
    } else if (methodValue === "credit_card") {
      setSourceItems(
        creditCards.map((cc) => ({
          label: `${cc.card_provider} - ${cc.card_alias || 'Card'}`,
          value: cc.credit_card_id
        }))
      );
    }
    setSourceValue(null); // Reset selection
  }, [methodValue, wallets, creditCards]);

  const fetchWallets = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/wallets?user_id=${numericUserId}`);
      const data = await response.json();
      setWallets(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Error fetching wallets:", error);
    }
  };

  const fetchCreditCards = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/credit-cards?user_id=${numericUserId}`);
      const data = await response.json();
      setCreditCards(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Error fetching credit cards:", error);
    }
  };

  const fetchCategories = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/categories?user_id=${numericUserId}&transaction_type=Expense`
      );
      const data = await response.json();
      setCategoryItems(
        data.map((cat) => ({
          label: cat.category_name,
          value: cat.category_id
        }))
      );
    } catch (error) {
      console.error("Error fetching categories:", error);
    }
  };

  const handleSave = async () => {
    if (!methodValue) {
      return Alert.alert("Missing Info", "Please select a payment method");
    }
    if (!sourceValue) {
      return Alert.alert("Missing Info", "Please select a wallet or credit card");
    }
    if (!categoryValue) {
      return Alert.alert("Missing Info", "Please select a category");
    }
    if (!amount || parseFloat(amount) <= 0) {
      return Alert.alert("Invalid Amount", "Please enter a valid amount");
    }
    if (!expenseDate) {
      return Alert.alert("Missing Date", "Please select an expense date");
    }
    if (isRecurring && !frequencyValue) {
      return Alert.alert("Missing Frequency", "Please select recurring frequency");
    }

  try {
    setSaving(true);

    const payload = {
      user_id: numericUserId,
      category_id: categoryValue,
      amount: parseFloat(amount),
      notes: notes || null,
      expense_date: expenseDate,
      is_recurring: isRecurring,
      recurring_frequency: isRecurring ? frequencyValue : null
    };

    // Add wallet_id OR credit_card_id based on selection
    if (methodValue === "wallet") {
      payload.wallet_id = sourceValue;
    } else {
      payload.credit_card_id = sourceValue;
    }

    const response = await fetch(`${API_BASE_URL}/add-expense`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const data = await response.json();

    if (!response.ok) {
      setSaving(false);
      return Alert.alert("Error", data.message || "Failed to add expense");
    }

    Alert.alert("Success", "Expense added successfully!", [
      { text: "OK", onPress: () => router.back() }
    ]);
  } catch (error) {
    console.error("Error adding expense:", error);
    Alert.alert("Error", "Failed to connect to server");
    setSaving(false);
  }
};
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
            <Ionicons name="arrow-back" size={24} color="#E63946" />
          </TouchableOpacity>
          <Text style={styles.title}>Add Expense</Text>
          <View style={styles.placeholder} />
        </View>

        <View style={styles.formCard}>
          {/* Payment Method */}
          <Text style={styles.label}>Payment Method *</Text>
          <DropDownPicker
            open={methodOpen}
            value={methodValue}
            items={methodItems}
            setOpen={setMethodOpen}
            setValue={setMethodValue}
            placeholder="Select payment method"
            style={styles.dropdown}
            dropDownContainerStyle={styles.dropdownContainer}
            zIndex={5000}
            listMode="SCROLLVIEW"
            scrollViewProps={{
              nestedScrollEnabled: true,
            }}
          />

          {/* Wallet/Credit Card Selection */}
          {methodValue && (
            <>
              <Text style={styles.label}>
                {methodValue === "wallet" ? "Select Wallet *" : "Select Credit Card *"}
              </Text>
              <DropDownPicker
                open={sourceOpen}
                value={sourceValue}
                items={sourceItems}
                setOpen={setSourceOpen}
                setValue={setSourceValue}
                placeholder={`Select ${methodValue === "wallet" ? "wallet" : "credit card"}`}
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

          {/* Category */}
          <Text style={styles.label}>Category *</Text>
          <DropDownPicker
            open={categoryOpen}
            value={categoryValue}
            items={categoryItems}
            setOpen={setCategoryOpen}
            setValue={setCategoryValue}
            placeholder="Select category"
            style={styles.dropdown}
            dropDownContainerStyle={styles.dropdownContainer}
            listMode="SCROLLVIEW"
            scrollViewProps={{
              nestedScrollEnabled: true,
            }}
            zIndex={3000}
          />

          {/* Amount */}
          <Text style={styles.label}>Amount *</Text>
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
            placeholder="Add notes..."
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={3}
          />

          {/* Date */}
          <Text style={styles.label}>Expense Date *</Text>
          <TextInput
            style={styles.input}
            value={expenseDate}
            onChangeText={setExpenseDate}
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
              color="#E63946"
            />
            <Text style={styles.checkboxLabel}>Recurring Expense</Text>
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
                zIndex={2000}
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
              {saving ? "Saving..." : "Save Expense"}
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
    color: "#E63946",
  },
  placeholder: {
    width: 40,
  },
  formCard: {
    backgroundColor: "#fff",
    margin: 20,
    borderRadius: 20,
    padding: 25,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 6,
    elevation: 5,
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
    backgroundColor: "#E63946",
    paddingVertical: 16,
    borderRadius: 30,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    shadowColor: "#E63946",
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