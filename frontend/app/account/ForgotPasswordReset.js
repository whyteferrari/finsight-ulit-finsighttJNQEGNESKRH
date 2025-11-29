import React, { useState } from "react";
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  Alert, 
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { API_BASE_URL } from "../config";

export default function ForgotPasswordReset({ route }) {
  const router = useRouter();
  const params = useLocalSearchParams();
  const userId = params.userId;

  const [form, setForm] = useState({
    password: "",
    confirm_password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState({
    password: "",
    confirm_password: ""
  });

  const handleChange = (name, value) => setForm({ ...form, [name]: value });

  const handleSubmit = async () => {
    const { password, confirm_password } = form;

    // Clear previous errors
    setErrors({
      password: "",
      confirm_password: ""
    });

    let hasError = false;
    const newErrors = {};

    if (!userId) {
      setErrors({ password: "Missing user ID. Go back and try again." });
      return;
    }

    // Validate password
    if (!password) {
      newErrors.password = "Password is required.";
      hasError = true;
    } else {
      const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
      if (!passwordRegex.test(password)) {
        newErrors.password = "Password must be at least 8 characters with 1 uppercase, 1 lowercase, 1 number, and 1 special character.";
        hasError = true;
      }
    }

    // Check password match
    if (!confirm_password) {
      newErrors.confirm_password = "Please confirm your password.";
      hasError = true;
    } else if (password !== confirm_password) {
      newErrors.confirm_password = "Passwords do not match.";
      hasError = true;
    }

    if (hasError) {
      setErrors(newErrors);
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/forgot-password-reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId, new_password: password }),
      });

      const data = await res.json();
      console.log("📩 Reset password response:", data);

      if (res.ok) {
        Alert.alert("Success", "Your password has been reset!", [
          { text: "OK", onPress: () => router.replace("/account/Login") }
        ]);
      } else {
        setErrors({ password: data.message || "Failed to reset password." });
      }
    } catch (err) {
      console.error("Reset password error:", err);
      setErrors({ password: "Could not connect to server." });
    }
  };

  return (
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
    >
      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>Reset Password</Text>

        <View style={[styles.passwordContainer, errors.password && styles.inputError]}>
          <TextInput
            style={styles.passwordInput}
            placeholder="New Password"
            secureTextEntry={!showPassword}
            onChangeText={text => handleChange("password", text)}
          />
          <TouchableOpacity 
            style={styles.eyeIcon}
            onPress={() => setShowPassword(!showPassword)}
          >
            <Ionicons 
              name={showPassword ? "eye-off-outline" : "eye-outline"} 
              size={24} 
              color="#666" 
            />
          </TouchableOpacity>
        </View>
        {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}

        <View style={[styles.passwordContainer, errors.confirm_password && styles.inputError]}>
          <TextInput
            style={styles.passwordInput}
            placeholder="Confirm New Password"
            secureTextEntry={!showConfirmPassword}
            onChangeText={text => handleChange("confirm_password", text)}
          />
          <TouchableOpacity 
            style={styles.eyeIcon}
            onPress={() => setShowConfirmPassword(!showConfirmPassword)}
          >
            <Ionicons 
              name={showConfirmPassword ? "eye-off-outline" : "eye-outline"} 
              size={24} 
              color="#666" 
            />
          </TouchableOpacity>
        </View>
        {errors.confirm_password ? <Text style={styles.errorText}>{errors.confirm_password}</Text> : null}

        <TouchableOpacity style={styles.button} onPress={handleSubmit}>
          <Text style={styles.buttonText}>Reset Password</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: "#f8f9fa" 
  },
  scrollContent: {
    flexGrow: 1,
    padding: 20,
    justifyContent: "center",
  },
  title: { 
    fontSize: 26, 
    fontWeight: "bold", 
    marginBottom: 30, 
    textAlign: "center" 
  },
  input: {
    height: 50,
    borderColor: "#ccc",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 15,
    marginBottom: 15,
    backgroundColor: "#fff",
  },
  passwordContainer: {
    flexDirection: "row",
    alignItems: "center",
    height: 50,
    borderColor: "#ccc",
    borderWidth: 1,
    borderRadius: 10,
    marginBottom: 15,
    backgroundColor: "#fff",
  },
  passwordInput: {
    flex: 1,
    height: "100%",
    paddingHorizontal: 15,
  },
  eyeIcon: {
    paddingHorizontal: 15,
    justifyContent: "center",
    alignItems: "center",
  },
  inputError: {
    borderColor: "#dc3545",
    borderWidth: 2,
    marginBottom: 5,
  },
  errorText: {
    color: "#dc3545",
    fontSize: 12,
    marginBottom: 10,
    marginLeft: 5,
  },
  button: { 
    backgroundColor: "#28a745", 
    paddingVertical: 15, 
    borderRadius: 10, 
    marginTop: 10 
  },
  buttonText: { 
    color: "#fff", 
    fontSize: 18, 
    fontWeight: "bold", 
    textAlign: "center" 
  },
});