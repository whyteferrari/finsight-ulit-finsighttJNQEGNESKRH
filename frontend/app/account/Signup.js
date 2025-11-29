import React, { useState } from "react";
import { View, Text, TextInput, Button, Alert, StyleSheet, TouchableOpacity, Image, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { API_BASE_URL } from "../config";

export default function Signup() {
  const router = useRouter();
  const [form, setForm] = useState({
    full_name: "",
    email_add: "",
    password: "",
    confirm_password: ""
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({
    full_name: "",
    email_add: "",
    password: "",
    confirm_password: ""
  });

  const handleChange = (name, value) => setForm({ ...form, [name]: value });

  const handleSubmit = async () => {
    const { full_name, email_add, password, confirm_password } = form;
    
    // Clear previous errors
    setErrors({
      full_name: "",
      email_add: "",
      password: "",
      confirm_password: ""
    });

    let hasError = false;
    const newErrors = {};

    // 1. Validate full name (no numbers allowed)
    const nameRegex = /^[a-zA-Z\s]+$/;
    if (!nameRegex.test(full_name.trim()) || full_name.trim() === "") {
      newErrors.full_name = "Please enter a valid name using only letters and spaces.";
      hasError = true;
    }

    // 2. Validate email
    if (!email_add.trim()) {
      newErrors.email_add = "Email is required.";
      hasError = true;
    }

    // 3. Validate password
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

    // 4. Check password match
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

    setLoading(true); // Start loading

    try {
      const res = await fetch(`${API_BASE_URL}/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name, email_add, password }),
      });

      const data = await res.json();
      console.log("📩 Signup response:", data);

      if (res.ok) {
        const userId = data.userId || data.user_id;
        if (!userId) {
          setErrors({ confirm_password: "Signup succeeded but no userId returned." });
          setLoading(false);
          return;
        }

        // Navigate directly to VerifyOTP
        router.push({
          pathname: "/account/VerifyOTP",
          params: { userId: String(userId), flow: "signup" },
        });
        setLoading(false);
      } else {
        // Handle server-side errors
        if (data.message) {
          setErrors({ email_add: data.message });
        } else {
          setErrors({ confirm_password: "Signup failed. Please try again." });
        }
        setLoading(false);
      }
    } catch (err) {
      console.error("Signup error:", err);
      setErrors({ confirm_password: "Error connecting to server. Please try again." });
      setLoading(false);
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
        <Text style={styles.title}>Signup</Text>

        <TextInput
          style={[styles.input, errors.full_name && styles.inputError]}
          placeholder="Full Name"
          onChangeText={text => handleChange("full_name", text)}
        />
        {errors.full_name ? <Text style={styles.errorText}>{errors.full_name}</Text> : null}
        <TextInput
          style={[styles.input, errors.email_add && styles.inputError]}
          placeholder="Email"
          keyboardType="email-address"
          autoCapitalize="none"
          onChangeText={text => handleChange("email_add", text)}
        />
        {errors.email_add ? <Text style={styles.errorText}>{errors.email_add}</Text> : null}
        <View style={[styles.passwordContainer, errors.password && styles.inputError]}>
          <TextInput
            style={styles.passwordInput}
            placeholder="Password"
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
            placeholder="Confirm Password"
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

        <TouchableOpacity 
          style={[styles.button, loading && styles.buttonDisabled]} 
          onPress={handleSubmit}
          disabled={loading}
        >
          <Text style={styles.buttonText}>Sign Up</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.push("/account/Login")}>
          <Text style={styles.link}>Already have an account? Log In</Text>
        </TouchableOpacity>
      </ScrollView>

      {loading && (
        <View style={styles.loadingOverlay}>
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#007bff" />
            <Text style={styles.loadingText}>Sending OTP...</Text>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8f9fa",
  },
  scrollContent: {
    flexGrow: 1,
    padding: 20,
    justifyContent: "center",
  },
  logo: {
    width: 120,
    height: 120,
    resizeMode: "contain",
    alignSelf: "center",
    marginBottom: 20,
  },
  title: {
    fontSize: 26,
    fontWeight: "bold",
    marginBottom: 30,
    textAlign: "center",
    color: "#222",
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
  button: {
    backgroundColor: "#007bff",
    paddingVertical: 15,
    borderRadius: 10,
    marginTop: 10,
    marginBottom: 20,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
    textAlign: "center",
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1000,
  },
  loadingContainer: {
    backgroundColor: "#fff",
    padding: 30,
    borderRadius: 15,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  loadingText: {
    marginTop: 15,
    fontSize: 16,
    color: "#333",
    fontWeight: "500",
  },
  link: {
    color: "#007bff",
    fontSize: 14,
    textAlign: "center",
  },
});