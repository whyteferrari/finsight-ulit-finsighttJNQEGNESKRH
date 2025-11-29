import React, { useEffect, useState, useCallback } from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons, FontAwesome5, MaterialIcons } from '@expo/vector-icons';
import { API_BASE_URL } from "./config"; 

export default function Homepage() {
  const [userName, setUserName] = useState("User");
  const [wallets, setWallets] = useState([]);
  const [creditCards, setCreditCards] = useState([]);
  const [greeting, setGreeting] = useState("Hello");
  const [activeTab, setActiveTab] = useState("wallets");
  const [hasBudgets, setHasBudgets] = useState(false);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);
  const { activeTab: paramActiveTab } = useLocalSearchParams();

  const router = useRouter();
  const { userId } = useLocalSearchParams();
  const numericUserId = Number(userId);

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) setGreeting("Good morning");
    else if (hour >= 12 && hour < 18) setGreeting("Good afternoon");
    else if (hour >= 18 && hour < 21) setGreeting("Good evening");
    else setGreeting("Good night");
  }, []);

  // Helper function to format dates
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const month = date.toLocaleDateString('en-US', { month: 'short' });
    const day = date.getDate();
    return `${month} ${day}`;
  };

    // 🔥 Function to check for unread notifications (UPDATE)
  const checkUnreadNotifications = useCallback(async () => {
    if (!numericUserId) return;
    
    try {
      const response = await fetch(`${API_BASE_URL}/user-notifications?user_id=${numericUserId}`);
      const notifications = await response.json();
      setHasUnreadNotifications(Array.isArray(notifications) && notifications.length > 0);
    } catch (error) {
      console.error("Error checking notifications:", error);
      setHasUnreadNotifications(false);
    }
  }, [numericUserId]);


  useFocusEffect(
    useCallback(() => {
      if (!numericUserId) return;

      fetch(`${API_BASE_URL}/user?user_id=${numericUserId}`)
        .then(res => res.json())
        .then(data => setUserName(data.full_name || data.name || "User"))
        .catch(() => setUserName("User"));

      fetch(`${API_BASE_URL}/wallets?user_id=${numericUserId}`)
        .then(res => res.json())
        .then(data => setWallets(Array.isArray(data) ? data : []))
        .catch(() => setWallets([]));

// Fetch credit cards with dates
fetch(`${API_BASE_URL}/credit-cards?user_id=${numericUserId}`)
  .then(res => res.json())
  .then(data => {
    console.log("=== CREDIT CARDS FULL RESPONSE ===");
    console.log("Number of cards:", data.length);
    
    // Log EVERYTHING for each card
    data.forEach((card, index) => {
      console.log(`\nCard ${index + 1} - FULL DATA:`, {
        id: card.credit_card_id,
        provider: card.card_provider,
        alias: card.card_alias,
        color: card.card_color,
        billing_day: card.billing_day,
        due_day: card.due_day,
        next_billing_date: card.next_billing_date,
        next_due_date: card.next_due_date,
        utilization: card.utilization_percentage,
        is_near_limit: card.is_near_limit
      });
    });
    
    setCreditCards(Array.isArray(data) ? data : []);
  })
  .catch((error) => {
    console.error("Error fetching credit cards:", error);
    setCreditCards([]);
  });

      fetch(`${API_BASE_URL}/user-budgets?user_id=${numericUserId}`)
        .then(res => res.json())
        .then(data => setHasBudgets(Array.isArray(data) && data.length > 0))
        .catch(() => setHasBudgets(false));
        // 🔥 Check for unread notifications
      checkUnreadNotifications();
    }, [numericUserId, checkUnreadNotifications])
  );

  // 🔥 Poll for new notifications every 30 seconds
  useEffect(() => {
    if (!numericUserId) return;

    const interval = setInterval(() => {
      checkUnreadNotifications();
    }, 30000);

    return () => clearInterval(interval);
  }, [numericUserId, checkUnreadNotifications]);

