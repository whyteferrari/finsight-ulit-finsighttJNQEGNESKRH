import React, { useEffect, useState, useCallback } from "react";
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, RefreshControl } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { API_BASE_URL } from "../config";
import { PieChart } from "react-native-chart-kit";


export default function CreditCardTransactionsList() {
  const [transactions, setTransactions] = useState([]);
  const [cardData, setCardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  const { userId, cardId } = useLocalSearchParams();
  const router = useRouter();
  const numericUserId = Number(userId);
  const numericCardId = Number(cardId);

  useFocusEffect(
    useCallback(() => {
      fetchCardData();
      fetchAllTransactions();
    }, [numericUserId, numericCardId])
  );

  const fetchCardData = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/credit-cards/${numericCardId}?user_id=${numericUserId}`
      );
      const data = await response.json();

      if (response.ok) {
        setCardData(data);
      }
    } catch (error) {
      console.error("Error fetching card data:", error);
    }
  };

  const fetchAllTransactions = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/credit-cards/${numericCardId}/transactions?user_id=${numericUserId}`
      );
      const data = await response.json();

      if (response.ok) {
        setTransactions(data.transactions || []);
      } else {
        console.error("Failed to fetch transactions:", data.message);
      }
    } catch (error) {
      console.error("Error fetching transactions:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchCardData();
    fetchAllTransactions();
  };

  const groupTransactionsByMonth = () => {
    const grouped = {};
    
    transactions.forEach(transaction => {
      const date = new Date(transaction.transaction_date);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const monthLabel = date.toLocaleDateString('en-US', { 
        year: 'numeric', 
        month: 'long'
      });
      
      if (!grouped[monthKey]) {
        grouped[monthKey] = {
          monthLabel,
          transactions: [],
          total_purchases: 0,
          total_payments: 0
        };
      }
      
      grouped[monthKey].transactions.push(transaction);
      
      // Calculate totals
      if (transaction.transaction_type === 'Purchase' || 
          transaction.transaction_type === 'Fee' || 
          transaction.transaction_type === 'Interest') {
        grouped[monthKey].total_purchases += parseFloat(transaction.amount);
      } else if (transaction.transaction_type === 'Payment' || 
                 transaction.transaction_type === 'Refund') {
        grouped[monthKey].total_payments += parseFloat(transaction.amount);
      }
    });
    
    return grouped;
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#00B14F" />
          </TouchableOpacity>
          <Text style={styles.title}>All Credit Card Transactions</Text>
          <View style={styles.placeholder} />
        </View>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  const groupedTransactions = groupTransactionsByMonth();
  const monthKeys = Object.keys(groupedTransactions).sort((a, b) => b.localeCompare(a));

  // Calculate summary stats
  const totalPurchases = transactions.filter(t => 
    t.transaction_type === 'Purchase' || 
    t.transaction_type === 'Fee' || 
    t.transaction_type === 'Interest'
  ).length;
  
  const totalPayments = transactions.filter(t => 
    t.transaction_type === 'Payment' || 
    t.transaction_type === 'Refund'
  ).length;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#00B14F" />
        </TouchableOpacity>
        <Text style={styles.title}>All Transactions</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {transactions.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="receipt-outline" size={64} color="#ccc" />
            <Text style={styles.emptyText}>No transactions found</Text>
            <Text style={styles.emptySubtext}>
              Start by adding purchases or making payments
            </Text>
          </View>
        ) : (
          <>
            {/* Card Info Banner */}
            {cardData && (
              <View style={styles.cardBanner}>
                <View style={styles.cardBannerLeft}>
                  <Text style={styles.cardBannerTitle}>
                    {cardData.card_alias || cardData.card_provider}
                  </Text>
                  <Text style={styles.cardBannerSubtitle}>
                    •••• {cardData.card_last_four}
                  </Text>
                </View>
                <View style={styles.cardBannerRight}>
                  <Text style={styles.cardBalance}>
                    ₱{parseFloat(cardData.current_balance).toLocaleString()}
                  </Text>
                  <Text style={styles.cardBalanceLabel}>Current Balance</Text>
                </View>
              </View>
            )}

            {/* Summary Card */}
            <View style={styles.summaryCard}>
              <View style={styles.summaryRow}>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Total</Text>
                  <Text style={styles.summaryValue}>{transactions.length}</Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Purchases</Text>
                  <Text style={[styles.summaryValue, styles.purchaseText]}>
                    {totalPurchases}
                  </Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Payments</Text>
                  <Text style={[styles.summaryValue, styles.paymentText]}>
                    {totalPayments}
                  </Text>
                </View>
              </View>
            </View>

            {/* Grouped Transactions by Month */}
            {monthKeys.map((monthKey) => {
              const monthData = groupedTransactions[monthKey];
              return (
                <View key={monthKey} style={styles.monthGroup}>
                  <View style={styles.monthHeader}>
                    <View>
                      <Text style={styles.monthTitle}>{monthData.monthLabel}</Text>
                      <Text style={styles.monthSubtitle}>
                        {monthData.transactions.length} transactions
                      </Text>
                    </View>
                    <View style={styles.monthSummary}>
                      <Text style={styles.monthSpent}>
                        ₱{monthData.total_purchases.toLocaleString()}
                      </Text>
                      <Text style={styles.monthLabel}>spent</Text>
                    </View>
                  </View>

                  {monthData.transactions
                    .sort((a, b) => new Date(b.transaction_date) - new Date(a.transaction_date))
                    .map((transaction) => {
                      const isPayment = transaction.transaction_type === "Payment" || 
                                       transaction.transaction_type === "Refund";
                      
                      return (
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
                              styles.iconCircle,
                              isPayment ? styles.paymentCircle : styles.purchaseCircle
                            ]}>
                              <Ionicons
                                name={isPayment ? "arrow-down" : "arrow-up"}
                                size={20}
                                color="#fff"
                              />
                            </View>
                            <View style={styles.transactionDetails}>
                              <Text style={styles.transactionMerchant}>
                                {transaction.merchant_name || 
                                 transaction.category_name || 
                                 transaction.transaction_type}
                              </Text>
                              <Text style={styles.transactionDate}>
                                {new Date(transaction.transaction_date).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric'
                                })}
                              </Text>
                              {transaction.notes && (
                                <Text style={styles.transactionNotes} numberOfLines={1}>
                                  {transaction.notes}
                                </Text>
                              )}
                              {transaction.is_recurring && (
                                <Text style={styles.recurringBadge}>
                                  🔄 {transaction.recurring_frequency}
                                </Text>
                              )}
                            </View>
                          </View>
                          <View style={styles.transactionRight}>
                            <Text
                              style={[
                                styles.transactionAmount,
                                isPayment ? styles.paymentAmount : styles.purchaseAmount,
                              ]}
                            >
                              {isPayment ? "-" : "+"}₱
                              {parseFloat(transaction.amount).toLocaleString()}
                            </Text>
                            <Ionicons name="chevron-forward" size={20} color="#999" />
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                </View>
              );
            })}
          </>
        )}
        {/* Card Info Banner */}
{cardData && (
  <>
    <View style={styles.cardBanner}>
      <View style={styles.cardBannerLeft}>
        <Text style={styles.cardBannerTitle}>
          {cardData.card_alias || cardData.card_provider}
        </Text>
        <Text style={styles.cardBannerSubtitle}>
          •••• {cardData.card_last_four}
        </Text>
      </View>
      <View style={styles.cardBannerRight}>
        <Text style={styles.cardBalance}>
          ₱{parseFloat(cardData.current_balance).toLocaleString()}
        </Text>
        <Text style={styles.cardBalanceLabel}>Current Balance</Text>
      </View>
    </View>

    {/* Credit Card Usage PieChart */}
    <View style={styles.budgetContainer}>
    <Text style={styles.budgetTitle}>Limit Overview</Text>
      <PieChart
        data={[
          {
            name: "Spent",
            amount: parseFloat(cardData.current_balance),
            color: "#FF6B6B",
            legendFontColor: "#333",
            legendFontSize: 14,
          },
          {
            name: "Remaining",
            amount: Math.max(
              parseFloat(cardData.credit_limit) - parseFloat(cardData.current_balance),
              0
            ),
            color: "#00B14F",
            legendFontColor: "#333",
            legendFontSize: 14,
          },
        ]}
        width={350}
        height={200}
        accessor="amount"
        backgroundColor="transparent"
        paddingLeft="15"
        chartConfig={{ color: () => "#333" }}
        style={{ alignSelf: "center", marginVertical: 10 }}
      />
      <Text style={styles.budgetText}>
        ₱{parseFloat(cardData.current_balance).toLocaleString()} spent of ₱
        {parseFloat(cardData.credit_limit).toLocaleString()}
      </Text>
    </View>
  </>
)}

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
  cardBanner: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#fff",
    margin: 20,
    marginBottom: 10,
    padding: 20,
    borderRadius: 12,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  cardBannerLeft: {
    flex: 1,
  },
  cardBannerTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 4,
  },
  cardBannerSubtitle: {
    fontSize: 14,
    color: "#999",
  },
  cardBannerRight: {
    alignItems: "flex-end",
  },
  cardBalance: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#E74C3C",
    marginBottom: 2,
  },
  cardBalanceLabel: {
    fontSize: 11,
    color: "#999",
  },
  summaryCard: {
    backgroundColor: "#fff",
    marginHorizontal: 20,
    marginBottom: 10,
    borderRadius: 12,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  summaryItem: {
    flex: 1,
    alignItems: "center",
  },
  summaryDivider: {
    width: 1,
    height: 40,
    backgroundColor: "#eee",
  },
  summaryLabel: {
    fontSize: 12,
    color: "#666",
    marginBottom: 8,
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
  },
  purchaseText: {
    color: "#E74C3C",
  },
  paymentText: {
    color: "#00B14F",
  },
  monthGroup: {
    backgroundColor: "#fff",
    marginHorizontal: 20,
    marginBottom: 15,
    borderRadius: 12,
    padding: 15,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 2,
  },
  monthHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 12,
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  monthTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
  },
  monthSubtitle: {
    fontSize: 12,
    color: "#999",
    marginTop: 2,
  },
  monthSummary: {
    alignItems: "flex-end",
  },
  monthSpent: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#E74C3C",
  },
  monthLabel: {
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
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  purchaseCircle: {
    backgroundColor: "#FFE5E5",
  },
  paymentCircle: {
    backgroundColor: "#E8F5E9",
  },
  transactionDetails: {
    flex: 1,
  },
  transactionMerchant: {
    fontSize: 15,
    fontWeight: "600",
    color: "#333",
    marginBottom: 2,
  },
  transactionDate: {
    fontSize: 12,
    color: "#999",
  },
  transactionNotes: {
    fontSize: 12,
    color: "#999",
    marginTop: 2,
  },
  recurringBadge: {
    fontSize: 11,
    color: "#4ECDC4",
    marginTop: 4,
  },
  transactionRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginLeft: 10,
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
    textAlign: "center",
    marginTop: 50,
    fontSize: 16,
    color: "#666",
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 80,
    paddingHorizontal: 40,
  },
  emptyText: {
    textAlign: "center",
    fontSize: 18,
    fontWeight: "600",
    color: "#666",
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    textAlign: "center",
    fontSize: 14,
    color: "#999",
  },
  budgetContainer: {
    backgroundColor: "#fff",
    marginHorizontal: 20,
    marginVertical: 10,
    borderRadius: 12,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
    alignItems: "center",
  },
  budgetText: {
    marginTop: 10,
    fontSize: 14,
    color: "#333",
    fontWeight: "600",
  },
  budgetContainer: {
    backgroundColor: "#fff",
    marginHorizontal: 20,
    marginVertical: 10,
    borderRadius: 12,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  budgetTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8,
    textAlign: "left", // make text align left

  },
  budgetText: {
    marginTop: 10,
    fontSize: 14,
    color: "#333",
    fontWeight: "600",
    textAlign: "center", // make text align left

  },
  
});