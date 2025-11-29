import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Dimensions } from "react-native";
import { Calendar } from "react-native-calendars";
import { useLocalSearchParams } from "expo-router";
import { API_BASE_URL } from "../config";
import { PieChart } from "react-native-chart-kit";

export default function TransactionHistory() {
  const { userId } = useLocalSearchParams();
  const numericUserId = Number(userId);

  const [selectedView, setSelectedView] = useState("daily"); // daily | weekly | calendar
  const [transactions, setTransactions] = useState([]);
  const [markedDates, setMarkedDates] = useState({});
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [budgetSummary, setBudgetSummary] = useState(null);
  const [visibleMonth, setVisibleMonth] = useState(new Date().toISOString().slice(0, 7)); // YYYY-MM

  // Fetch transactions & budget summary whenever relevant changes
  useEffect(() => {
    fetchTransactions();
  }, [selectedView, selectedDate]);

  useEffect(() => {
    if (selectedView === "calendar") {
      fetchBudgetSummary(visibleMonth);
    } else {
      fetchBudgetSummary();
    }
  }, [selectedView, selectedDate, visibleMonth]);

  // Fetch transactions
  const fetchTransactions = async () => {
    if (!numericUserId) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ user_id: numericUserId, range: selectedView });
      const response = await fetch(`${API_BASE_URL}/transaction-history?${params}`);
      const data = await response.json();
      setTransactions(data || []);
      if (selectedView === "calendar") prepareCalendarData(data || []);
    } catch (error) {
      console.error("Error fetching transactions:", error);
      setTransactions([]);
    } finally {
      setLoading(false);
    }
  };

  // Fetch budget summary (accept optional month param for calendar)
  const fetchBudgetSummary = async (month) => {
    if (!numericUserId) return;
    try {
      const params = new URLSearchParams({ user_id: numericUserId });

      if (selectedView === "calendar") {
        params.append("range", "monthly");
        params.append("month", month || visibleMonth);
      } else if (selectedView === "daily" && selectedDate) {
        params.append("range", "daily");
        params.append("date", selectedDate);
      } else if (selectedView === "weekly" && selectedDate) {
        params.append("range", "weekly");
        params.append("week_start", getWeekStart(selectedDate));
      } else {
        params.append("range", "all");
      }

      const response = await fetch(`${API_BASE_URL}/user-budgets-summary?${params}`);
      const data = await response.json();
      setBudgetSummary(data);
    } catch (error) {
      console.error("Error fetching budget summary:", error);
    }
  };

  const getWeekStart = (dateStr) => {
    const date = new Date(dateStr);
    const day = date.getDay();
    const diff = date.getDate() - day;
    return new Date(date.setDate(diff)).toISOString().split("T")[0];
  };

  const prepareCalendarData = (data) => {
    const dailyTotals = {};
    data.forEach((tx) => {
      const dateKey = tx.transaction_date;
      if (!dailyTotals[dateKey]) dailyTotals[dateKey] = { income: [], expense: [] };
      const amount = parseFloat(tx.amount);
      const entry = { amount, label: tx.wallet_name || "N/A" };
      if (tx.transaction_type === "Income") dailyTotals[dateKey].income.push(entry);
      else dailyTotals[dateKey].expense.push(entry);
    });

    const marked = {};
    Object.keys(dailyTotals).forEach((date) => {
      const incomeTotal = dailyTotals[date].income.reduce((sum, tx) => sum + tx.amount, 0);
      const expenseTotal = dailyTotals[date].expense.reduce((sum, tx) => sum + tx.amount, 0);
      marked[date] = {
        marked: true,
        customStyles: {
          container: { backgroundColor: "#e0f7f1", borderRadius: 5 },
          text: { color: "#333", fontWeight: "600" },
        },
        incomeTotal,
        expenseTotal,
      };
    });
    setMarkedDates(marked);
  };

  const handleDayPress = (day) => setSelectedDate(day.dateString);

  const getTransactionsForDate = (dateString) =>
    transactions.filter((tx) => tx.transaction_date === dateString);

  const getUniqueCategories = () =>
    Array.from(new Set(transactions.map((tx) => tx.category_name || "Uncategorized"))).sort();

  const getFilteredTransactions = () => {
    if (selectedCategory === "all") return transactions;
    return transactions.filter((tx) => (tx.category_name || "Uncategorized") === selectedCategory);
  };

  const renderTransactionsByDate = () => {
    const filtered = getFilteredTransactions();
    if (!filtered || filtered.length === 0)
      return (
        <View style={{ alignItems: "center", marginTop: 40 }}>
          <Text style={{ fontSize: 16, color: "#999" }}>No transactions found</Text>
        </View>
      );

    const grouped = filtered.reduce((acc, tx) => {
      const dateKey = tx.transaction_date;
      if (!acc[dateKey]) acc[dateKey] = [];
      acc[dateKey].push(tx);
      return acc;
    }, {});

    const sortedDates = Object.keys(grouped).sort((a, b) => new Date(b) - new Date(a));

    return sortedDates.map((date) => (
      <View key={date} style={{ marginBottom: 20 }}>
        <Text style={styles.dateHeader}>
          {new Date(date).toLocaleDateString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </Text>
        {grouped[date].map((tx) => (
          <View key={tx.transaction_id} style={styles.transactionCard}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={styles.txCategory}>{tx.category_name || "Uncategorized"}</Text>
              <View>
                <Text
                  style={[
                    styles.txAmount,
                    tx.transaction_type === "Expense" ? { color: "red" } : { color: "green" },
                  ]}
                >
                  {tx.transaction_type === "Expense" ? "-" : "+"}₱{parseFloat(tx.amount).toLocaleString()}
                </Text>
                <Text style={{ color: "#000", fontSize: 12, textAlign: "right" }}>
                  {tx.wallet_name || "N/A"}
                </Text>
              </View>
            </View>
            <Text style={styles.txNotes}>{tx.notes || "No notes"}</Text>
          </View>
        ))}
      </View>
    ));
  };

  const renderCalendarDateDetail = () => {
    if (!selectedDate) return null;
    const dayTransactions = getTransactionsForDate(selectedDate);
    if (dayTransactions.length === 0)
      return (
        <View style={styles.detailContainer}>
          <Text style={styles.detailDate}>
            {new Date(selectedDate).toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
              year: "numeric",
            })}
          </Text>
          <Text style={{ fontSize: 14, color: "#999", marginTop: 10 }}>No transactions on this date</Text>
        </View>
      );

    return (
      <View style={styles.detailContainer}>
        <Text style={styles.detailDate}>
          {new Date(selectedDate).toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric",
          })}
        </Text>
        {dayTransactions.map((tx) => (
          <View key={tx.transaction_id} style={styles.transactionCard}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={styles.txCategory}>{tx.category_name || "Uncategorized"}</Text>
              <View>
                <Text
                  style={[
                    styles.txAmount,
                    tx.transaction_type === "Expense" ? { color: "red" } : { color: "green" },
                  ]}
                >
                  {tx.transaction_type === "Expense" ? "-" : "+"}₱{parseFloat(tx.amount).toLocaleString()}
                </Text>
                <Text style={{ color: "#000", fontSize: 12, textAlign: "right" }}>
                  {tx.wallet_name || "N/A"}
                </Text>
              </View>
            </View>
            <Text style={styles.txNotes}>{tx.notes || "No notes"}</Text>
          </View>
        ))}
      </View>
    );
  };

  const renderPieChart = () => {
    if (!budgetSummary) return null;

    const spent = Number(budgetSummary.total_spent ?? 0);
    const total = Number(budgetSummary.total_budget ?? 0);
    const remaining = Math.max(total - spent, 0);
    const safeSpent = spent === 0 && remaining === 0 ? 0.01 : spent;
    const safeRemaining = spent === 0 && remaining === 0 ? 0.01 : remaining;

    const chartData = [
      { name: "Spent", value: safeSpent, color: "#FF6B6B", legendFontColor: "#333", legendFontSize: 14 },
      { name: "Remaining", value: safeRemaining, color: "#00B14F", legendFontColor: "#333", legendFontSize: 14 },
    ];

    return (
      <View style={{ backgroundColor: "white", borderRadius: 16, padding: 16, marginVertical: 10 }}>
        <Text style={[styles.header, { fontSize: 18, marginBottom: 10 }]}>Budget Overview</Text>
        <PieChart
          data={chartData}
          width={Dimensions.get("window").width - 40}
          height={200}
          accessor={"value"}
          backgroundColor={"transparent"}
          paddingLeft={"15"}
          chartConfig={{ color: () => "#333", labelColor: () => "#333" }}
          style={{ alignSelf: "center", marginVertical: 10 }}
          hasLegend={true}
        />
        <Text style={styles.budgetText}>₱{spent.toLocaleString()} spent of ₱{total.toLocaleString()}</Text>
      </View>
    );
  };

  return (
    <View style={styles.mainContainer}>
      <View style={styles.container}>
        <Text style={styles.header}>Transaction History</Text>

        {/* Filters */}
        <View style={styles.filterContainer}>
          {["daily", "weekly", "calendar"].map((view) => (
            <TouchableOpacity
              key={view}
              style={[styles.filterButton, selectedView === view && styles.activeFilterButton]}
              onPress={() => {
                setSelectedView(view);
                setSelectedDate(null);
              }}
            >
              <Text style={[styles.filterButtonText, selectedView === view && styles.activeFilterText]}>
                {view.charAt(0).toUpperCase() + view.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}

          {/* Category Dropdown */}
          <View style={styles.categoryDropdownContainer}>
            <TouchableOpacity style={styles.categoryButton} onPress={() => setShowCategoryDropdown(!showCategoryDropdown)}>
              <Text style={styles.categoryButtonText} numberOfLines={1}>
                {selectedCategory === "all" ? "All Categories" : selectedCategory}
              </Text>
              <Text style={{ fontSize: 10, marginLeft: 2 }}>{showCategoryDropdown ? "▲" : "▼"}</Text>
            </TouchableOpacity>

            {showCategoryDropdown && (
              <View style={styles.dropdownMenu}>
                <TouchableOpacity
                  style={styles.dropdownItem}
                  onPress={() => {
                    setSelectedCategory("all");
                    setShowCategoryDropdown(false);
                  }}
                >
                  <Text style={[styles.dropdownItemText, selectedCategory === "all" && styles.activeDropdownItem]}>
                    All Categories
                  </Text>
                </TouchableOpacity>
                {getUniqueCategories().map((category) => (
                  <TouchableOpacity
                    key={category}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setSelectedCategory(category);
                      setShowCategoryDropdown(false);
                    }}
                  >
                    <Text style={[styles.dropdownItemText, selectedCategory === category && styles.activeDropdownItem]}>
                      {category}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </View>

        {/* Content */}
        {loading ? (
          <View style={{ alignItems: "center", marginTop: 40 }}>
            <Text style={{ fontSize: 16, color: "#999" }}>Loading...</Text>
          </View>
        ) : (
          <ScrollView style={{ flex: 1 }}>
            {selectedView === "calendar" ? (
              <>
                <Calendar
                  markingType="custom"
                  markedDates={markedDates}
                  onMonthChange={(month) => {
                    const newMonth = month.dateString.slice(0, 7);
                    setVisibleMonth(newMonth); // <-- updates PieChart
                    setSelectedDate(null);
                  }}
                  dayComponent={({ date, state, marking }) => {
                    const incomeTotal = marking?.incomeTotal || 0;
                    const expenseTotal = marking?.expenseTotal || 0;
                    return (
                      <TouchableOpacity
                        onPress={() => handleDayPress(date)}
                        style={{
                          alignItems: "center",
                          margin: 2,
                          padding: 6,
                          backgroundColor:
                            selectedDate === date.dateString
                              ? "#00B14F"
                              : marking?.marked
                              ? "#e0f7f1"
                              : "transparent",
                          borderRadius: 5,
                          minWidth: 40,
                        }}
                      >
                        <Text
                          style={{
                            color:
                              selectedDate === date.dateString
                                ? "white"
                                : state === "disabled"
                                ? "gray"
                                : "black",
                            fontWeight: "600",
                            fontSize: 14,
                          }}
                        >
                          {date.day}
                        </Text>
                        {incomeTotal > 0 && (
                          <Text
                            style={{
                              fontSize: 10,
                              color: selectedDate === date.dateString ? "white" : "green",
                              fontWeight: "600",
                            }}
                          >
                            +₱{incomeTotal.toLocaleString()}
                          </Text>
                        )}
                        {expenseTotal > 0 && (
                          <Text
                            style={{
                              fontSize: 10,
                              color: selectedDate === date.dateString ? "white" : "red",
                              fontWeight: "600",
                            }}
                          >
                            -₱{expenseTotal.toLocaleString()}
                          </Text>
                        )}
                      </TouchableOpacity>
                    );
                  }}
                />

                {renderCalendarDateDetail()}
              </>
            ) : (
              renderTransactionsByDate()
            )}

            {/* PieChart */}
            {renderPieChart()}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mainContainer: { flex: 1, backgroundColor: "#f5f5f5" },
  container: { flex: 1, padding: 20, paddingBottom: 80 },
  header: { fontSize: 24, fontWeight: "bold", color: "#00B14F", marginBottom: 20 },
  filterContainer: { flexDirection: "row", alignItems: "center", marginBottom: 15, gap: 10 },
  filterButton: { backgroundColor: "#e0e0e0", paddingVertical: 8, paddingHorizontal: 16, borderRadius: 20 },
  activeFilterButton: { backgroundColor: "#00B14F" },
  filterButtonText: { color: "#333", fontWeight: "600", fontSize: 14 },
  activeFilterText: { color: "#fff" },
  categoryDropdownContainer: { position: "relative" },
  categoryButton: { backgroundColor: "#e0e0e0", paddingVertical: 8, paddingHorizontal: 8, borderRadius: 20, flexDirection: "row", alignItems: "center", width: 120, justifyContent: "space-between" },
  categoryButtonText: { color: "#333", fontWeight: "600", fontSize: 14, flex: 1, marginRight: 4 },
  dropdownMenu: { position: "absolute", top: 40, left: 0, backgroundColor: "#fff", borderRadius: 10, shadowColor: "#000", shadowOpacity: 0.15, shadowOffset: { width: 0, height: 2 }, shadowRadius: 4, elevation: 5, zIndex: 1000, minWidth: 180 },
  dropdownItem: { paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: "#f0f0f0" },
  dropdownItemText: { color: "#333", fontSize: 14, fontWeight: "500" },
  activeDropdownItem: { color: "#00B14F", fontWeight: "700" },
  dateHeader: { fontSize: 16, fontWeight: "bold", marginVertical: 10, color: "#00B14F" },
  detailContainer: { marginTop: 20, paddingTop: 15, borderTopWidth: 1, borderTopColor: "#e0e0e0" },
  detailDate: { fontSize: 16, fontWeight: "bold", color: "#00B14F", marginBottom: 10 },
  transactionCard: { backgroundColor: "#fff", borderRadius: 10, padding: 12, marginBottom: 10, shadowColor: "#000", shadowOpacity: 0.1, shadowOffset: { width: 0, height: 2 }, shadowRadius: 4, elevation: 2 },
  txCategory: { fontWeight: "bold", fontSize: 14, color: "#333", flex: 1 },
  txAmount: { fontWeight: "bold", fontSize: 14 },
  txNotes: { color: "#666", fontSize: 12, marginTop: 4 },
  budgetText: { textAlign: "center", fontWeight: "600", fontSize: 14, color: "#333", marginTop: 5 },
  emptyStateText: { textAlign: "center", fontSize: 14, color: "#999", marginVertical: 10 },
});
