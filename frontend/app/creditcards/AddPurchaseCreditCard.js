import React, { useState, useEffect } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, Modal } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import DropDownPicker from "react-native-dropdown-picker";
import { Ionicons } from "@expo/vector-icons";
import { API_BASE_URL } from "../config";

export default function AddPurchase() {
  const router = useRouter();
  const { userId, cardId } = useLocalSearchParams();
  const numericUserId = Number(userId);
  const numericCardId = Number(cardId);

  // Card info
  const [cardData, setCardData] = useState(null);

  // Category selection
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [categoryValue, setCategoryValue] = useState(null);
  const [categoryItems, setCategoryItems] = useState([]);
  
  // Add category modal
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryType, setNewCategoryType] = useState("Need");
  const [isAddingCategory, setIsAddingCategory] = useState(false);

  // Form fields
  const [amount, setAmount] = useState("");
  const [merchantName, setMerchantName] = useState("");
  const [notes, setNotes] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [isRecurring, setIsRecurring] = useState(false);

  // Recurring frequency
  const [frequencyOpen, setFrequencyOpen] = useState(false);
  const [frequencyValue, setFrequencyValue] = useState(null);
  const [frequencyItems] = useState([
    { label: "Daily", value: "Daily" },
    { label: "Weekly", value: "Weekly" },
    { label: "Monthly", value: "Monthly" },
    { label: "Yearly", value: "Yearly" }
  ]);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchCardDetails();
    fetchCategories();
  }, []);

  const fetchCardDetails = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/credit-cards/${numericCardId}?user_id=${numericUserId}`
      );
      const data = await response.json();
      if (response.ok) {
        setCardData(data);
      }
    } catch (error) {
      console.error("Error fetching card details:", error);
    }
  };

  const fetchCategories = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/categories?user_id=${numericUserId}&transaction_type=Expense`
      );
      const data = await response.json();
      const items = data.map((cat) => ({
        label: cat.category_name,
        value: cat.category_id
      }));
      
      // Add "Add New Category" option
      items.push({
        label: "➕ Add New Category",
        value: "add_new",
      });
      
      setCategoryItems(items);
    } catch (error) {
      console.error("Error fetching categories:", error);
    }
  };

  const handleCategoryChange = (value) => {
    if (value === "add_new") {
      setShowAddCategory(true);
      setCategoryValue(null);
    } else {
      setCategoryValue(value);
    }
  };

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) {
      return Alert.alert("Error", "Please enter a category name");
    }

    setIsAddingCategory(true);

    try {
      const response = await fetch(`${API_BASE_URL}/add-category`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: numericUserId,
          category_name: newCategoryName.trim(),
          category_type: newCategoryType,
          transaction_type: "Expense",
        }),
      });

      const data = await response.json();

      if (response.ok) {
        Alert.alert("Success", "Category added successfully!");
        setShowAddCategory(false);
        setNewCategoryName("");
        setNewCategoryType("Need");
        
        // Refresh categories and select the new one
        await fetchCategories();
        setCategoryValue(data.category_id);
      } else {
        Alert.alert("Error", data.message || "Failed to add category");
      }
    } catch (error) {
      console.error("Error adding category:", error);
      Alert.alert("Error", "Failed to connect to server");
    } finally {
      setIsAddingCategory(false);
    }
  };

  const handleSave = async () => {
    if (!categoryValue) {
      return Alert.alert("Missing Info", "Please select a category");
    }
    if (!amount || parseFloat(amount) <= 0) {
      return Alert.alert("Invalid Amount", "Please enter a valid amount");
    }
    if (!purchaseDate) {
      return Alert.alert("Missing Date", "Please select a purchase date");
    }
    if (isRecurring && !frequencyValue) {
      return Alert.alert("Missing Frequency", "Please select recurring frequency");
    }

    // Check if purchase would exceed credit limit
    if (cardData) {
      const newBalance = parseFloat(cardData.current_balance) + parseFloat(amount);
      const creditLimit = parseFloat(cardData.credit_limit);
      const utilizationPercentage = (newBalance / creditLimit) * 100;
      
      if (newBalance > creditLimit) {
        return Alert.alert(
          "Credit Limit Exceeded",
          `This purchase would exceed your credit limit.\n\nCurrent Balance: ₱${parseFloat(cardData.current_balance).toLocaleString()}\nCredit Limit: ₱${creditLimit.toLocaleString()}\nAvailable Credit: ₱${parseFloat(cardData.available_credit).toLocaleString()}`
        );
      }
      
      // Warning if approaching limit (80% or more)
      if (utilizationPercentage >= 80 && utilizationPercentage < 100) {
        Alert.alert(
          "High Credit Utilization Warning",
          `This purchase will bring your credit utilization to ${utilizationPercentage.toFixed(1)}%.\n\nNew Balance: ₱${newBalance.toLocaleString()}\nAvailable Credit: ₱${(creditLimit - newBalance).toLocaleString()}\n\nHigh utilization may affect your credit score. Continue?`,
          [
            { text: "Cancel", style: "cancel" },
            { text: "Continue", onPress: () => submitPurchase() }
          ]
        );
        return;
      }
    }

    await submitPurchase();
  };

  const submitPurchase = async () => {
    try {
      setSaving(true);

      const payload = {
        user_id: numericUserId,
        credit_card_id: numericCardId,
        category_id: categoryValue,
        amount: parseFloat(amount),
        merchant_name: merchantName.trim() || null,
        notes: notes.trim() || null,
        expense_date: purchaseDate,
        is_recurring: isRecurring,
        recurring_frequency: isRecurring ? frequencyValue : null
      };

      const response = await fetch(`${API_BASE_URL}/add-expense`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (!response.ok) {
        setSaving(false);
        return Alert.alert("Error", data.message || "Failed to add purchase");
      }

      Alert.alert(
        "Success", 
        `Purchase added successfully!\n\nNew Balance: ₱${data.new_balance.toLocaleString()}\nAvailable Credit: ₱${data.available_credit.toLocaleString()}`,
        [{ text: "OK", onPress: () => router.back() }]
      );
    } catch (error) {
      console.error("Error adding purchase:", error);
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
            <Ionicons name="arrow-back" size={24} color="#E63946" />
          </TouchableOpacity>
          <Text style={styles.title}>Add Purchase</Text>
          <View style={styles.placeholder} />
        </View>

        {/* Card Info Summary */}
        <View style={styles.summaryCard}>
          <Text style={styles.cardName}>
            {cardData.card_provider} - {cardData.card_alias || "Card"}
          </Text>
          <View style={styles.balanceRow}>
            <Text style={styles.balanceLabel}>Available Credit:</Text>
            <Text style={styles.availableCredit}>
              ₱{parseFloat(cardData.available_credit).toLocaleString()}
            </Text>
          </View>
          <View style={styles.balanceRow}>
            <Text style={styles.balanceLabel}>Current Balance:</Text>
            <Text style={styles.balanceAmount}>
              ₱{parseFloat(cardData.current_balance).toLocaleString()}
            </Text>
          </View>
        </View>

        <View style={styles.formCard}>
          {/* Category - NOW REQUIRED */}
          <Text style={styles.label}>Category *</Text>
          <DropDownPicker
            open={categoryOpen}
            value={categoryValue}
            items={categoryItems}
            setOpen={setCategoryOpen}
            setValue={setCategoryValue}
            onChangeValue={handleCategoryChange}
            placeholder="Select category"
            style={styles.dropdown}
            dropDownContainerStyle={styles.dropdownContainer}
            listMode="SCROLLVIEW"
            scrollViewProps={{
              nestedScrollEnabled: true,
            }}
            zIndex={5000}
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

          {/* Merchant Name */}
          <Text style={styles.label}>Merchant Name (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Store or merchant name"
            value={merchantName}
            onChangeText={setMerchantName}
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
          <Text style={styles.label}>Purchase Date *</Text>
          <TextInput
            style={styles.input}
            value={purchaseDate}
            onChangeText={setPurchaseDate}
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
            <Text style={styles.checkboxLabel}>Recurring Purchase</Text>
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
              {saving ? "Saving..." : "Add Purchase"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.cancelButton} onPress={() => router.back()}>
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Add Category Modal */}
      <Modal
        visible={showAddCategory}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowAddCategory(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add New Category</Text>
              <TouchableOpacity
                onPress={() => {
                  setShowAddCategory(false);
                  setNewCategoryName("");
                  setNewCategoryType("Need");
                }}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>
            
            <Text style={styles.modalLabel}>Category Name *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g., Dining, Entertainment, Gas"
              value={newCategoryName}
              onChangeText={setNewCategoryName}
              maxLength={50}
              autoFocus
            />

            <Text style={styles.modalLabel}>Category Type *</Text>
            <Text style={styles.modalDescription}>
              Choose the type that best describes this category
            </Text>
            
            <View style={styles.typeButtonGroup}>
              {[
                { type: "Need", icon: "basket", description: "Essential expenses" },
                { type: "Want", icon: "heart", description: "Non-essential expenses" },
                { type: "Savings", icon: "piggy-bank", description: "Money set aside" }
              ].map((item) => (
                <TouchableOpacity
                  key={item.type}
                  style={[
                    styles.typeButton,
                    newCategoryType === item.type && styles.typeButtonActive,
                  ]}
                  onPress={() => setNewCategoryType(item.type)}
                >
                  <Ionicons 
                    name={item.icon} 
                    size={24} 
                    color={newCategoryType === item.type ? "#fff" : "#666"} 
                  />
                  <Text
                    style={[
                      styles.typeButtonText,
                      newCategoryType === item.type && styles.typeButtonTextActive,
                    ]}
                  >
                    {item.type}
                  </Text>
                  <Text
                    style={[
                      styles.typeButtonDesc,
                      newCategoryType === item.type && styles.typeButtonDescActive,
                    ]}
                  >
                    {item.description}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalCancelButton]}
                onPress={() => {
                  setShowAddCategory(false);
                  setNewCategoryName("");
                  setNewCategoryType("Need");
                }}
                disabled={isAddingCategory}
              >
                <Text style={styles.modalCancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalButton, 
                  styles.modalSaveButton,
                  isAddingCategory && styles.modalButtonDisabled
                ]}
                onPress={handleAddCategory}
                disabled={isAddingCategory}
              >
                <Text style={styles.modalSaveButtonText}>
                  {isAddingCategory ? "Adding..." : "Add Category"}
                </Text>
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
  availableCredit: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#00B14F",
  },
  balanceAmount: {
    fontSize: 16,
    fontWeight: "600",
    color: "#E74C3C",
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
  
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 25,
    width: "100%",
    maxWidth: 400,
    maxHeight: "80%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#333",
  },
  modalCloseButton: {
    padding: 4,
  },
  modalLabel: {
    fontSize: 14,
    color: "#555",
    marginBottom: 8,
    fontWeight: "600",
    marginTop: 10,
  },
  modalDescription: {
    fontSize: 13,
    color: "#999",
    marginBottom: 12,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    backgroundColor: "#f9f9f9",
    marginBottom: 15,
  },
  typeButtonGroup: {
    marginBottom: 20,
  },
  typeButton: {
    paddingVertical: 15,
    paddingHorizontal: 15,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#ddd",
    alignItems: "center",
    marginBottom: 10,
    backgroundColor: "#fff",
  },
  typeButtonActive: {
    backgroundColor: "#E63946",
    borderColor: "#E63946",
  },
  typeButtonText: {
    fontSize: 16,
    color: "#333",
    fontWeight: "600",
    marginTop: 8,
  },
  typeButtonTextActive: {
    color: "#fff",
  },
  typeButtonDesc: {
    fontSize: 13,
    color: "#999",
    marginTop: 4,
  },
  typeButtonDescActive: {
    color: "rgba(255,255,255,0.9)",
  },
  modalButtons: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  modalCancelButton: {
    backgroundColor: "#f0f0f0",
  },
  modalCancelButtonText: {
    color: "#666",
    fontSize: 16,
    fontWeight: "600",
  },
  modalSaveButton: {
    backgroundColor: "#E63946",
  },
  modalSaveButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  modalButtonDisabled: {
    opacity: 0.6,
  },
});