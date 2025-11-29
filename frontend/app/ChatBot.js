import React, { useState, useEffect, useRef } from "react";
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  ScrollView, 
  StyleSheet, 
  Platform, 
  ActivityIndicator, 
  Alert, 
  SafeAreaView,
  Keyboard
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { API_BASE_URL } from "./config";

export default function ChatBot() {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollViewRef = useRef(null);
  const router = useRouter();
  const { userId } = useLocalSearchParams();

  useEffect(() => {
    loadChatHistory();

    const keyboardDidShowListener = Keyboard.addListener(
      'keyboardDidShow',
      (e) => {
        setKeyboardHeight(e.endCoordinates.height);
        setTimeout(() => {
          scrollViewRef.current?.scrollToEnd({ animated: true });
        }, 100);
      }
    );
    
    const keyboardDidHideListener = Keyboard.addListener(
      'keyboardDidHide',
      () => {
        setKeyboardHeight(0);
      }
    );

    return () => {
      keyboardDidShowListener?.remove();
      keyboardDidHideListener?.remove();
    };
  }, []);

  const loadChatHistory = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/chat-history?user_id=${userId}&limit=20`
      );
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const result = await response.json();
      console.log("Loaded chat history:", result); // Debug log
      
      // Extract data from the response - API returns {data: [...], success: true}
      const data = result.data || result;
      
      if (data && data.length > 0) {
        const formattedMessages = [];
        
        // API already returns messages in chronological order (oldest first)
        data.forEach(chat => {
          // Add user message
          formattedMessages.push({
            id: `${chat.chat_id}-user`,
            text: chat.message_text,
            sender: "user",
            timestamp: chat.timestamp
          });
          
          // Add AI response
          if (chat.response_text) {
            formattedMessages.push({
              id: `${chat.chat_id}-ai`,
              text: chat.response_text,
              sender: "ai",
              timestamp: chat.timestamp
            });
          }
        });
        
        setMessages(formattedMessages);
        console.log("Set messages:", formattedMessages.length); // Debug log
      } else {
        // Welcome message if no history
        console.log("No chat history found, showing welcome message");
        setMessages([
          {
            id: "welcome",
            text: `Hello! 👋 I'm FinSight AI, your personal financial advisor. I can help you:

• Understand your spending patterns
• Create and manage budgets
• Get personalized saving tips
• Analyze your financial health

What would you like to know about your finances?`,
            sender: "ai",
            timestamp: new Date()
          }
        ]);
      }
    } catch (error) {
      console.error("Failed to load chat history:", error);
      // Fallback welcome message on error
      setMessages([
        {
          id: "welcome-error",
          text: "Hello! 👋 I'm FinSight AI. How can I help you with your finances today?",
          sender: "ai",
          timestamp: new Date()
        }
      ]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const sendMessage = async () => {
    if (!inputText.trim() || loading) return;

    const userMessage = {
      id: Date.now().toString(),
      text: inputText.trim(),
      sender: "user",
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputText("");
    setLoading(true);

    // Scroll to bottom after adding message
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);

    try {
      const response = await fetch(`${API_BASE_URL}/chatbot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          message: userMessage.text
        })
      });

      const data = await response.json();
      
      if (response.ok && data.success) {
        const aiMessage = {
          id: (Date.now() + 1).toString(),
          text: data.response,
          sender: "ai",
          timestamp: new Date()
        };
        setMessages(prev => [...prev, aiMessage]);
      } else {
        Alert.alert("Error", data.message || "Failed to get response");
      }
    } catch (error) {
      console.error("Chat error:", error);
      Alert.alert("Error", "Failed to send message. Please check your connection.");
    } finally {
      setLoading(false);
    }
  };

  const suggestedQuestions = [
    "How am I doing with my budget?",
    "What's my biggest expense category?",
    "Give me tips to save money",
    "Analyze my spending this month"
  ];

  const handleSuggestion = (question) => {
    setInputText(question);
  };

  const clearChatHistory = () => {
    Alert.alert(
      "Clear Chat History",
      "Are you sure you want to delete all chat history? This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: async () => {
            try {
              const response = await fetch(
                `${API_BASE_URL}/clear-chat-history?user_id=${userId}`,
                { method: "DELETE" }
              );

              if (response.ok) {
                setMessages([
                  {
                    id: "welcome-new",
                    text: "Chat history cleared! How can I help you today?",
                    sender: "ai",
                    timestamp: new Date()
                  }
                ]);
                Alert.alert("Success", "Chat history cleared successfully");
              }
            } catch (error) {
              Alert.alert("Error", "Failed to clear chat history");
            }
          }
        }
      ]
    );
  };

  if (loadingHistory) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#00B14F" />
        <Text style={styles.loadingText}>Loading chat...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <View style={styles.headerTitleContainer}>
          <View style={styles.aiIconHeader}>
            <Ionicons name="sparkles" size={20} color="#00B14F" />
          </View>
          <Text style={styles.headerTitle}>FinSight AI</Text>
        </View>
        <TouchableOpacity onPress={clearChatHistory} style={styles.clearButton}>
          <Ionicons name="trash-outline" size={22} color="#E63946" />
        </TouchableOpacity>
      </View>

      {/* Messages Area */}
      <View style={styles.messagesArea}>
        <ScrollView
          ref={scrollViewRef}
          style={styles.messagesContainer}
          contentContainerStyle={[
            styles.messagesContent,
            { paddingBottom: keyboardHeight > 0 ? 20 : 20 }
          ]}
          onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((message) => (
            <View
              key={message.id}
              style={[
                styles.messageWrapper,
                message.sender === "user" ? styles.userMessageWrapper : styles.aiMessageWrapper
              ]}
            >
              {message.sender === "ai" && (
                <View style={styles.aiIconBubble}>
                  <Ionicons name="sparkles" size={14} color="#fff" />
                </View>
              )}
              <View
                style={[
                  styles.messageBubble,
                  message.sender === "user" ? styles.userMessage : styles.aiMessage
                ]}
              >
                <Text
                  style={[
                    styles.messageText,
                    message.sender === "user" ? styles.userMessageText : styles.aiMessageText
                  ]}
                >
                  {message.text}
                </Text>
              </View>
            </View>
          ))}

          {loading && (
            <View style={[styles.messageWrapper, styles.aiMessageWrapper]}>
              <View style={styles.aiIconBubble}>
                <Ionicons name="sparkles" size={14} color="#fff" />
              </View>
              <View style={[styles.messageBubble, styles.aiMessage]}>
                <View style={styles.typingIndicator}>
                  <View style={[styles.typingDot, styles.typingDot1]} />
                  <View style={[styles.typingDot, styles.typingDot2]} />
                  <View style={[styles.typingDot, styles.typingDot3]} />
                </View>
              </View>
            </View>
          )}

          {/* Suggested Questions */}
          {messages.length <= 2 && !loading && (
            <View style={styles.suggestionsContainer}>
              <Text style={styles.suggestionsTitle}>💡 Try asking me:</Text>
              {suggestedQuestions.map((question, index) => (
                <TouchableOpacity
                  key={index}
                  style={styles.suggestionButton}
                  onPress={() => handleSuggestion(question)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.suggestionText}>{question}</Text>
                  <Ionicons name="arrow-forward-circle" size={20} color="#00B14F" />
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>
      </View>

      {/* Input Area - This will be pushed up */}
      <View 
        style={[
          styles.inputContainer,
          keyboardHeight > 0 && {
            transform: [{ translateY: -keyboardHeight + 20 }]
          }
        ]}
      >
        <View style={styles.inputWrapper}>
          <TextInput
            style={styles.input}
            placeholder="Ask me anything about your finances..."
            placeholderTextColor="#999"
            value={inputText}
            onChangeText={setInputText}
            multiline
            maxLength={500}
            editable={!loading}
          />
          <TouchableOpacity
            style={[styles.sendButton, (!inputText.trim() || loading) && styles.sendButtonDisabled]}
            onPress={sendMessage}
            disabled={!inputText.trim() || loading}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="send" size={20} color="#fff" />
            )}
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5"
  },
  messagesArea: {
    flex: 1
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f5f5f5"
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: "#666"
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 15,
    paddingVertical: 15,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e0e0e0",
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4
  },
  backButton: {
    padding: 5
  },
  headerTitleContainer: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    justifyContent: "center"
  },
  aiIconHeader: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#E8F5E9",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333"
  },
  clearButton: {
    padding: 5
  },
  messagesContainer: {
    flex: 1
  },
  messagesContent: {
    padding: 15,
    paddingBottom: 20
  },
  messageWrapper: {
    flexDirection: "row",
    marginBottom: 16,
    alignItems: "flex-end"
  },
  userMessageWrapper: {
    justifyContent: "flex-end"
  },
  aiMessageWrapper: {
    justifyContent: "flex-start"
  },
  aiIconBubble: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#00B14F",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
    marginBottom: 2
  },
  messageBubble: {
    maxWidth: "75%",
    padding: 12,
    paddingHorizontal: 16,
    borderRadius: 20
  },
  userMessage: {
    backgroundColor: "#00B14F",
    borderBottomRightRadius: 4
  },
  aiMessage: {
    backgroundColor: "#fff",
    borderBottomLeftRadius: 4,
    elevation: 1,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3
  },
  messageText: {
    fontSize: 15,
    lineHeight: 22
  },
  userMessageText: {
    color: "#fff"
  },
  aiMessageText: {
    color: "#333"
  },
  typingIndicator: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4
  },
  typingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#00B14F",
    marginHorizontal: 3
  },
  typingDot1: {
    opacity: 0.4
  },
  typingDot2: {
    opacity: 0.6
  },
  typingDot3: {
    opacity: 0.8
  },
  suggestionsContainer: {
    marginTop: 20,
    padding: 16,
    backgroundColor: "#fff",
    borderRadius: 16,
    elevation: 1,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3
  },
  suggestionsTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#333",
    marginBottom: 12
  },
  suggestionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    backgroundColor: "#F8F9FA",
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#E8F5E9"
  },
  suggestionText: {
    fontSize: 14,
    color: "#333",
    flex: 1,
    marginRight: 8
  },
  inputContainer: {
    padding: 12,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#e0e0e0",
    elevation: 8,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: -2 },
    shadowRadius: 4
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "flex-end"
  },
  input: {
    flex: 1,
    maxHeight: 100,
    backgroundColor: "#F8F9FA",
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 12,
    fontSize: 15,
    color: "#333",
    marginRight: 10,
    borderWidth: 1,
    borderColor: "#e0e0e0"
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#00B14F",
    justifyContent: "center",
    alignItems: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4
  },
  sendButtonDisabled: {
    backgroundColor: "#ccc",
    elevation: 0
  }
});