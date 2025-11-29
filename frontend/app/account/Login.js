import React, { useState } from "react";
import { View, Text, TextInput, Button, Alert, StyleSheet, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { API_BASE_URL } from "../config";


export default function Login() {
  const [form, setForm] = useState({ email_add: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({ email_add: "", password: "" });
  const router = useRouter();

  const handleChange = (name, value) => setForm({ ...form, [name]: value });

  const handleSubmit = async () => {
    // Clear previous errors
    setErrors({ email_add: "", password: "" });

    let hasError = false;
    const newErrors = {};

    // Validate email
    if (!form.email_add.trim()) {
      newErrors.email_add = "Email is required.";
      hasError = true;
    }

    // Validate password
    if (!form.password) {
      newErrors.password = "Password is required.";
      hasError = true;
    }

    if (hasError) {
      setErrors(newErrors);
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await res.json();
      console.log("📩 Login response:", data);

      if (res.ok) {
        const userId = data.userId || data.user_id;
        const verified = data.verified;
      
        if (!userId) {
          setErrors({ password: "Login succeeded but no user ID returned." });
          return;
        }
      
        if (verified === 1) {
          // Verified, navigate directly
          router.replace(`/Homepage?userId=${userId}`);
        } else {
          // Not verified, navigate to OTP
          router.push({
            pathname: "/account/VerifyOTP",
            params: { userId: String(userId), flow: "login" }
          });
        }
      } else {
        // Request failed (bad credentials, server error, etc.)
        const errorMessage = data.message || "";
        
        // Check if error is about email or password
        if (errorMessage.toLowerCase().includes("email") || errorMessage.toLowerCase().includes("not found") || errorMessage.toLowerCase().includes("not registered")) {
          setErrors({ email_add: "Email not registered to a user." });
        } else if (errorMessage.toLowerCase().includes("password") || errorMessage.toLowerCase().includes("incorrect")) {
          setErrors({ password: "Invalid Password." });
        } else {
          // Default: show under password field
          setErrors({ password: errorMessage || "Invalid email or password." });
        }
      }    

    } catch (err) {
      console.error("Login error:", err);
      setErrors({ password: "Error connecting to server. Please try again." });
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
        <Text style={styles.title}>Login</Text>

        <TextInput
          placeholder="Email"
          keyboardType="email-address"
          autoCapitalize="none"
          style={[styles.input, errors.email_add && styles.inputError]}
          onChangeText={(text) => handleChange("email_add", text)}
        />
        {errors.email_add ? <Text style={styles.errorText}>{errors.email_add}</Text> : null}

        <View style={[styles.passwordContainer, errors.password && styles.inputError]}>
          <TextInput
            placeholder="Password"
            style={styles.passwordInput}
            secureTextEntry={!showPassword}
            onChangeText={(text) => handleChange("password", text)}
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

        <TouchableOpacity style={styles.button} onPress={handleSubmit}>
          <Text style={styles.buttonText}>Log In</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.push("/account/ForgotPassword")}>
          <Text style={styles.link}>Forgot Password?</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.push("/account/Signup")}>
          <Text style={styles.link}>Don't have an account? Sign Up</Text>
        </TouchableOpacity>
      </ScrollView>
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
    backgroundColor: "#28a745", 
    paddingVertical: 15, 
    borderRadius: 10, 
    marginTop: 10, 
    marginBottom: 20 
  },
  buttonText: { 
    color: "#fff", 
    fontSize: 18, 
    fontWeight: "bold", 
    textAlign: "center" 
  },
  link: { 
    color: "#007bff", 
    fontSize: 14, 
    textAlign: "center", 
    marginTop: 5 
  },
});