import React, { useState, useEffect, useCallback } from "react";
import { 
  View, 
  Text, 
  ScrollView, 
  TouchableOpacity, 
  StyleSheet, 
  Modal, 
  TextInput,
  Alert,
  Animated,
  Dimensions
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { API_BASE_URL } from "./config";

const { width } = Dimensions.get('window');

export default function SavingsJar() {
  const router = useRouter();
  const { userId } = useLocalSearchParams();
  const numericUserId = Number(userId);

  const [challenge, setChallenge] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [loading, setLoading] = useState(true);

  // Create Challenge Form
  const [challengeName, setChallengeName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [durationDays, setDurationDays] = useState("");
  const [startDate] = useState(new Date().toISOString().split('T')[0]);

  // Deposit Form
  const [depositAmount, setDepositAmount] = useState("");
  const [depositNotes, setDepositNotes] = useState("");

  // Edit Deposit Form
  const [selectedDeposit, setSelectedDeposit] = useState(null);
  const [editAmount, setEditAmount] = useState("");
  const [editNotes, setEditNotes] = useState("");

  // Animation
  const [waterLevel] = useState(new Animated.Value(0));

  useFocusEffect(
    useCallback(() => {
      fetchChallenge();
    }, [numericUserId])
  );

  const fetchChallenge = () => {
    setLoading(true);
    fetch(`${API_BASE_URL}/savings-challenges?user_id=${numericUserId}`)
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          fetchChallengeDetails(data[0].challenge_id);
        } else {
          setChallenge(null);
          setLoading(false);
        }
      })
      .catch(err => {
        console.error("Error fetching challenge:", err);
        setLoading(false);
      });
  };

  const fetchChallengeDetails = (challengeId) => {
    fetch(`${API_BASE_URL}/savings-challenge-details?challenge_id=${challengeId}`)
      .then(res => res.json())
      .then(data => {
        setChallenge(data);
        animateWaterLevel(data.current_amount, data.target_amount);
        setLoading(false);
      })
      .catch(err => {
        console.error("Error fetching challenge details:", err);
        setLoading(false);
      });
  };

  const animateWaterLevel = (current, target) => {
    const percentage = Math.min((current / target) * 100, 100);
    Animated.spring(waterLevel, {
      toValue: percentage,
      useNativeDriver: false,
    }).start();
  };

  const handleCreateChallenge = () => {
    if (!challengeName || !targetAmount || !durationDays) {
      Alert.alert("Error", "Please fill in all fields");
      return;
    }

    const dailyAmount = (parseFloat(targetAmount) / parseInt(durationDays)).toFixed(2);

    const data = {
      user_id: numericUserId,
      challenge_name: challengeName,
      target_amount: parseFloat(targetAmount),
      daily_amount: parseFloat(dailyAmount),
      duration_days: parseInt(durationDays),
      start_date: startDate
    };

    fetch(`${API_BASE_URL}/savings-challenge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    })
      .then(res => res.json())
      .then(result => {
        if (result.hasExisting) {
          Alert.alert("Limit Reached", result.message);
        } else {
          Alert.alert("Success", result.message);
          setShowCreateModal(false);
          resetCreateForm();
          fetchChallenge();
        }
      })
      .catch(err => {
        console.error("Error creating challenge:", err);
        Alert.alert("Error", "Failed to create challenge");
      });
  };

  const handleDeposit = () => {
    if (!depositAmount) {
      Alert.alert("Error", "Please enter an amount");
      return;
    }

    const currentDay = challenge.current_day;

    if (currentDay > challenge.duration_days) {
      Alert.alert("Challenge Ended", "This challenge has already ended");
      return;
    }

    const data = {
      challenge_id: challenge.challenge_id,
      user_id: numericUserId,
      amount: parseFloat(depositAmount),
      day_number: currentDay,
      notes: depositNotes
    };

    fetch(`${API_BASE_URL}/savings-deposit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    })
      .then(res => res.json())
      .then(result => {
        if (result.message.includes("✅")) {
          Alert.alert("Success! 🎉", result.message);
          setShowDepositModal(false);
          setDepositAmount("");
          setDepositNotes("");
          fetchChallengeDetails(challenge.challenge_id);
        } else {
          Alert.alert("Notice", result.message);
        }
      })
      .catch(err => {
        console.error("Error adding deposit:", err);
        Alert.alert("Error", "Failed to add deposit");
      });
  };

  const handleDayClick = (dayNumber) => {
    const deposit = challenge.deposits?.find(d => d.day_number === dayNumber);
    
    if (deposit) {
      setSelectedDeposit(deposit);
      setEditAmount(deposit.amount.toString());
      setEditNotes(deposit.notes || "");
      setShowEditModal(true);
    }
  };

  const handleEditDeposit = () => {
    if (!editAmount) {
      Alert.alert("Error", "Please enter an amount");
      return;
    }

    if (selectedDeposit.edited) {
      Alert.alert("Edit Limit", "This deposit has already been edited once and cannot be edited again.");
      return;
    }

    const data = {
      deposit_id: selectedDeposit.deposit_id,
      amount: parseFloat(editAmount),
      notes: editNotes
    };

    fetch(`${API_BASE_URL}/savings-deposit-edit`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    })
      .then(res => res.json())
      .then(result => {
        Alert.alert("Success", result.message);
        setShowEditModal(false);
        fetchChallengeDetails(challenge.challenge_id);
      })
      .catch(err => {
        console.error("Error editing deposit:", err);
        Alert.alert("Error", "Failed to edit deposit");
      });
  };

  const handleDeleteChallenge = (challengeId) => {
    Alert.alert(
      "Delete Savings Jar",
      "Are you sure you want to delete your savings jar? All progress will be lost.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            fetch(`${API_BASE_URL}/savings-challenge?challenge_id=${challengeId}`, {
              method: "DELETE"
            })
              .then(res => res.json())
              .then(result => {
                Alert.alert("Deleted", result.message);
                setChallenge(null);
                fetchChallenge();
              })
              .catch(err => {
                console.error("Error deleting challenge:", err);
                Alert.alert("Error", "Failed to delete challenge");
              });
          }
        }
      ]
    );
  };

  const resetCreateForm = () => {
    setChallengeName("");
    setTargetAmount("");
    setDurationDays("");
  };

  const getStatusColor = (status) => {
    switch(status) {
      case "Completed": return "#00B14F";
      case "Active": return "#6C5CE7";
      case "Paused": return "#FD7014";
      case "Ended": return "#E63946";
      default: return "#999";
    }
  };

  const hasTodayDeposit = () => {
    return challenge?.deposits?.some(d => d.day_number === challenge.current_day);
  };

  const renderJar = () => {
    if (!challenge) return null;

    const percentage = waterLevel.interpolate({
      inputRange: [0, 100],
      outputRange: ['0%', '100%']
    });

    const progress = (challenge.current_amount / challenge.target_amount) * 100;

    return (
      <View style={styles.jarContainer}>
        <View style={styles.jar}>
          <View style={styles.jarLid}>
            <View style={styles.jarLidTop} />
          </View>

          <View style={styles.jarBody}>
            <Animated.View 
              style={[
                styles.waterFill,
                { height: percentage }
              ]}
            >
              <View style={styles.waves}>
                <Text style={styles.waterEmoji}>💰</Text>
              </View>
            </Animated.View>

            <View style={styles.jarContent}>
              <Text style={styles.jarAmount}>
                ₱{challenge.current_amount.toLocaleString('en-PH', {minimumFractionDigits: 2})}
              </Text>
              <Text style={styles.jarTarget}>
                of ₱{challenge.target_amount.toLocaleString('en-PH', {minimumFractionDigits: 2})}
              </Text>
              <Text style={styles.jarProgress}>
                {progress.toFixed(1)}% Complete
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.dayProgress}>
          <Text style={styles.dayText}>
            Day {challenge.current_day} of {challenge.duration_days}
          </Text>
          <Text style={styles.daysCompleted}>
            {challenge.days_completed} deposits made 💪
          </Text>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {challenge ? (
          <View style={styles.challengeView}>
            <View style={styles.challengeHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.challengeTitle}>{challenge.challenge_name}</Text>
                <Text style={styles.challengeSubtitle}>
                  Daily Goal: ₱{challenge.daily_amount.toLocaleString('en-PH')}
                </Text>
              </View>
              <TouchableOpacity 
                style={[styles.statusBadge, { backgroundColor: getStatusColor(challenge.display_status) }]}
              >
                <Text style={styles.statusText}>{challenge.display_status}</Text>
              </TouchableOpacity>
            </View>

            {renderJar()}

            <View style={styles.actionButtons}>
              {challenge.display_status === "Active" && (
                <>
                  {hasTodayDeposit() ? (
                    <View style={styles.doneButton}>
                      <Ionicons name="checkmark-circle" size={20} color="#fff" />
                      <Text style={styles.doneButtonText}>Done for Today! 🎉</Text>
                    </View>
                  ) : (
                    <TouchableOpacity 
                      style={styles.depositButton}
                      onPress={() => setShowDepositModal(true)}
                    >
                      <FontAwesome5 name="coins" size={20} color="#fff" />
                      <Text style={styles.depositButtonText}>Add Today's Deposit</Text>
                    </TouchableOpacity>
                  )}
                </>
              )}

              <TouchableOpacity 
                style={styles.deleteButton}
                onPress={() => handleDeleteChallenge(challenge.challenge_id)}
              >
                <Ionicons name="trash-outline" size={20} color="#E63946" />
                <Text style={styles.deleteButtonText}>Delete Jar</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.calendarSection}>
              <Text style={styles.sectionTitle}>Daily Progress Calendar</Text>
              <Text style={styles.calendarHint}>Tap on any completed day to view details</Text>
              <View style={styles.calendar}>
                {Array.from({ length: challenge.duration_days }).map((_, index) => {
                  const dayNumber = index + 1;
                  const deposit = challenge.deposits?.find(d => d.day_number === dayNumber);
                  const isCompleted = !!deposit;
                  const isCurrent = dayNumber === challenge.current_day;
                  const isPast = dayNumber < challenge.current_day;

                  return (
                    <TouchableOpacity 
                      key={dayNumber}
                      style={[
                        styles.calendarDay,
                        isCompleted && styles.completedDay,
                        isCurrent && styles.currentDay,
                        !isCompleted && isPast && styles.missedDay
                      ]}
                      onPress={() => isCompleted && handleDayClick(dayNumber)}
                      disabled={!isCompleted}
                    >
                      <Text style={[
                        styles.dayNumber,
                        isCompleted && styles.completedDayText,
                        isCurrent && styles.currentDayText
                      ]}>
                        {dayNumber}
                      </Text>
                      {isCompleted && (
                        <Ionicons name="checkmark-circle" size={16} color="#00B14F" />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.emptyState}>
            <TouchableOpacity 
              style={styles.backToHomeButtonTop}
              onPress={() => router.back()}
            >
              <Ionicons name="arrow-back" size={20} color="#666" />
              <Text style={styles.backToHomeText}>Back</Text>
            </TouchableOpacity>

            <FontAwesome5 name="piggy-bank" size={80} color="#ccc" />
            <Text style={styles.emptyTitle}>Start Your Savings Journey!</Text>
            <Text style={styles.emptyText}>
              Create your savings jar and build the habit of saving daily. 
              Small steps lead to big achievements! 🎯
            </Text>
            <Text style={styles.emptyNote}>
              📌 You can only have one active savings jar at a time
            </Text>
            <TouchableOpacity 
              style={styles.createButton}
              onPress={() => setShowCreateModal(true)}
            >
              <Ionicons name="add-circle-outline" size={20} color="#fff" />
              <Text style={styles.createButtonText}>Create Savings Jar</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Create Challenge Modal */}
      <Modal
        visible={showCreateModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowCreateModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Create Savings Jar</Text>
              <TouchableOpacity onPress={() => setShowCreateModal(false)}>
                <Ionicons name="close-circle" size={30} color="#666" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.infoBox}>
                <Ionicons name="information-circle" size={20} color="#2196F3" />
                <Text style={styles.infoText}>
                  You can only have one savings jar at a time
                </Text>
              </View>

              <Text style={styles.inputLabel}>Challenge Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., Vacation Fund, Emergency Fund"
                value={challengeName}
                onChangeText={setChallengeName}
              />

              <Text style={styles.inputLabel}>Target Amount (₱)</Text>
              <TextInput
                style={styles.input}
                placeholder="10000"
                keyboardType="numeric"
                value={targetAmount}
                onChangeText={setTargetAmount}
              />

              <Text style={styles.inputLabel}>Duration (Days)</Text>
              <TextInput
                style={styles.input}
                placeholder="30"
                keyboardType="numeric"
                value={durationDays}
                onChangeText={setDurationDays}
              />

              {targetAmount && durationDays && (
                <View style={styles.calculationBox}>
                  <Text style={styles.calculationText}>
                    💡 You'll save ₱{(parseFloat(targetAmount) / parseInt(durationDays)).toFixed(2)} per day
                  </Text>
                </View>
              )}

              <TouchableOpacity 
                style={styles.submitButton}
                onPress={handleCreateChallenge}
              >
                <FontAwesome5 name="piggy-bank" size={18} color="#fff" />
                <Text style={styles.submitButtonText}>Create Jar</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Deposit Modal */}
      <Modal
        visible={showDepositModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowDepositModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Deposit</Text>
              <TouchableOpacity onPress={() => setShowDepositModal(false)}>
                <Ionicons name="close-circle" size={30} color="#666" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {challenge && (
                <View style={styles.depositInfo}>
                  <View style={styles.depositInfoRow}>
                    <Ionicons name="calendar" size={18} color="#2196F3" />
                    <Text style={styles.depositInfoText}>
                      Day {challenge.current_day} of {challenge.duration_days}
                    </Text>
                  </View>
                  <View style={styles.depositInfoRow}>
                    <Ionicons name="trending-up" size={18} color="#2196F3" />
                    <Text style={styles.depositInfoText}>
                      Daily Goal: ₱{challenge.daily_amount.toLocaleString('en-PH')}
                    </Text>
                  </View>
                </View>
              )}

              <Text style={styles.inputLabel}>Amount (₱)</Text>
              <TextInput
                style={styles.input}
                placeholder={challenge?.daily_amount.toString()}
                keyboardType="numeric"
                value={depositAmount}
                onChangeText={setDepositAmount}
              />

              <Text style={styles.inputLabel}>Notes (Optional)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Add a note about this deposit..."
                multiline
                numberOfLines={3}
                value={depositNotes}
                onChangeText={setDepositNotes}
              />

              <TouchableOpacity 
                style={styles.submitButton}
                onPress={handleDeposit}
              >
                <FontAwesome5 name="coins" size={18} color="#fff" />
                <Text style={styles.submitButtonText}>Add Deposit</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Edit Deposit Modal */}
      <Modal
        visible={showEditModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowEditModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Day {selectedDeposit?.day_number} Deposit
              </Text>
              <TouchableOpacity onPress={() => setShowEditModal(false)}>
                <Ionicons name="close-circle" size={30} color="#666" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {selectedDeposit?.edited && (
                <View style={styles.warningBox}>
                  <Ionicons name="warning" size={20} color="#FD7014" />
                  <Text style={styles.warningText}>
                    This deposit has already been edited once and cannot be edited again.
                  </Text>
                </View>
              )}

              {selectedDeposit && (
                <View style={styles.depositDetailsBox}>
                  <Text style={styles.depositDetailLabel}>Deposit Date</Text>
                  <Text style={styles.depositDetailValue}>
                    {new Date(selectedDeposit.deposit_date).toLocaleDateString('en-PH', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric'
                    })}
                  </Text>
                </View>
              )}

              <Text style={styles.inputLabel}>Amount (₱)</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter amount"
                keyboardType="numeric"
                value={editAmount}
                onChangeText={setEditAmount}
                editable={!selectedDeposit?.edited}
              />

              <Text style={styles.inputLabel}>Notes</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Add notes..."
                multiline
                numberOfLines={3}
                value={editNotes}
                onChangeText={setEditNotes}
                editable={!selectedDeposit?.edited}
              />

              {!selectedDeposit?.edited && (
                <TouchableOpacity 
                  style={styles.editButton}
                  onPress={handleEditDeposit}
                >
                  <Ionicons name="create-outline" size={18} color="#fff" />
                  <Text style={styles.submitButtonText}>Update Deposit</Text>
                </TouchableOpacity>
              )}
            </ScrollView>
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
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    fontSize: 16,
    color: "#666",
  },
  backToHomeButtonTop: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    padding: 12,
    gap: 6,
    position: "absolute",
    top: 20,
    left: 20,
  },
  backToHomeText: {
    fontSize: 16,
    color: "#666",
    fontWeight: "500",
  },
  challengeView: {
    padding: 20,
  },
  challengeHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 20,
  },
  challengeTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 4,
  },
  challengeSubtitle: {
    fontSize: 14,
    color: "#666",
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  statusText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
  },
  jarContainer: {
    alignItems: "center",
    marginVertical: 30,
  },
  jar: {
    width: 200,
    height: 280,
    alignItems: "center",
  },
  jarLid: {
    width: 140,
    height: 20,
    backgroundColor: "#8B7355",
    borderRadius: 10,
    marginBottom: -10,
    zIndex: 2,
  },
  jarLidTop: {
    width: 60,
    height: 10,
    backgroundColor: "#6F5B47",
    borderRadius: 5,
    alignSelf: "center",
    marginTop: -5,
  },
  jarBody: {
    width: 180,
    height: 250,
    backgroundColor: "rgba(135, 206, 250, 0.2)",
    borderRadius: 20,
    borderWidth: 4,
    borderColor: "#87CEEB",
    overflow: "hidden",
    justifyContent: "flex-end",
    position: "relative",
  },
  waterFill: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#00B14F",
    opacity: 0.6,
  },
  waves: {
    alignItems: "center",
    paddingTop: 10,
  },
  waterEmoji: {
    fontSize: 32,
  },
  jarContent: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1,
  },
  jarAmount: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#333",
  },
  jarTarget: {
    fontSize: 14,
    color: "#666",
    marginTop: 4,
  },
  jarProgress: {
    fontSize: 16,
    fontWeight: "600",
    color: "#00B14F",
    marginTop: 8,
  },
  dayProgress: {
    alignItems: "center",
    marginTop: 20,
  },
  dayText: {
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
  },
  daysCompleted: {
    fontSize: 14,
    color: "#666",
    marginTop: 4,
  },
  actionButtons: {
    marginTop: 20,
    gap: 12,
  },
  depositButton: {
    backgroundColor: "#00B14F",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    borderRadius: 12,
    gap: 10,
  },
  depositButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  doneButton: {
    backgroundColor: "#00B14F",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    borderRadius: 12,
    gap: 10,
    opacity: 0.8,
  },
  doneButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  deleteButton: {
    backgroundColor: "#fff",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#E63946",
    gap: 8,
  },
  deleteButtonText: {
    color: "#E63946",
    fontSize: 14,
    fontWeight: "600",
  },
  calendarSection: {
    marginTop: 30,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 8,
  },
  calendarHint: {
    fontSize: 13,
    color: "#666",
    marginBottom: 15,
  },
  calendar: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  calendarDay: {
    width: (width - 80) / 7,
    height: 50,
    backgroundColor: "#fff",
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#e0e0e0",
  },
  completedDay: {
    backgroundColor: "#E8F5E9",
    borderColor: "#00B14F",
  },
  currentDay: {
    backgroundColor: "#E3F2FD",
    borderColor: "#2196F3",
  },
  missedDay: {
    backgroundColor: "#FFEBEE",
    borderColor: "#E63946",
  },
  dayNumber: {
    fontSize: 14,
    fontWeight: "600",
    color: "#666",
  },
  completedDayText: {
    color: "#00B14F",
  },
  currentDayText: {
    color: "#2196F3",
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 80,
    paddingHorizontal: 30,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#333",
    marginTop: 24,
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 15,
    color: "#666",
    textAlign: "center",
    lineHeight: 24,
    marginBottom: 16,
  },
  emptyNote: {
    fontSize: 13,
    color: "#2196F3",
    textAlign: "center",
    fontWeight: "500",
    marginBottom: 32,
  },
  createButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#00B14F",
    paddingHorizontal: 28,
    paddingVertical: 16,
    borderRadius: 25,
    gap: 10,
    shadowColor: "#00B14F",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 5,
  },
  createButtonText: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "700",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    width: "100%",
    maxWidth: 500,
    maxHeight: "80%",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#e0e0e0",
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#333",
  },
  infoBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E3F2FD",
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
    gap: 10,
  },
  infoText: {
    fontSize: 13,
    color: "#0D47A1",
    fontWeight: "500",
    flex: 1,
  },
  inputLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8,
    marginTop: 15,
  },
  input: {
    backgroundColor: "#f8f8f8",
    padding: 14,
    borderRadius: 12,
    fontSize: 16,
    borderWidth: 1.5,
    borderColor: "#e0e0e0",
  },
  textArea: {
    height: 90,
    textAlignVertical: "top",
    paddingTop: 12,
  },
  calculationBox: {
    backgroundColor: "#E8F5E9",
    padding: 14,
    borderRadius: 12,
    marginTop: 15,
    borderLeftWidth: 4,
    borderLeftColor: "#00B14F",
  },
  calculationText: {
    fontSize: 15,
    color: "#1B5E20",
    fontWeight: "500",
  },
  submitButton: {
    backgroundColor: "#00B14F",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    borderRadius: 12,
    marginTop: 24,
    marginBottom: 10,
    gap: 10,
    shadowColor: "#00B14F",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 5,
  },
  submitButtonText: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "700",
  },
  depositInfo: {
    backgroundColor: "#E3F2FD",
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    borderLeftWidth: 4,
    borderLeftColor: "#2196F3",
  },
  depositInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 4,
    gap: 8,
  },
  depositInfoText: {
    fontSize: 15,
    color: "#0D47A1",
    fontWeight: "500",
  },
  warningBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF3E0",
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
    gap: 10,
    borderLeftWidth: 4,
    borderLeftColor: "#FD7014",
  },
  warningText: {
    fontSize: 13,
    color: "#E65100",
    fontWeight: "500",
    flex: 1,
  },
  depositDetailsBox: {
    backgroundColor: "#f8f8f8",
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
  },
  depositDetailLabel: {
    fontSize: 13,
    color: "#666",
    marginBottom: 4,
  },
  depositDetailValue: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
  },
  editButton: {
    backgroundColor: "#2196F3",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    borderRadius: 12,
    marginTop: 24,
    marginBottom: 10,
    gap: 10,
    shadowColor: "#2196F3",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 5,
  },
});