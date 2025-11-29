import React, { useState, useEffect } from "react";
import { View, Text, TextInput, TouchableOpacity, Alert, StyleSheet } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { API_BASE_URL } from "../config";
import { Ionicons } from '@expo/vector-icons';

export default function ChangePassword() {
  const router = useRouter();
  const { userId } = useLocalSearchParams(); 
  const numericUserId = Number(userId);

  const [username, setUsername] = useState("User");
  const [form, setForm] = useState({
    old_password: "",
    new_password: "",
    confirm_new_password: "",
  });
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState({
    old_password: "",
    new_password: "",
    confirm_new_password: ""
  });

  useEffect(() => {
    if (!numericUserId) return;

    fetch(`${API_BASE_URL}/user?user_id=${numericUserId}`)
      .then(res => res.json())
      .then(data => setUsername(data.full_name || data.name || "User"))
      .catch(() => setUsername("User"));
  }, [numericUserId]);

  const handleChange = (name, value) => setForm({ ...form, [name]: value });

  const handleSubmit = async () => {
    const { old_password, new_password, confirm_new_password } = form;

    // Clear previous errors
    setErrors({
      old_password: "",
      new_password: "",
      confirm_new_password: ""
    });

    let hasError = false;
    const newErrors = {};

    // 1. Validate old password is entered
    if (!old_password) {
      newErrors.old_password = "Current password is required.";
      hasError = true;
    }

    // 2. Validate new password is entered
    if (!new_password) {
      newErrors.new_password = "New password is required.";
      hasError = true;
    } else {
      // 3. Check if new password is same as old password
      if (new_password === old_password) {
        newErrors.new_password = "New password cannot be the same as current password.";
        hasError = true;
      } else {
        // 4. Validate password complexity
        const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
        if (!passwordRegex.test(new_password)) {
          newErrors.new_password = "Password must be at least 8 characters with 1 uppercase, 1 lowercase, 1 number, and 1 special character.";
          hasError = true;
        }
      }
    }

    // 5. Check if confirm password matches new password
    if (!confirm_new_password) {
      newErrors.confirm_new_password = "Please confirm your new password.";
      hasError = true;
    } else if (new_password !== confirm_new_password) {
      newErrors.confirm_new_password = "Passwords do not match.";
      hasError = true;
    }

    if (hasError) {
      setErrors(newErrors);
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/change-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: numericUserId,
          old_password,
          new_password,
        }),
      });

      // LOGGING START
      console.log("📡 Response status:", res.status);
      console.log("📡 Response headers:", JSON.stringify([...res.headers]));

      const text = await res.text(); // get raw text
      console.log("📩 Response text:", text);

      let data;
      try {
        data = JSON.parse(text); // try parsing JSON
      } catch (parseErr) {
        console.error("❌ JSON parse error:", parseErr);
        setErrors({ old_password: "Server returned invalid response." });
        return;
      }
      // LOGGING END

      if (res.ok && data.success) {
        Alert.alert("Success", data.message || "Password changed successfully!");
        router.back();
      } else {
        // Show server error under old password field
        setErrors({ old_password: data.message || "Incorrect current password." });
      }
    } catch (err) {
      console.error("💥 Fetch error:", err);
      setErrors({ old_password: "Could not connect to server." });
    }
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Change Password</Text>
      </View>

      {/* Subtitle */}
      <Text style={styles.subtitle}>Change the password for {username}</Text>

      {/* Form Inputs */}
      <View style={[styles.passwordContainer, errors.old_password && styles.inputError]}>
        <TextInput
          style={styles.passwordInput}
          placeholder="Old Password"
          secureTextEntry={!showOldPassword}
          onChangeText={text => handleChange("old_password", text)}
        />
        <TouchableOpacity 
          style={styles.eyeIcon}
          onPress={() => setShowOldPassword(!showOldPassword)}
        >
          <Ionicons 
            name={showOldPassword ? "eye-off-outline" : "eye-outline"} 
            size={24} 
            color="#666" 
          />
        </TouchableOpacity>
      </View>
      {errors.old_password ? <Text style={styles.errorText}>{errors.old_password}</Text> : null}

      <View style={[styles.passwordContainer, errors.new_password && styles.inputError]}>
        <TextInput
          style={styles.passwordInput}
          placeholder="New Password"
          secureTextEntry={!showNewPassword}
          onChangeText={text => handleChange("new_password", text)}
        />
        <TouchableOpacity 
          style={styles.eyeIcon}
          onPress={() => setShowNewPassword(!showNewPassword)}
        >
          <Ionicons 
            name={showNewPassword ? "eye-off-outline" : "eye-outline"} 
            size={24} 
            color="#666" 
          />
        </TouchableOpacity>
      </View>
      {errors.new_password ? <Text style={styles.errorText}>{errors.new_password}</Text> : null}

      <View style={[styles.passwordContainer, errors.confirm_new_password && styles.inputError]}>
        <TextInput
          style={styles.passwordInput}
          placeholder="Confirm New Password"
          secureTextEntry={!showConfirmPassword}
          onChangeText={text => handleChange("confirm_new_password", text)}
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
      {errors.confirm_new_password ? <Text style={styles.errorText}>{errors.confirm_new_password}</Text> : null}

      <TouchableOpacity style={styles.button} onPress={handleSubmit}>
        <Text style={styles.buttonText}>Update Password</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8f9fa",
    padding: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#007bff",
  },
  subtitle: {
    fontSize: 16,
    color: "#555",
    marginBottom: 30,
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
    backgroundColor: "#007bff",
    paddingVertical: 15,
    borderRadius: 10,
    marginTop: 10,
    marginBottom: 20,
  },
  buttonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
    textAlign: "center",
  },
});