"use client";

import { useState, useRef, useEffect } from "react";
import ChatMessage from "./ChatMessage";
import ChatInput from "./ChatInput";
import { Bot, RefreshCw, Trash2 } from "lucide-react";

export default function ChatInterface({ initialConversationId = null }) {
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState(initialConversationId);
  const [conversationContext, setConversationContext] = useState(null);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Initialize conversation ID on component mount and fetch messages if ID is provided
  useEffect(() => {
    if (!conversationId) {
      setConversationId(
        `conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      );
    } else {
      // Fetch messages for this conversation ID
      fetchConversationMessages(conversationId);
    }
  }, [conversationId]);

  // Function to fetch messages for a specific conversation
  const fetchConversationMessages = async (chatId) => {
    try {
      setIsLoading(true);
      const response = await fetch(
        `/api/chat/messages?conversationId=${chatId}`
      );

      if (response.ok) {
        const data = await response.json();
        if (data.messages && data.messages.length > 0) {
          setMessages(
            data.messages.map((msg) => ({
              id: msg._id || Date.now() + Math.random(),
              content: msg.isUser ? msg.message : msg.response,
              isUser: msg.isUser,
              timestamp: new Date(msg.timestamp),
              metadata: msg.metadata || {},
            }))
          );

          if (data.context) {
            setConversationContext(data.context);
          }
        }
      }
    } catch (error) {
      console.error("Error fetching conversation messages:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const sendMessage = async (message) => {
    if (!message.trim()) return;

    // Add user message
    const userMessage = {
      id: Date.now(),
      content: message,
      isUser: true,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message,
          conversationId,
          conversationContext: conversationContext || null,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to get response");
      }

      const data = await response.json();

      // Add AI response
      const aiMessage = {
        id: Date.now() + 1,
        content: data.response,
        isUser: false,
        timestamp: new Date(),
        metadata: data.metadata || {},
      };

      setMessages((prev) => [...prev, aiMessage]);

      // Update conversation context if provided
      if (data.conversationContext) {
        setConversationContext(data.conversationContext);
      }
    } catch (error) {
      console.error("Error sending message:", error);

      // Add error message
      const errorMessage = {
        id: Date.now() + 1,
        content: "Sorry, I encountered an error. Please try again.",
        isUser: false,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  // Reset conversation
  const resetConversation = () => {
    setMessages([]);
    setConversationContext(null);
    setConversationId(
      `conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    );
  };

  // Clear conversation history but keep current session
  const clearHistory = () => {
    setMessages([]);
  };

  return (
    <div className="flex flex-col h-full bg-gray-50">
      {/* Header with conversation controls */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
            <Bot className="w-5 h-5 text-blue-500" />
          </div>
          <div>
            <h3 className="font-semibold text-gray-800">KIPS ERP Assistant</h3>
            <p className="text-sm text-gray-500">
              {conversationContext
                ? `Context: ${conversationContext}`
                : "New conversation"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={clearHistory}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            title="Clear conversation history"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            onClick={resetConversation}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            title="Start new conversation"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4">
            <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mb-6">
              <Bot className="w-8 h-8 text-blue-500" />
            </div>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">
              Welcome to KIPS ERP Assistant
            </h2>
            <p className="text-gray-500 mb-8 max-w-md">
              I'm here to help you with questions about student admissions,
              programs, fee structures, and other educational management topics.
            </p>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 max-w-md">
              <h3 className="font-medium text-blue-800 mb-2">
                💡 Conversation Features
              </h3>
              <ul className="text-sm text-blue-700 space-y-1">
                <li>• I remember our conversation context</li>
                <li>• Ask follow-up questions naturally</li>
                <li>• I'll use previous data when possible</li>
                <li>• Intelligent query generation</li>
              </ul>
            </div>
          </div>
        ) : (
          <div className="space-y-4 p-4">
            {messages.map((message) => (
              <ChatMessage
                key={message.id}
                message={message.content}
                isUser={message.isUser}
                metadata={message.metadata}
              />
            ))}
            {isLoading && (
              <div className="flex gap-3 p-4">
                <div className="flex-shrink-0 w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center shadow-sm">
                  <div className="typing-indicator">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
                <div className="bg-white rounded-xl px-4 py-3 border border-gray-100 shadow-sm">
                  <div className="typing-indicator">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Input Area */}
      <ChatInput onSendMessage={sendMessage} isLoading={isLoading} />
    </div>
  );
}
