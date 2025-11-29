import React, { useState, useEffect, useCallback } from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert, RefreshControl } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { API_BASE_URL } from "../config";

export default function CreditCardDetails() {
  const [cardData, setCardData] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [groupedTransactions, setGroupedTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMoreMonths, setHasMoreMonths] = useState(false);

  const router = useRouter();
  const { userId, cardId } = useLocalSearchParams();
  const numericUserId = Number(userId);
  const numericCardId = Number(cardId);

  useFocusEffect(
    useCallback(() => {
      fetchCardDetails();
      fetchTransactions();
    }, [numericUserId, numericCardId])
  );

  const fetchCardDetails = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/credit-cards/${numericCardId}?user_id=${numericUserId}`
      );
      const data = await response.json();

      if (response.ok) {
        setCardData(data);
      } else {
        console.error("Failed to fetch card details:", data.message);
      }
    } catch (error) {
      console.error("Error fetching card details:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchTransactions = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/credit-cards/${numericCardId}/transactions?user_id=${numericUserId}`
      );
      const data = await response.json();

      if (response.ok) {
        setTransactions(data.transactions || []);
        
        // Group by month (YYYY-MM format)
        const groupedByMonth = {};
        
        (data.transactions || []).forEach(tx => {
          const date = new Date(tx.transaction_date);
          const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
          
          if (!groupedByMonth[monthKey]) {
            groupedByMonth[monthKey] = {
              month: monthKey,
              monthLabel: date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
              transactions: [],
              total_purchases: 0,
              total_payments: 0
            };
          }
          
          groupedByMonth[monthKey].transactions.push(tx);
          
          if (tx.transaction_type === 'Purchase' || tx.transaction_type === 'Fee' || tx.transaction_type === 'Interest') {
            groupedByMonth[monthKey].total_purchases += parseFloat(tx.amount);
          } else if (tx.transaction_type === 'Payment' || tx.transaction_type === 'Refund') {
            groupedByMonth[monthKey].total_payments += parseFloat(tx.amount);
          }
        });
        
        // Sort months descending and show only latest 3 months
        const allMonths = Object.values(groupedByMonth)
          .sort((a, b) => b.month.localeCompare(a.month));
        
        const displayedMonths = allMonths.slice(0, 3);
        
        setGroupedTransactions(displayedMonths);
        setHasMoreMonths(allMonths.length > 3);
      } else {
        console.error("Failed to fetch transactions:", data.message);
      }
    } catch (error) {
      console.error("Error fetching transactions:", error);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchCardDetails();
    fetchTransactions();
  };

  const handleDeleteCard = () => {
    Alert.alert(
      "Delete Credit Card",
      "Are you sure you want to delete this credit card? All transactions will be permanently deleted.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              const response = await fetch(
                `${API_BASE_URL}/credit-cards/${numericCardId}?user_id=${numericUserId}`,
                { method: "DELETE" }
              );
              const data = await response.json();

              if (response.ok) {
                Alert.alert("Success", "Credit card deleted successfully", [
                  { 
                    text: "OK", 
                    onPress: () => router.push(`/Homepage?userId=${numericUserId}&activeTab=creditCards`)
                  }
                ]);
              } else {
                Alert.alert("Error", data.message || "Failed to delete credit card");
              }
            } catch (error) {
              console.error("Error deleting card:", error);
              Alert.alert("Error", "Failed to delete credit card");
            }
          },
        },
      ]
    );
  };

  const getUtilizationColor = (percentage) => {
    if (percentage >= 80) return "#E74C3C";
    if (percentage >= 50) return "#F39C12";
    return "#00B14F";
  };

  // Helper to format backend dates
  const formatBackendDate = (dateString) => {
    if (!dateString) return null;
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  if (!cardData) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Credit card not found</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView 
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#00B14F" />
          </TouchableOpacity>
          <Text style={styles.title}>Card Details</Text>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.headerButton}
              onPress={() => router.push(
                `/creditcards/EditCreditCard?userId=${numericUserId}&cardId=${numericCardId}`
              )}
            >
              <Ionicons name="pencil" size={18} color="#4A90E2" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.headerButton, styles.deleteButton]}
              onPress={handleDeleteCard}
            >
              <Ionicons name="trash" size={18} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Combined Card Visual and Info */}
        <View style={styles.cardContainer}>
          {/* Credit Card Visual */}
          <View style={[
            styles.creditCard, 
            { 
              backgroundColor: cardData.card_color,
              borderWidth: cardData.card_color === '#FFFFFF' ? 1 : 0,
              borderColor: cardData.card_color === '#FFFFFF' ? '#ddd' : 'transparent'
            }
          ]}>
            <View style={styles.cardHeader}>
              <Text style={[
                styles.cardProvider,
                cardData.card_color === '#FFFFFF' ? { color: '#333' } : {}
              ]}>
                {cardData.card_provider}
              </Text>
              <Ionicons 
                name="card" 
                size={24} 
                color={cardData.card_color === '#FFFFFF' ? '#666' : '#fff'} 
              />
            </View>
            
            <Text style={[
              styles.cardAlias,
              cardData.card_color === '#FFFFFF' ? { color: 'rgba(51,51,51,0.7)' } : {}
            ]}>
              {cardData.card_alias || "Credit Card"}
            </Text>
            
            <Text style={[
              styles.cardNumber,
              cardData.card_color === '#FFFFFF' ? { color: '#333' } : {}
            ]}>
              •••• •••• •••• {cardData.card_last_four || "••••"}
            </Text>

            <View style={styles.cardFooter}>
              <View style={styles.dateItem}>
                <Text style={[
                  styles.cardLabel,
                  cardData.card_color === '#FFFFFF' ? { color: 'rgba(51,51,51,0.5)' } : {}
                ]}>
                  BILLING
                </Text>
                <Text style={[
                  styles.cardValue,
                  cardData.card_color === '#FFFFFF' ? { color: '#333' } : {}
                ]}>
                  {cardData.next_billing_date 
                    ? formatBackendDate(cardData.next_billing_date)
                    : `Day ${cardData.billing_day}`
                  }
                </Text>
              </View>
              
              <View style={[
                styles.dateDivider,
                { backgroundColor: cardData.card_color === '#FFFFFF' ? 'rgba(51,51,51,0.3)' : 'rgba(255,255,255,0.3)' }
              ]} />
              
              <View style={styles.dateItem}>
                <Text style={[
                  styles.cardLabel,
                  cardData.card_color === '#FFFFFF' ? { color: 'rgba(51,51,51,0.5)' } : {}
                ]}>
                  DUE
                </Text>
                <Text style={[
                  styles.cardValue,
                  cardData.card_color === '#FFFFFF' ? { color: '#333' } : {}
                ]}>
                  {cardData.next_due_date 
                    ? formatBackendDate(cardData.next_due_date)
                    : `Day ${cardData.due_day}`
                  }
                </Text>
              </View>
            </View>
          </View>

          {/* Card Info Section - Combined with Card */}
          <View style={styles.cardInfoSection}>
            {/* Warning if near limit */}
            {cardData.is_near_limit && (
              <View style={styles.warningBanner}>
                <Ionicons name="warning" size={16} color="#E74C3C" />
                <Text style={styles.warningText}>
                  {cardData.utilization_percentage}% used
                </Text>
              </View>
            )}

            <View style={styles.creditRow}>
              <Text style={styles.creditLabel}>Credit Limit</Text>
              <Text style={styles.creditValue}>
                ₱{parseFloat(cardData.credit_limit).toLocaleString()}
              </Text>
            </View>

            <View style={styles.creditRow}>
              <Text style={styles.creditLabel}>Balance</Text>
              <Text style={[styles.creditValue, styles.balanceAmount]}>
                ₱{parseFloat(cardData.current_balance).toLocaleString()}
              </Text>
            </View>

            <View style={styles.creditRow}>
              <Text style={styles.creditLabel}>Available</Text>
              <Text style={[styles.creditValue, styles.availableAmount]}>
                ₱{parseFloat(cardData.available_credit).toLocaleString()}
              </Text>
            </View>

            {/* Utilization Bar */}
            <View style={styles.utilizationContainer}>
              <View style={styles.utilizationBarBackground}>
                <View
                  style={[
                    styles.utilizationBarFill,
                    {
                      width: `${Math.min(cardData.utilization_percentage, 100)}%`,
                      backgroundColor: getUtilizationColor(cardData.utilization_percentage)
                    }
                  ]}
                />
              </View>
              <Text style={[
                styles.utilizationPercentage,
                { color: getUtilizationColor(cardData.utilization_percentage) }
              ]}>
                {cardData.utilization_percentage}%
              </Text>
            </View>

            {/* Additional Info */}
            {(cardData.interest_rate > 0 || cardData.minimum_payment > 0) && (
              <View style={styles.additionalInfoSection}>
                {cardData.interest_rate > 0 && (
                  <View style={styles.additionalInfo}>
                    <Text style={styles.additionalInfoLabel}>Interest</Text>
                    <Text style={styles.additionalInfoValue}>{cardData.interest_rate}% APR</Text>
                  </View>
                )}

                {cardData.minimum_payment > 0 && (
                  <View style={styles.additionalInfo}>
                    <Text style={styles.additionalInfoLabel}>Min Payment</Text>
                    <Text style={styles.additionalInfoValue}>
                      ₱{parseFloat(cardData.minimum_payment).toLocaleString()}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActions}>
          <TouchableOpacity
            style={[styles.actionButton, styles.payButton]}
            onPress={() => router.push(
              `/creditcards/PayCreditCard?userId=${numericUserId}&cardId=${numericCardId}`
            )}
          >
            <Ionicons name="cash" size={24} color="#fff" />
            <Text style={styles.actionButtonText}>Pay Card</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.transactionButton]}
            onPress={() => router.push(
              `/creditcards/AddPurchaseCreditCard?userId=${numericUserId}&cardId=${numericCardId}`
            )}
          >
            <Ionicons name="add-circle" size={24} color="#fff" />
            <Text style={styles.actionButtonText}>Add Purchase</Text>
          </TouchableOpacity>
        </View>

        {/* Transactions Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Transactions</Text>
            {transactions.length > 0 && (
              <TouchableOpacity
                onPress={() => router.push(
                  `/transactions/CreditCardTransactionsList?userId=${numericUserId}&cardId=${numericCardId}`
                )}
              >
                <Text style={styles.viewAllText}>View All</Text>
              </TouchableOpacity>
            )}
          </View>

          {transactions.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="receipt-outline" size={48} color="#ccc" />
              <Text style={styles.emptyStateText}>No transactions yet</Text>
              <Text style={styles.emptyStateSubtext}>
                Add purchases or make payments to see them here
              </Text>
            </View>
          ) : (
            <>
              {groupedTransactions.map((monthGroup) => (
                <View key={monthGroup.month} style={styles.cycleGroup}>
                  <View style={styles.cycleHeader}>
                    <View>
                      <Text style={styles.cycleTitle}>
                        {monthGroup.monthLabel}
                      </Text>
                      <Text style={styles.cycleSubtitle}>
                        {monthGroup.transactions.length} transactions
                      </Text>
                    </View>
                    <View style={styles.cycleSummary}>
                      <Text style={styles.cyclePurchases}>
                        ₱{monthGroup.total_purchases.toLocaleString()}
                      </Text>
                      <Text style={styles.cycleSummaryLabel}>spent</Text>
                    </View>
                  </View>

                  {monthGroup.transactions.map((transaction) => (
                    <TouchableOpacity
                      key={transaction.cc_transaction_id}
                      style={styles.transactionItem}
                      onPress={() => router.push(
                        `/transactions/CreditCardTransactionsDetails?userId=${numericUserId}&cardId=${numericCardId}&transactionId=${transaction.cc_transaction_id}`
                      )}
                      activeOpacity={0.7}
                    >
                      <View style={styles.transactionLeft}>
                        <View style={[
                          styles.transactionIcon,
                          transaction.transaction_type === "Payment"
                            ? styles.paymentIcon
                            : styles.purchaseIcon
                        ]}>
                          <Ionicons
                            name={transaction.transaction_type === "Payment" ? "arrow-down" : "arrow-up"}
                            size={16}
                            color="#fff"
                          />
                        </View>
                        <View style={styles.transactionDetails}>
                          <Text style={styles.transactionMerchant}>
                            {transaction.merchant_name || transaction.category_name || "Transaction"}
                          </Text>
                          <Text style={styles.transactionDate}>
                            {new Date(transaction.transaction_date).toLocaleDateString()}
                          </Text>
                          {transaction.notes && (
                            <Text style={styles.transactionNotes} numberOfLines={1}>
                              {transaction.notes}
                            </Text>
                          )}
                        </View>
                      </View>
                      <View style={styles.transactionRight}>
                        <Text style={[
                          styles.transactionAmount,
                          transaction.transaction_type === "Payment"
                            ? styles.paymentAmount
                            : styles.purchaseAmount
                        ]}>
                          {transaction.transaction_type === "Payment" ? "-" : "+"}₱
                          {parseFloat(transaction.amount).toLocaleString()}
                        </Text>
                        <Ionicons name="chevron-forward" size={20} color="#999" />
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              ))}
            </>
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
  headerActions: {
    flexDirection: "row",
    gap: 10,
  },
  headerButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: "#f0f0f0",
  },
  deleteButton: {
    backgroundColor: "#FF6B6B",
  },
  cardContainer: {
    margin: 20,
    backgroundColor: "#fff",
    borderRadius: 15,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 5,
    overflow: "hidden",
  },
  creditCard: {
    padding: 20,
    minHeight: 170,
    justifyContent: "space-between",
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  cardProvider: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#fff",
  },
  cardAlias: {
    fontSize: 14,
    color: "rgba(255,255,255,0.9)",
    marginBottom: 15,
  },
  cardNumber: {
    fontSize: 20,
    color: "#fff",
    letterSpacing: 2,
    marginBottom: 15,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "left",
    gap: 15,
  },  
  dateItem: {
    alignItems: "center",
  },
  dateDivider: {
    width: 1,
    height: 30,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  cardLabel: {
    fontSize: 10,
    color: "rgba(255,255,255,0.7)",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  cardValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#fff",
    marginTop: 4,
  },
  cardInfoSection: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: "#f0f0f0",
  },
  warningBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF5F5",
    padding: 10,
    borderRadius: 8,
    marginBottom: 15,
    gap: 8,
  },
  warningText: {
    fontSize: 12,
    color: "#E74C3C",
    fontWeight: "600",
  },
  creditRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  creditLabel: {
    fontSize: 14,
    color: "#666",
  },
  creditValue: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
  },
  balanceAmount: {
    color: "#E74C3C",
  },
  availableAmount: {
    color: "#00B14F",
  },
  utilizationContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 15,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: "#f0f0f0",
  },
  utilizationBarBackground: {
    flex: 1,
    height: 10,
    backgroundColor: "#f0f0f0",
    borderRadius: 5,
    overflow: "hidden",
  },
  utilizationBarFill: {
    height: "100%",
    borderRadius: 5,
  },
  utilizationPercentage: {
    fontSize: 14,
    fontWeight: "bold",
    minWidth: 45,
    textAlign: "right",
  },
  additionalInfoSection: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 15,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: "#f0f0f0",
  },
  additionalInfo: {
    flex: 1,
  },
  additionalInfoLabel: {
    fontSize: 12,
    color: "#999",
    marginBottom: 4,
  },
  additionalInfoValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
  },
  quickActions: {
    flexDirection: "row",
    gap: 15,
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 3,
  },
  payButton: {
    backgroundColor: "#00B14F",
  },
  transactionButton: {
    backgroundColor: "#4A90E2",
  },
  actionButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "bold",
  },
  section: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
  },
  viewAllText: {
    fontSize: 14,
    color: "#00B14F",
    fontWeight: "600",
  },
  emptyState: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 40,
    alignItems: "center",
  },
  emptyStateText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#666",
    marginTop: 12,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: "#999",
    textAlign: "center",
    marginTop: 4,
  },
  cycleGroup: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 15,
    marginBottom: 15,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 2,
  },
  cycleHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
    marginBottom: 10,
  },
  cycleTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#333",
  },
  cycleSubtitle: {
    fontSize: 12,
    color: "#999",
    marginTop: 2,
  },
  cycleSummary: {
    alignItems: "flex-end",
  },
  cyclePurchases: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#E74C3C",
  },
  cycleSummaryLabel: {
    fontSize: 11,
    color: "#999",
  },
  transactionItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f5f5f5",
  },
  transactionLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  transactionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  purchaseIcon: {
    backgroundColor: "#FFE5E5",
  },
  paymentIcon: {
    backgroundColor: "#E8F5E9",
  },
  transactionDetails: {
    flex: 1,
  },
  transactionMerchant: {
    fontSize: 15,
    fontWeight: "600",
    color: "#333",
  },
  transactionDate: {
    fontSize: 12,
    color: "#999",
    marginTop: 2,
  },
  transactionNotes: {
    fontSize: 12,
    color: "#999",
    marginTop: 2,
  },
  transactionRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  transactionAmount: {
    fontSize: 15,
    fontWeight: "bold",
  },
  purchaseAmount: {
    color: "#E74C3C",
  },
  paymentAmount: {
    color: "#00B14F",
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