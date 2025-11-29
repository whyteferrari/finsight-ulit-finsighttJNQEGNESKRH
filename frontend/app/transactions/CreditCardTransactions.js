import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, TextInput } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { API_BASE_URL } from "../config";

export default function CreditCardTransactions() {
  const [transaction, setTransaction] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editedAmount, setEditedAmount] = useState("");
  const [editedMerchant, setEditedMerchant] = useState("");
  const [editedNotes, setEditedNotes] = useState("");
  const [loading, setLoading] = useState(true);

  const router = useRouter();
  const { userId, cardId, transactionId } = useLocalSearchParams();
  const numericUserId = Number(userId);
  const numericCardId = Number(cardId);
  const numericTransactionId = Number(transactionId);

  useEffect(() => {
    fetchTransactionDetails();
  }, []);

  const fetchTransactionDetails = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/credit-cards/${numericCardId}/transactions?user_id=${numericUserId}`
      );
      const data = await response.json();

      if (response.ok) {
        const foundTransaction = data.transactions.find(
          t => t.cc_transaction_id === numericTransactionId
        );
        
        if (foundTransaction) {
          setTransaction(foundTransaction);
          setEditedAmount(foundTransaction.amount.toString());
          setEditedMerchant(foundTransaction.merchant_name || "");
          setEditedNotes(foundTransaction.notes || "");
        } else {
          Alert.alert("Error", "Transaction not found");
          router.back();
        }
      }
    } catch (error) {
      console.error("Error fetching transaction:", error);
      Alert.alert("Error", "Failed to load transaction details");
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = () => {
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditedAmount(transaction.amount.toString());
    setEditedMerchant(transaction.merchant_name || "");
    setEditedNotes(transaction.notes || "");
  };

  const handleSaveEdit = async () => {
    if (!editedAmount || parseFloat(editedAmount) <= 0) {
      Alert.alert("Error", "Amount must be greater than 0");
      return;
    }

    try {
      const response = await fetch(
        `${API_BASE_URL}/credit-cards/${numericCardId}/transactions/${numericTransactionId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: numericUserId,
            amount: parseFloat(editedAmount),
            merchant_name: editedMerchant,
            notes: editedNotes,
            category_id: transaction.category_id,
          }),
        }
      );

      const data = await response.json();

      if (response.ok) {
        Alert.alert("Success", "Transaction updated successfully");
        setIsEditing(false);
        fetchTransactionDetails();
      } else {
        Alert.alert("Error", data.message || "Failed to update transaction");
      }
    } catch (error) {
      console.error("Error updating transaction:", error);
      Alert.alert("Error", "Failed to update transaction");
    }
  };

  const handleDelete = () => {
    Alert.alert(
      "Delete Transaction",
      "Are you sure you want to delete this transaction? This will update your credit card balance.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              const response = await fetch(
                `${API_BASE_URL}/credit-cards/${numericCardId}/transactions/${numericTransactionId}?user_id=${numericUserId}`,
                { method: "DELETE" }
              );

              const data = await response.json();

              if (response.ok) {
                Alert.alert("Success", "Transaction deleted successfully", [
                  { text: "OK", onPress: () => router.back() }
                ]);
              } else {
                Alert.alert("Error", data.message || "Failed to delete transaction");
              }
            } catch (error) {
              console.error("Error deleting transaction:", error);
              Alert.alert("Error", "Failed to delete transaction");
            }
          }
        }
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  if (!transaction) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Transaction not found</Text>
      </View>
    );
  }

  const isExpense = transaction.transaction_type === "Purchase" || 
                    transaction.transaction_type === "Fee" || 
                    transaction.transaction_type === "Interest";

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#00B14F" />
          </TouchableOpacity>
          <Text style={styles.title}>Transaction Details</Text>
          <TouchableOpacity
            style={styles.deleteButton}
            onPress={handleDelete}
          >
            <Ionicons name="trash" size={20} color="#FF6B6B" />
          </TouchableOpacity>
        </View>

        {/* Amount Card */}
        <View style={styles.amountCard}>
          <Text style={styles.amountLabel}>Amount</Text>
          {isEditing ? (
            <TextInput
              style={styles.amountInput}
              value={editedAmount}
              onChangeText={setEditedAmount}
              keyboardType="decimal-pad"
              placeholder="0.00"
            />
          ) : (
            <Text style={[
              styles.amount,
              isExpense ? styles.expenseAmount : styles.paymentAmount
            ]}>
              {isExpense ? "+" : "-"}₱{parseFloat(transaction.amount).toLocaleString()}
            </Text>
          )}
          <Text style={styles.transactionType}>
            {transaction.transaction_type}
          </Text>
        </View>

        {/* Details Card */}
        <View style={styles.detailsCard}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Category</Text>
            <Text style={styles.detailValue}>
              {transaction.category_name || "Uncategorized"}
            </Text>
          </View>

          {/* Merchant - Editable */}
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Merchant</Text>
            {isEditing ? (
              <TextInput
                style={styles.detailInput}
                value={editedMerchant}
                onChangeText={setEditedMerchant}
                placeholder="Merchant name"
              />
            ) : (
              <Text style={styles.detailValue}>
                {transaction.merchant_name || "N/A"}
              </Text>
            )}
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Date</Text>
            <Text style={styles.detailValue}>
              {new Date(transaction.transaction_date).toLocaleDateString('en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              })}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Billing Cycle</Text>
            <Text style={styles.detailValue}>{transaction.billing_cycle}</Text>
          </View>

          {transaction.is_recurring && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Recurring</Text>
              <Text style={styles.detailValue}>
                {transaction.recurring_frequency}
              </Text>
            </View>
          )}

          {/* Notes - Editable */}
          {(transaction.notes || isEditing) && (
            <View style={styles.notesSection}>
              <Text style={styles.notesLabel}>Notes</Text>
              {isEditing ? (
                <TextInput
                  style={styles.notesInput}
                  value={editedNotes}
                  onChangeText={setEditedNotes}
                  placeholder="Add notes (optional)"
                  multiline
                />
              ) : (
                <Text style={styles.notesText}>{transaction.notes}</Text>
              )}
            </View>
          )}
        </View>

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          {isEditing ? (
            <>
              <TouchableOpacity
                style={[styles.actionButton, styles.saveButton]}
                onPress={handleSaveEdit}
              >
                <Ionicons name="checkmark-circle" size={20} color="#fff" />
                <Text style={styles.actionButtonText}>Save</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, styles.cancelButton]}
                onPress={handleCancelEdit}
              >
                <Ionicons name="close-circle" size={20} color="#fff" />
                <Text style={styles.actionButtonText}>Cancel</Text>
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity
              style={styles.editButton}
              onPress={handleEdit}
            >
              <Ionicons name="pencil" size={20} color="#fff" />
              <Text style={styles.editButtonText}>Edit Transaction</Text>
            </TouchableOpacity>
          )}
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
  deleteButton: {
    padding: 8,
  },
  amountCard: {
    backgroundColor: "#fff",
    margin: 20,
    padding: 30,
    borderRadius: 15,
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 5,
  },
  amountLabel: {
    fontSize: 14,
    color: "#999",
    marginBottom: 8,
  },
  amount: {
    fontSize: 42,
    fontWeight: "bold",
    marginBottom: 8,
  },
  expenseAmount: {
    color: "#E74C3C",
  },
  paymentAmount: {
    color: "#00B14F",
  },
  transactionType: {
    fontSize: 16,
    color: "#666",
    fontWeight: "600",
  },
  amountInput: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#333",
    borderBottomWidth: 2,
    borderBottomColor: "#4A90E2",
    paddingHorizontal: 10,
    paddingVertical: 5,
    textAlign: "center",
    minWidth: 150,
  },
  detailsCard: {
    backgroundColor: "#fff",
    marginHorizontal: 20,
    marginBottom: 20,
    padding: 20,
    borderRadius: 15,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 5,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  detailLabel: {
    fontSize: 14,
    color: "#666",
  },
  detailValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
    textAlign: "right",
    flex: 1,
    marginLeft: 16,
  },
  detailInput: {
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
    textAlign: "right",
    flex: 1,
    marginLeft: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#4A90E2",
    paddingVertical: 4,
  },
  notesSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#f0f0f0",
  },
  notesLabel: {
    fontSize: 14,
    color: "#666",
    marginBottom: 8,
  },
  notesText: {
    fontSize: 14,
    color: "#333",
    lineHeight: 20,
  },
  notesInput: {
    fontSize: 14,
    color: "#333",
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    padding: 10,
    minHeight: 80,
    textAlignVertical: "top",
  },
  actionButtons: {
    flexDirection: "row",
    gap: 15,
    marginHorizontal: 20,
    marginBottom: 30,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 12,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 3,
  },
  saveButton: {
    backgroundColor: "#00B14F",
  },
  cancelButton: {
    backgroundColor: "#999",
  },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#4A90E2",
    paddingVertical: 16,
    borderRadius: 12,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 3,
  },
  actionButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  editButtonText: {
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
  errorText: {
    fontSize: 16,
    color: "#FF6B6B",
    textAlign: "center",
    marginTop: 50,
  },
});