// ROUTES

  const handleWalletPress = (wallet) => {
    router.push(`wallets/WalletDetails?userId=${numericUserId}&walletId=${wallet.wallet_id}`);
  };

  const handleCreditCardPress = (card) => {
    router.push(`/creditcards/CreditCardDetails?userId=${numericUserId}&cardId=${card.credit_card_id}`);
  };

  const handleAddExpense = () => {
    router.push(`/expenses/AddExpenses?userId=${numericUserId}`);
  };

  const handleAddIncome = () => {
    router.push(`/income/AddIncome?userId=${numericUserId}`);
  };

  const handleBudget = () => {
    if (hasBudgets) {
      router.push(`/budget/BudgetList?userId=${numericUserId}`);
    } else {
      router.push(`/budget/AddBudget?userId=${numericUserId}`);
    }
  };

  // 🔥 Handle notification press
  const handleNotificationPress = async () => {
    setHasUnreadNotifications(false);
    
    try {
      await fetch(`${API_BASE_URL}/mark-notifications-read`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ user_id: numericUserId }),
      });
    } catch (error) {
      console.error("Error marking notifications as read:", error);
    }
    
    router.push(`/Notifications?userId=${numericUserId}`);
  };

  return (
    <View style={styles.mainContainer}>
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        
        {/* 🔥 Greeting with Notification Icon */}
        <View style={styles.greetingContainer}>
          <Text style={styles.greeting}>{greeting}, {userName}!</Text>
          <TouchableOpacity 
            style={styles.headerNotificationBtn}
            onPress={handleNotificationPress}
            activeOpacity={0.7}
          >
            <View style={styles.headerNotificationIconContainer}>
              <Ionicons name="notifications-outline" size={28} color="#333" />
              {hasUnreadNotifications && (
                <View style={styles.headerRedDot} />
              )}
            </View>
          </TouchableOpacity>
        </View>

        {/* Savings Jar Card */}
        <TouchableOpacity 
          style={styles.savingsJarCard}
          onPress={() => router.push(`/SavingsJar?userId=${numericUserId}`)}
          activeOpacity={0.7}
        >
          <View style={styles.savingsJarContent}>
            <View style={styles.savingsJarTitleRow}>
              <FontAwesome5 name="piggy-bank" size={20} color="#00B14F" />
              <Text style={styles.savingsJarTitle}>Savings Jar</Text>
            </View>
            <Text style={styles.savingsJarSubtext}>Start saving smarter today!</Text>
          </View>
          <Ionicons name="chevron-forward" size={24} color="#999" />
        </TouchableOpacity>

        {/* Tabs with Add Buttons */}
        <View style={styles.tabContainer}>
          <View style={styles.tabs}>
            <TouchableOpacity
              style={[styles.tab, activeTab === "wallets" && styles.activeTab]}
              onPress={() => setActiveTab("wallets")}
            >
              <Text style={[styles.tabText, activeTab === "wallets" && styles.activeTabText]}>
                Wallets
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tab, activeTab === "creditCards" && styles.activeTab]}
              onPress={() => setActiveTab("creditCards")}
            >
              <Text style={[styles.tabText, activeTab === "creditCards" && styles.activeTabText]}>
                Credit Cards
              </Text>
            </TouchableOpacity>
          </View>

          {/* Add Button for Active Tab */}
          <TouchableOpacity
            style={styles.tabAddButton}
            onPress={() => {
              const route =
                activeTab === "wallets"
                  ? `wallets/AddWallet?userId=${numericUserId}`
                  : `/creditcards/AddCreditCard?userId=${numericUserId}`;

              router.push(route);
            }}
          >
            <Ionicons 
              name={activeTab === "wallets" ? "wallet-outline" : "card-outline"} 
              size={20} 
              color="#00B14F" 
            />
          </TouchableOpacity>
        </View>

        {/* Wallets Content */}
        {activeTab === "wallets" && (
          <View style={styles.contentContainer}>
            {wallets.length === 0 ? (
              <View style={styles.emptyState}>
                <View style={styles.emptyIconContainer}>
                  <Ionicons name="wallet-outline" size={48} color="#ccc" />
                </View>
                <Text style={styles.emptyTitle}>No wallets yet</Text>
                <Text style={styles.emptyDescription}>
                  Create your first wallet to start tracking your finances. Organize your money by creating different wallets for various purposes.
                </Text>
                <TouchableOpacity
                  style={styles.createButton}
                  onPress={() => router.push(`wallets/AddWallet?userId=${numericUserId}`)}
                >
                  <Ionicons name="add-circle-outline" size={20} color="#fff" />
                  <Text style={styles.createButtonText}>Create Your First Wallet</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                {wallets.map(wallet => {
                  const balance = (wallet.total_income || 0) - (wallet.total_expenses || 0);
                  return (
                    <TouchableOpacity
                      key={wallet.wallet_id}
                      style={styles.walletContainer}
                      onPress={() => handleWalletPress(wallet)}
                      activeOpacity={0.7}
                    >
                      {/* Wallet Card Visual */}
                      <View style={styles.walletCard}>
                        <View style={styles.walletCardTop}>
                          <View style={styles.walletIconContainer}>
                            <Ionicons name="wallet" size={24} color="#00B14F" />
                          </View>
                          <View style={styles.walletInfo}>
                            <Text style={styles.walletName}>{wallet.wallet_name}</Text>
                            <Text style={styles.walletType}>{wallet.wallet_type}</Text>
                          </View>
                        </View>
                        
                        <View style={styles.walletCardBottom}>
                          <View style={styles.walletBalanceSection}>
                            <Text style={styles.walletBalanceLabel}>Available Balance</Text>
                            <Text style={styles.walletBalanceAmount}>
                              ₱{balance.toLocaleString()}
                            </Text>
                          </View>
                          <Ionicons name="chevron-forward" size={20} color="#999" />
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}

{/* Credit Cards Content */}
{activeTab === "creditCards" && (
  <View style={styles.contentContainer}>
    {creditCards.length === 0 ? (
      <View style={styles.emptyState}>
        <View style={styles.emptyIconContainer}>
          <Ionicons name="card-outline" size={48} color="#ccc" />
        </View>
        <Text style={styles.emptyTitle}>No credit cards yet</Text>
        <Text style={styles.emptyDescription}>
          Add your credit cards to track spending, manage payments, and monitor your credit utilization. Stay on top of your bills and due dates.
        </Text>
        <TouchableOpacity
          style={styles.createButton}
          onPress={() => router.push(`/creditcards/AddCreditCard?userId=${numericUserId}`)}
        >
          <Ionicons name="add-circle-outline" size={20} color="#fff" />
          <Text style={styles.createButtonText}>Add Your First Card</Text>
        </TouchableOpacity>
      </View>
    ) : (
      <View>
        {creditCards.map((card) => {
          const outstandingBalance = parseFloat(card.current_balance || 0);
          const creditLimit = parseFloat(card.credit_limit || 0);
          const availableCredit = creditLimit - outstandingBalance;
          const utilization = card.utilization_percentage || 0;
          const isNearLimit = card.is_near_limit || false;

          return (
            <TouchableOpacity
              key={card.credit_card_id}
              style={styles.creditCardContainer}
              onPress={() => handleCreditCardPress(card)}
              activeOpacity={0.7}
            >
              {/* Credit Card Visual - With Color */}
              <View style={[
                styles.creditCard, 
                { 
                  backgroundColor: card.card_color || '#4A90E2',
                  borderWidth: card.card_color === '#FFFFFF' ? 1 : 0,
                  borderColor: card.card_color === '#FFFFFF' ? '#ddd' : 'transparent'
                }
              ]}>
                {/* Warning Badge if near limit */}
                {isNearLimit && (
                  <View style={styles.warningBadgeInCard}>
                    <Ionicons name="warning" size={12} color="#E74C3C" />
                    <Text style={styles.warningBadgeTextInCard}>
                      {utilization.toFixed(0)}% used
                    </Text>
                  </View>
                )}

                <View style={styles.cardTopRow}>
                  <View>
                    <Text style={[
                      styles.cardProvider,
                      card.card_color === '#FFFFFF' && styles.darkText
                    ]}>
                      {card.card_provider}
                    </Text>
                    <Text style={[
                      styles.cardAlias,
                      card.card_color === '#FFFFFF' && styles.darkTextAlpha
                    ]}>
                      {card.card_alias || "Credit Card"}
                    </Text>
                  </View>
                  <Ionicons 
                    name="card" 
                    size={20} 
                    color={card.card_color === '#FFFFFF' ? '#666' : 'rgba(255,255,255,0.9)'} 
                  />
                </View>
                
                {/* Balance Info Inside Card */}
                <View style={styles.cardBalanceSection}>
                  <View style={styles.cardBalanceRow}>
                    <View style={styles.cardBalanceItem}>
                      <Text style={[
                        styles.cardBalanceLabel,
                        card.card_color === '#FFFFFF' && styles.darkTextAlpha
                      ]}>
                        Outstanding Balance
                      </Text>
                      <Text style={[
                        styles.cardBalanceValue,
                        styles.outstandingValue,
                        card.card_color === '#FFFFFF' && { color: '#E74C3C' }
                      ]}>
                        ₱{outstandingBalance.toLocaleString()}
                      </Text>
                    </View>
                    
                    <View style={[
                      styles.balanceDivider,
                      { backgroundColor: card.card_color === '#FFFFFF' ? 'rgba(51,51,51,0.2)' : 'rgba(255,255,255,0.3)' }
                    ]} />
                    
                    <View style={styles.cardBalanceItem}>
                      <Text style={[
                        styles.cardBalanceLabel,
                        card.card_color === '#FFFFFF' && styles.darkTextAlpha
                      ]}>
                        Available Credit
                      </Text>
                      <Text style={[
                        styles.cardBalanceValue,
                        styles.availableValue,
                        card.card_color === '#FFFFFF' && { color: '#00B14F' }
                      ]}>
                        ₱{availableCredit.toLocaleString()}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* 🔥 UPDATED: Billing and Due Info with Corrected Dates */}
                <View style={styles.cardBottomRow}>
                  <View style={styles.cardDateInfo}>
                    <Text style={[
                      styles.cardDateLabel,
                      card.card_color === '#FFFFFF' && styles.darkTextAlpha
                    ]}>
                      BILLING
                    </Text>
                    <Text style={[
                      styles.cardDateValue,
                      card.card_color === '#FFFFFF' && styles.darkText
                    ]}>
                      {card.next_billing_date 
                        ? formatDate(card.next_billing_date)
                        : `Day ${card.billing_day}`
                      }
                    </Text>
                  </View>
                  
                  <View style={styles.cardDateInfo}>
                    <Text style={[
                      styles.cardDateLabel,
                      card.card_color === '#FFFFFF' && styles.darkTextAlpha
                    ]}>
                      DUE
                    </Text>
                    <Text style={[
                      styles.cardDateValue,
                      card.card_color === '#FFFFFF' && styles.darkText
                    ]}>
                      {card.next_due_date 
                        ? formatDate(card.next_due_date)
                        : `Day ${card.due_day}`
                      }
                    </Text>
                  </View>
                  
                  {/* Chevron inside card */}
                  <View style={styles.chevronContainer}>
                    <Ionicons 
                      name="chevron-forward" 
                      size={20} 
                      color={card.card_color === '#FFFFFF' ? '#666' : 'rgba(255,255,255,0.7)'} 
                    />
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    )}
  </View>
)}

      </ScrollView>

      {/* Quick Actions Ribbon (Right Side) */}
      <View style={styles.quickActionsRibbon}>
        <TouchableOpacity 
          style={styles.ribbonBtnContainer}
          onPress={handleAddIncome}
          activeOpacity={0.8}
        >
          <View style={[styles.ribbonBtn, styles.incomeBtn]}>
            <Ionicons name="cash" size={24} color="#fff" />
          </View>
          <Text style={styles.ribbonBtnLabel}>Income</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={styles.ribbonBtnContainer}
          onPress={handleAddExpense}
          activeOpacity={0.8}
        >
          <View style={[styles.ribbonBtn, styles.expenseBtn]}>
            <Ionicons name="cash-outline" size={24} color="#fff" />
          </View>
          <Text style={styles.ribbonBtnLabel}>Expense</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={styles.ribbonBtnContainer}
          onPress={handleBudget}
          activeOpacity={0.8}
        >
          <View style={[styles.ribbonBtn, styles.budgetBtn]}>
            <MaterialIcons name="edit-note" size={24} color="#fff" />
          </View>
          <Text style={styles.ribbonBtnLabel}>Budget</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={styles.ribbonBtnContainer}
          onPress={() => router.push(`/categories/ManageCategories?userId=${numericUserId}`)}
          activeOpacity={0.8}
        >
          <View style={[styles.ribbonBtn, styles.categoryBtn]}>
            <MaterialIcons name="category" size={24} color="#fff" />
          </View>
          <Text style={styles.ribbonBtnLabel}>Categories</Text>
        </TouchableOpacity>
      </View>

      {/* Floating Scanner Button */}
      <TouchableOpacity 
        style={styles.scannerFloatingBtn}
        onPress={() => router.push(`/ReceiptScanner?userId=${numericUserId}`)}
        activeOpacity={0.9}
      >
        <Ionicons name="scan-outline" size={30} color="#fff" />
      </TouchableOpacity>

      {/* Bottom Navigation */}
      <View style={styles.bottomNavigation}>
        <TouchableOpacity style={styles.navButton}>
          <Ionicons name="home" size={24} color="#00B14F" />
          <Text style={[styles.navButtonText, styles.activeNavText]}>Home</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.navButton}
          onPress={() => router.push(`/transactions/TransactionHistory?userId=${numericUserId}`)}
        >
          <Ionicons name="list" size={24} color="#666" />
          <Text style={styles.navButtonText}>Transactions</Text>
        </TouchableOpacity>

        <View style={styles.scannerSpacer} />

        <TouchableOpacity 
          style={styles.navButton}
          onPress={() => router.push(`/ChatBot?userId=${numericUserId}`)}
        >
          <Ionicons name="chatbubble-ellipses" size={24} color="#666" />
          <Text style={styles.navButtonText}>AI Chat</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.navButton}
          onPress={() => router.push(`account/Profile?userId=${numericUserId}`)}
        >
          <Ionicons name="person" size={24} color="#666" />
          <Text style={styles.navButtonText}>Profile</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mainContainer: { 
    flex: 1, 
    backgroundColor: "#f5f5f5" 
  },
  container: { 
    flex: 1, 
    padding: 20, 
    paddingBottom: 80 
  },
  greetingContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 15,
  },
  greeting: { 
    fontSize: 24, 
    fontWeight: "bold", 
    color: "#333",
    flex: 1,
  },
  headerNotificationBtn: {
    padding: 4,
  },
  headerNotificationIconContainer: {
    position: "relative",
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  headerRedDot: {
    position: "absolute",
    top: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#FF3B30",
    borderWidth: 2,
    borderColor: "#fff",
  },
  savingsJarCard: {
    backgroundColor: "#fff",
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 3,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderLeftWidth: 4,
    borderLeftColor: "#00B14F",
  },
  savingsJarContent: { flex: 1 },
  savingsJarTitleRow: { 
    flexDirection: "row", 
    alignItems: "center", 
    marginBottom: 4 
  },
  savingsJarTitle: { 
    fontSize: 18, 
    fontWeight: "bold", 
    color: "#333", 
    marginLeft: 8 
  },
  savingsJarSubtext: { 
    fontSize: 14, 
    color: "#666", 
    fontStyle: "italic", 
    marginLeft: 28 
  },

  // Tab Container with Add Button
  tabContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 15,
  },
  tabs: { 
    flexDirection: "row", 
    flex: 1,
    marginRight: 10,
  },
  tab: { 
    flex: 1, 
    padding: 12, 
    backgroundColor: "#e0e0e0", 
    alignItems: "center", 
    borderTopLeftRadius: 8, 
    borderTopRightRadius: 8 
  },
  activeTab: { 
    backgroundColor: "#00B14F" 
  },
  tabText: { 
    color: "#666", 
    fontWeight: "600" 
  },
  activeTabText: { 
    color: "#fff" 
  },
  tabAddButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 1.5,
    borderColor: "#00B14F",
  },

  contentContainer: { 
    position: "relative", 
    minHeight: 200 
  },
  
  // Enhanced Empty State
  emptyState: { 
    alignItems: "center", 
    justifyContent: "center", 
    paddingVertical: 40,
    paddingHorizontal: 30,
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#f0f0f0",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: { 
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8,
  },
  emptyDescription: { 
    fontSize: 14,
    color: "#666",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 20,
  },
  createButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#00B14F",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 25,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 6,
    elevation: 4,
  },
  createButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
    marginLeft: 8,
  },

  // Wallet Card Styles (New Wallet-like Design)
  walletContainer: {
    marginBottom: 15,
  },
  walletCard: {
    backgroundColor: "#fff",
    borderRadius: 15,
    padding: 18,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 4,
    borderLeftWidth: 5,
    borderLeftColor: "#00B14F",
    minHeight: 140,
    justifyContent: "space-between",
  },
  walletCardTop: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
  },
  walletIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#E8F5E9",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  walletInfo: {
    flex: 1,
  },
  walletName: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 2,
  },
  walletType: {
    fontSize: 13,
    color: "#666",
  },
  walletCardBottom: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  walletBalanceSection: {
    flex: 1,
  },
  walletBalanceLabel: {
    fontSize: 12,
    color: "#999",
    marginBottom: 4,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  walletBalanceAmount: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#00B14F",
  },

  // Credit Card Styles (Compact - No Progress Bar)
  creditCardContainer: {
    borderRadius: 12,
    marginBottom: 15,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 5,
    overflow: "hidden",
  },
  creditCard: {
    padding: 16,
    minHeight: 160,
    justifyContent: "space-between",
    position: "relative",
  },
  warningBadgeInCard: {
    position: "absolute",
    top: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
    gap: 4,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 2,
    elevation: 2,
  },
  warningBadgeTextInCard: {
    fontSize: 11,
    fontWeight: "700",
    color: "#E74C3C",
  },
  cardTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  cardProvider: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#fff",
  },
  cardAlias: {
    fontSize: 12,
    color: "rgba(255,255,255,0.9)",
    marginTop: 2,
    marginBottom: 12,
  },
  cardBalanceSection: {
    marginBottom: 10,
  },
  cardBalanceRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  cardBalanceItem: {
    flex: 1,
    alignItems: "center",
  },
  balanceDivider: {
    width: 1,
    height: 30,
    marginHorizontal: 10,
  },
  cardBalanceLabel: {
    fontSize: 10,
    color: "rgba(255,255,255,0.8)",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  cardBalanceValue: {
    fontSize: 15,
    fontWeight: "bold",
  },
  outstandingValue: {
    color: "#FFE5E5",
  },
  availableValue: {
    color: "#E8F5E9",
  },
  cardBottomRow: {
    flexDirection: "row",
    gap: 20,
    alignItems: "center",
  },
  cardDateInfo: {
    flexDirection: "column",
  },
  cardDateLabel: {
    fontSize: 9,
    color: "rgba(255,255,255,0.7)",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  cardDateValue: {
    fontSize: 12,
    fontWeight: "600",
    color: "#fff",
    marginTop: 2,
  },
  chevronContainer: {
    marginLeft: "auto",
    paddingLeft: 10,
  },
  darkText: {
    color: "#333",
  },
  darkTextAlpha: {
    color: "rgba(51,51,51,0.7)",
  },

  // Quick Actions Ribbon (Vertical on Right)
  quickActionsRibbon: {
    position: "absolute",
    right: 0,
    top: "49%",
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    borderTopLeftRadius: 25,
    borderBottomLeftRadius: 25,
    paddingVertical: 12,
    paddingHorizontal: 10,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowOffset: { width: -2, height: 0 },
    shadowRadius: 8,
    elevation: 6,
  },
  ribbonBtnContainer: {
    alignItems: "center",
    marginVertical: 6,
  },
  ribbonBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  ribbonBtnLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: "#333",
    textAlign: "center",
  },
  incomeBtn: { 
    backgroundColor: "#00B14F" 
  },
  expenseBtn: { 
    backgroundColor: "#E63946" 
  },
  budgetBtn: { 
    backgroundColor: "#6C5CE7" 
  },
  categoryBtn: { 
    backgroundColor: "#FD7014" 
  },

  // Scanner Button Overlapping Bottom Nav
  scannerFloatingBtn: {
    position: "absolute",
    bottom: 60,
    alignSelf: "center",
    width: 58,
    height: 55,
    borderRadius: 20,
    backgroundColor: "#00B14F",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 5 },
    shadowRadius: 6,
    elevation: 25,
    zIndex: 999,
  },

  // Bottom Navigation
  bottomNavigation: {
    flexDirection: "row",
    backgroundColor: "#fff",
    paddingVertical: 8,
    paddingHorizontal: 10,
    paddingBottom: 50,
    borderTopWidth: 1,
    borderTopColor: "#e0e0e0",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: -2 },
    shadowRadius: 4,
    elevation: 5,
  },
  navButton: { 
    flex: 1, 
    alignItems: "center", 
    justifyContent: "center", 
    paddingVertical: 4 
  },
  navButtonText: { 
    fontSize: 10, 
    fontWeight: "500", 
    color: "#666", 
    textAlign: "center", 
    marginTop: 2 
  },
  activeNavText: { 
    color: "#00B14F" 
  },
  scannerSpacer: {
    width: 63,
  },
});