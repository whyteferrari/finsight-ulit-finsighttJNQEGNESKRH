import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  Image,
  ActivityIndicator,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { API_BASE_URL } from "./config";

// TabScanner API configuration
const TABSCANNER_API_KEY = "1yCqr9WzzX2SmA9WWnBaREqj2pL8umISzHLUvIYjjdgs6NGpmd2LqDqFrrIIyqTO";
const TABSCANNER_API_URL = "https://api.tabscanner.com/api/2/process";

export default function ReceiptScanner() {
  const router = useRouter();
  const { userId } = useLocalSearchParams();
  const numericUserId = Number(userId);

  const [wallets, setWallets] = useState([]);
  const [creditCards, setCreditCards] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scannedData, setScannedData] = useState(null);
  const [showEditForm, setShowEditForm] = useState(false);

  // Payment method selection
  const [paymentMethod, setPaymentMethod] = useState("wallet"); // "wallet" or "credit_card"
  const [showPaymentMethodDropdown, setShowPaymentMethodDropdown] = useState(false);

  // Form states for editing scanned data
  const [selectedWallet, setSelectedWallet] = useState(null);
  const [selectedCreditCard, setSelectedCreditCard] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split("T")[0]);
  const [merchantName, setMerchantName] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Dropdown states
  const [showWalletDropdown, setShowWalletDropdown] = useState(false);
  const [showCreditCardDropdown, setShowCreditCardDropdown] = useState(false);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);

  useEffect(() => {
    fetchWallets();
    fetchCreditCards();
    fetchCategories();
    requestPermissions();
  }, []);

  const requestPermissions = async () => {
    const { status: cameraStatus } = await ImagePicker.requestCameraPermissionsAsync();
    const { status: libraryStatus } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    
    if (cameraStatus !== "granted" || libraryStatus !== "granted") {
      Alert.alert(
        "Permissions Required",
        "Camera and photo library access are required to scan receipts."
      );
    }
  };

  const fetchWallets = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/wallets?user_id=${numericUserId}`);
      const data = await response.json();
      if (response.ok) {
        setWallets(data);
      }
    } catch (error) {
      console.error("Error fetching wallets:", error);
    }
  };

  const fetchCreditCards = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/credit-cards?user_id=${numericUserId}`);
      const data = await response.json();
      if (response.ok) {
        setCreditCards(data);
      }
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
      if (response.ok) {
        setCategories(data);
      }
    } catch (error) {
      console.error("Error fetching categories:", error);
    }
  };

  // Resize image to meet TabScanner requirements (720x1280)
  const resizeImage = async (imageUri) => {
    try {
      const manipResult = await ImageManipulator.manipulateAsync(
        imageUri,
        [{ resize: { width: 720, height: 1280 } }],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
      );
      return manipResult.uri;
    } catch (error) {
      console.error("Error resizing image:", error);
      return imageUri;
    }
  };

  const pickImageFromGallery = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [9, 16],
        quality: 1,
      });

      if (!result.canceled) {
        const resizedUri = await resizeImage(result.assets[0].uri);
        setSelectedImage(resizedUri);
        await scanReceipt(resizedUri);
      }
    } catch (error) {
      console.error("Error picking image:", error);
      Alert.alert("Error", "Failed to pick image");
    }
  };

  const takePhoto = async () => {
    try {
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [9, 16],
        quality: 1,
      });

      if (!result.canceled) {
        const resizedUri = await resizeImage(result.assets[0].uri);
        setSelectedImage(resizedUri);
        await scanReceipt(resizedUri);
      }
    } catch (error) {
      console.error("Error taking photo:", error);
      Alert.alert("Error", "Failed to take photo");
    }
  };

  const scanReceipt = async (imageUri) => {
    setIsScanning(true);
    setScannedData(null);
    setShowEditForm(false);

    try {
      const formData = new FormData();
      
      const uriParts = imageUri.split('.');
      const fileType = uriParts[uriParts.length - 1];

      formData.append("file", {
        uri: imageUri,
        name: `receipt.${fileType}`,
        type: `image/${fileType}`,
      });

      const uploadResponse = await fetch(TABSCANNER_API_URL, {
        method: "POST",
        headers: {
          "apikey": TABSCANNER_API_KEY,
        },
        body: formData,
      });

      const uploadResult = await uploadResponse.json();
      console.log("📤 Upload Response:", uploadResult);

      if (!uploadResponse.ok || !uploadResult.success || !uploadResult.token) {
        throw new Error(uploadResult.message || "Failed to upload receipt");
      }

      const token = uploadResult.token;
      const resultUrl = `https://api.tabscanner.com/api/result/${token}`;
      
      console.log("⏳ Waiting for processing...");
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      const resultResponse = await fetch(resultUrl, {
        method: "GET",
        headers: {
          "apikey": TABSCANNER_API_KEY,
        },
      });

      const resultData = await resultResponse.json();
      console.log("📥 Result Response:", JSON.stringify(resultData, null, 2));

      if (resultResponse.ok && resultData.result) {
        const receiptData = parseTabScannerResponse(resultData.result);
        console.log("✅ Parsed Receipt Data:", receiptData);
        
        setScannedData(receiptData);
        populateFormWithScannedData(receiptData);
        setShowEditForm(true);
      } else {
        throw new Error("Receipt data not ready or could not be extracted");
      }
    } catch (error) {
      console.error("❌ Error scanning receipt:", error);
      
      let errorMessage = "Could not extract data from receipt";
      
      if (error.message && !error.message.includes("SUCCESS")) {
        errorMessage = error.message;
      }
      
      Alert.alert(
        "Scan Failed",
        errorMessage + "\n\nWould you like to enter the details manually?",
        [
          {
            text: "Enter Manually",
            onPress: () => {
              setShowEditForm(true);
              setAmount("");
              setNotes("Manual entry");
              setMerchantName("");
            },
          },
          { 
            text: "Try Again", 
            onPress: () => {
              setSelectedImage(null);
            }
          },
          { text: "Cancel", style: "cancel" },
        ]
      );
    } finally {
      setIsScanning(false);
    }
  };

  const parseTabScannerResponse = (result) => {
    console.log("🔍 Raw result to parse:", JSON.stringify(result, null, 2));
    
    const merchantName = result.establishment || 
                        result.merchant?.name || 
                        result.vendor?.name ||
                        result.merchantName || 
                        "";
    
    const total = parseFloat(
      result.total || 
      result.totalAmount || 
      result.amount || 
      result.grandTotal ||
      0
    );
    
    const date = result.date || 
                result.receiptDate || 
                result.timestamp ||
                new Date().toISOString().split("T")[0];
    
    const items = result.lineItems || 
                 result.items || 
                 result.products ||
                 [];
    
    console.log("✅ Parsed data:", {
      merchantName,
      total,
      date,
      itemCount: items.length
    });
    
    return {
      merchantName,
      total,
      date,
      items,
      currency: result.currency || "PHP",
      taxAmount: parseFloat(result.tax || result.taxAmount || 0),
      subtotal: parseFloat(result.subtotal || result.subTotal || total),
    };
  };

  const populateFormWithScannedData = (data) => {
    setAmount(data.total.toString());
    setMerchantName(data.merchantName);
    setExpenseDate(data.date);
    
    const notesText = data.merchantName || "";
    setNotes(notesText);

    autoSelectCategory(data.merchantName);
  };

  const autoSelectCategory = (merchantName) => {
    if (!merchantName) return;

    const merchant = merchantName.toLowerCase();
    
    if (merchant.includes("restaurant") || merchant.includes("cafe") || 
        merchant.includes("food") || merchant.includes("pizza") ||
        merchant.includes("burger") || merchant.includes("kitchen") ||
        merchant.includes("jollibee") || merchant.includes("mcdo") || merchant.includes("starbucks")) {
      const foodCategory = categories.find(c => c.category_name.toLowerCase() === "food");
      if (foodCategory) setSelectedCategory(foodCategory);
    } else if (merchant.includes("grocery") || merchant.includes("mart") || 
               merchant.includes("supermarket") || merchant.includes("sari-sari") ||
               merchant.includes("puregold") || merchant.includes("sm") || merchant.includes("7-eleven")) {
      const groceryCategory = categories.find(c => c.category_name.toLowerCase() === "groceries");
      if (groceryCategory) setSelectedCategory(groceryCategory);
    } else if (merchant.includes("gas") || merchant.includes("petron") || 
               merchant.includes("shell") || merchant.includes("caltex") ||
               merchant.includes("grab") || merchant.includes("taxi")) {
      const transportCategory = categories.find(c => c.category_name.toLowerCase() === "transportation");
      if (transportCategory) setSelectedCategory(transportCategory);
    } else if (merchant.includes("pharmacy") || merchant.includes("hospital") || 
               merchant.includes("clinic") || merchant.includes("medical") ||
               merchant.includes("mercury") || merchant.includes("watsons")) {
      const healthCategory = categories.find(c => c.category_name.toLowerCase() === "health");
      if (healthCategory) setSelectedCategory(healthCategory);
    }
  };

  const handleSave = async () => {
    // Validation
    if (paymentMethod === "wallet" && !selectedWallet) {
      Alert.alert("Error", "Please select a wallet");
      return;
    }
    if (paymentMethod === "credit_card" && !selectedCreditCard) {
      Alert.alert("Error", "Please select a credit card");
      return;
    }
    if (!selectedCategory) {
      Alert.alert("Error", "Please select a category");
      return;
    }
    if (!amount || parseFloat(amount) <= 0) {
      Alert.alert("Error", "Please enter a valid amount");
      return;
    }

    setIsSaving(true);

    try {
      const payload = {
        user_id: numericUserId,
        wallet_id: paymentMethod === "wallet" ? selectedWallet.wallet_id : null,
        credit_card_id: paymentMethod === "credit_card" ? selectedCreditCard.credit_card_id : null,
        category_id: selectedCategory.category_id,
        amount: parseFloat(amount),
        notes: notes.trim() || `Receipt from ${merchantName || "Unknown"}`,
        expense_date: expenseDate,
        is_recurring: false,
        recurring_frequency: null,
      };

      console.log("💾 Saving expense:", payload);

      const response = await fetch(`${API_BASE_URL}/add-expense`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      console.log("📡 Response status:", response.status);
      
      const contentType = response.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        const text = await response.text();
        console.error("❌ Server returned non-JSON response:", text.substring(0, 200));
        throw new Error("Backend is not responding correctly. Please check if server is running.");
      }

      const data = await response.json();
      console.log("📥 Response data:", data);

      if (response.ok) {
        const paymentSource = paymentMethod === "wallet" 
          ? selectedWallet.wallet_name 
          : `${selectedCreditCard.card_provider} - ${selectedCreditCard.card_alias || "Card"}`;

        Alert.alert(
          "Success",
          `Expense added successfully to ${paymentSource}!`,
          [
            {
              text: "Scan Another",
              onPress: () => resetForm(),
            },
            {
              text: "Go Home",
              onPress: () => router.back(),
            },
          ]
        );
      } else {
        Alert.alert("Error", data.message || "Failed to add expense");
      }
    } catch (error) {
      console.error("❌ Error adding expense:", error);
      Alert.alert(
        "Error",
        "Cannot save expense. Please ensure:\n\n1. Backend server is running\n2. MySQL is running\n3. Check API_BASE_URL in config.js"
      );
    } finally {
      setIsSaving(false);
    }
  };

  const resetForm = () => {
    setSelectedImage(null);
    setScannedData(null);
    setShowEditForm(false);
    setPaymentMethod("wallet");
    setSelectedWallet(null);
    setSelectedCreditCard(null);
    setSelectedCategory(null);
    setAmount("");
    setNotes("");
    setMerchantName("");
    setExpenseDate(new Date().toISOString().split("T")[0]);
  };

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>RECEIPT SCANNER</Text>
        <Text style={styles.subtitle}>
          Scan your receipts to automatically track expenses
        </Text>

        {/* Image Preview */}
        {selectedImage && (
          <View style={styles.imageContainer}>
            <Image source={{ uri: selectedImage }} style={styles.receiptImage} />
            {isScanning && (
              <View style={styles.scanningOverlay}>
                <ActivityIndicator size="large" color="#00B14F" />
                <Text style={styles.scanningText}>Scanning receipt...</Text>
                <Text style={styles.scanningSubtext}>This may take a few seconds</Text>
              </View>
            )}
          </View>
        )}

        {/* Scan Buttons */}
        {!showEditForm && (
          <View style={styles.buttonContainer}>
            <TouchableOpacity
              style={[styles.scanButton, isScanning && styles.disabledButton]}
              onPress={takePhoto}
              disabled={isScanning}
            >
              <Text style={styles.scanButtonText}>📷 Take Photo</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.scanButton, isScanning && styles.disabledButton]}
              onPress={pickImageFromGallery}
              disabled={isScanning}
            >
              <Text style={styles.scanButtonText}>🖼️ Choose from Gallery</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Edit Form */}
        {showEditForm && (
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>Review & Confirm</Text>

            {/* Merchant Name */}
            {merchantName ? (
              <View style={styles.infoBox}>
                <Text style={styles.infoLabel}>Merchant:</Text>
                <Text style={styles.infoValue}>{merchantName}</Text>
              </View>
            ) : null}

            {/* Payment Method Selection */}
            <Text style={styles.label}>Payment Method *</Text>
            <TouchableOpacity
              style={styles.dropdown}
              onPress={() => setShowPaymentMethodDropdown(!showPaymentMethodDropdown)}
            >
              <Text style={styles.dropdownText}>
                {paymentMethod === "wallet" ? "Wallet" : "Credit Card"}
              </Text>
              <Text style={styles.dropdownArrow}>{showPaymentMethodDropdown ? "▲" : "▼"}</Text>
            </TouchableOpacity>

            {showPaymentMethodDropdown && (
              <View style={styles.dropdownList}>
                <TouchableOpacity
                  style={[styles.dropdownItem, paymentMethod === "wallet" && styles.selectedItem]}
                  onPress={() => {
                    setPaymentMethod("wallet");
                    setSelectedCreditCard(null);
                    setShowPaymentMethodDropdown(false);
                  }}
                >
                  <Text style={styles.paymentMethodText}>Wallet</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.dropdownItem, paymentMethod === "credit_card" && styles.selectedItem]}
                  onPress={() => {
                    setPaymentMethod("credit_card");
                    setSelectedWallet(null);
                    setShowPaymentMethodDropdown(false);
                  }}
                >
                  <Text style={styles.paymentMethodText}>Credit Card</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Wallet Selection (if payment method is wallet) */}
            {paymentMethod === "wallet" && (
              <>
                <Text style={styles.label}>Select Wallet *</Text>
                <TouchableOpacity
                  style={styles.dropdown}
                  onPress={() => setShowWalletDropdown(!showWalletDropdown)}
                >
                  <Text style={[styles.dropdownText, !selectedWallet && styles.placeholder]}>
                    {selectedWallet ? selectedWallet.wallet_name : "Select a wallet"}
                  </Text>
                  <Text style={styles.dropdownArrow}>{showWalletDropdown ? "▲" : "▼"}</Text>
                </TouchableOpacity>

                {showWalletDropdown && (
                  <View style={styles.dropdownList}>
                    <ScrollView nestedScrollEnabled style={{ maxHeight: 150 }}>
                      {wallets.map((wallet) => (
                        <TouchableOpacity
                          key={wallet.wallet_id}
                          style={[
                            styles.dropdownItem,
                            selectedWallet?.wallet_id === wallet.wallet_id && styles.selectedItem,
                          ]}
                          onPress={() => {
                            setSelectedWallet(wallet);
                            setShowWalletDropdown(false);
                          }}
                        >
                          <Text style={styles.walletName}>{wallet.wallet_name}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}
              </>
            )}

            {/* Credit Card Selection (if payment method is credit card) */}
            {paymentMethod === "credit_card" && (
              <>
                <Text style={styles.label}>Select Credit Card *</Text>
                <TouchableOpacity
                  style={styles.dropdown}
                  onPress={() => setShowCreditCardDropdown(!showCreditCardDropdown)}
                >
                  <Text style={[styles.dropdownText, !selectedCreditCard && styles.placeholder]}>
                    {selectedCreditCard 
                      ? `${selectedCreditCard.card_provider} - ${selectedCreditCard.card_alias || "Card"}` 
                      : "Select a credit card"}
                  </Text>
                  <Text style={styles.dropdownArrow}>{showCreditCardDropdown ? "▲" : "▼"}</Text>
                </TouchableOpacity>

                {showCreditCardDropdown && (
                  <View style={styles.dropdownList}>
                    <ScrollView nestedScrollEnabled style={{ maxHeight: 150 }}>
                      {creditCards.map((card) => (
                        <TouchableOpacity
                          key={card.credit_card_id}
                          style={[
                            styles.dropdownItem,
                            selectedCreditCard?.credit_card_id === card.credit_card_id && styles.selectedItem,
                          ]}
                          onPress={() => {
                            setSelectedCreditCard(card);
                            setShowCreditCardDropdown(false);
                          }}
                        >
                          <Text style={styles.cardName}>
                            {card.card_provider} - {card.card_alias || "Card"}
                          </Text>
                          <Text style={styles.cardAvailable}>
                            Available: ₱{parseFloat(card.available_credit || 0).toLocaleString()}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}
              </>
            )}

            {/* Category Selection */}
            <Text style={styles.label}>Category *</Text>
            <TouchableOpacity
              style={styles.dropdown}
              onPress={() => setShowCategoryDropdown(!showCategoryDropdown)}
            >
              <Text style={[styles.dropdownText, !selectedCategory && styles.placeholder]}>
                {selectedCategory ? selectedCategory.category_name : "Select a category"}
              </Text>
              <Text style={styles.dropdownArrow}>{showCategoryDropdown ? "▲" : "▼"}</Text>
            </TouchableOpacity>

            {showCategoryDropdown && (
              <View style={styles.dropdownList}>
                <ScrollView nestedScrollEnabled style={{ maxHeight: 200 }}>
                  {categories.map((category) => (
                    <TouchableOpacity
                      key={category.category_id}
                      style={[
                        styles.dropdownItem,
                        selectedCategory?.category_id === category.category_id && styles.selectedItem,
                      ]}
                      onPress={() => {
                        setSelectedCategory(category);
                        setShowCategoryDropdown(false);
                      }}
                    >
                      <Text style={styles.categoryName}>{category.category_name}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Amount */}
            <Text style={styles.label}>Amount *</Text>
            <TextInput
              style={styles.input}
              placeholder="0.00"
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
            />

            {/* Date */}
            <Text style={styles.label}>Date</Text>
            <TextInput
              style={styles.input}
              value={expenseDate}
              onChangeText={setExpenseDate}
              placeholder="YYYY-MM-DD"
            />

            {/* Notes */}
            <Text style={styles.label}>Notes</Text>
            <TextInput
              style={[styles.input, styles.notesInput]}
              placeholder="Additional notes..."
              value={notes}
              onChangeText={setNotes}
              multiline
              numberOfLines={4}
            />

            {/* Action Buttons */}
            <TouchableOpacity 
              style={[styles.saveButton, isSaving && styles.disabledButton]} 
              onPress={handleSave}
              disabled={isSaving}
            >
              <Text style={styles.saveButtonText}>
                {isSaving ? "Saving..." : "Save Expense"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={resetForm}
              disabled={isSaving}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Info Card */}
        <View style={styles.infoCard}>
          <Text style={styles.infoCardTitle}>💡 Tips for Better Scanning:</Text>
          <Text style={styles.infoCardText}>• Ensure good lighting</Text>
          <Text style={styles.infoCardText}>• Lay receipt flat</Text>
          <Text style={styles.infoCardText}>• Capture entire receipt clearly</Text>
          <Text style={styles.infoCardText}>• Avoid shadows and glare</Text>
          <Text style={styles.infoCardText}>• Hold camera steady</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5", padding: 20 },
  title: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#00B14F",
    marginBottom: 8,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
    marginBottom: 20,
  },
  imageContainer: {
    position: "relative",
    marginBottom: 20,
    borderRadius: 12,
    overflow: "hidden",
  },
  receiptImage: {
    width: "100%",
    height: 300,
    borderRadius: 12,
  },
  scanningOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  scanningText: {
    color: "#fff",
    marginTop: 10,
    fontSize: 16,
    fontWeight: "600",
  },
  scanningSubtext: {
    color: "#ccc",
    marginTop: 5,
    fontSize: 12,
  },
  buttonContainer: {
    marginBottom: 20,
  },
  scanButton: {
    backgroundColor: "#00B14F",
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 12,
    shadowColor: "#00B14F",
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 5,
  },
  disabledButton: {
    backgroundColor: "#ccc",
    shadowOpacity: 0,
  },
  scanButtonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
  },
  formCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 25,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 6,
    elevation: 5,
  },
  formTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 20,
    textAlign: "center",
  },
  infoBox: {
    backgroundColor: "#f0f9ff",
    borderRadius: 8,
    padding: 12,
    marginBottom: 15,
  },
  infoLabel: {
    fontSize: 12,
    color: "#666",
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
  },
  label: {
    fontSize: 14,
    color: "#555",
    marginBottom: 8,
    fontWeight: "600",
  },
  input: {
    borderBottomWidth: 1,
    borderBottomColor: "#ccc",
    paddingVertical: 10,
    marginBottom: 20,
    fontSize: 16,
  },
  notesInput: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    padding: 12,
    height: 100,
    textAlignVertical: "top",
  },
  dropdown: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    paddingHorizontal: 15,
    paddingVertical: 12,
    backgroundColor: "#fff",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  dropdownText: { fontSize: 16, color: "#333", flex: 1 },
  placeholder: { color: "#999" },
  dropdownArrow: { fontSize: 14, color: "#666", marginLeft: 10 },
  dropdownList: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderTopWidth: 0,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    backgroundColor: "#fff",
    marginBottom: 20,
  },
  dropdownItem: {
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  selectedItem: { backgroundColor: "#f0f9ff" },
  paymentMethodText: { fontSize: 16, color: "#333", fontWeight: "600" },
  walletName: { fontSize: 16, color: "#333", fontWeight: "600" },
  cardName: { fontSize: 16, color: "#333", fontWeight: "600" },
  cardAvailable: { fontSize: 12, color: "#666", marginTop: 4 },
  categoryName: { fontSize: 16, color: "#333" },
  saveButton: {
    backgroundColor: "#00B14F",
    paddingVertical: 16,
    borderRadius: 30,
    alignItems: "center",
    shadowColor: "#00B14F",
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 5 },
    shadowRadius: 8,
    elevation: 5,
    marginBottom: 10,
  },
  saveButtonText: { color: "#fff", fontSize: 18, fontWeight: "bold" },
  cancelButton: {
    backgroundColor: "#fff",
    paddingVertical: 16,
    borderRadius: 30,
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#ccc",
  },
  cancelButtonText: { color: "#666", fontSize: 16, fontWeight: "600" },
  infoCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 20,
    marginTop: 10,
    borderLeftWidth: 4,
    borderLeftColor: "#00B14F",
  },
  infoCardTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 12,
  },
  infoCardText: {
    fontSize: 14,
    color: "#666",
    marginBottom: 6,
  },
});