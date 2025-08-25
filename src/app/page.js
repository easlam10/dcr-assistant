"use client";

import { useState, useEffect } from "react";
import Sidebar from "@/components/Sidebar";
import ChatInterface from "@/components/ChatInterface";

export default function Home() {
  const [chats, setChats] = useState([]);
  const [currentChatId, setCurrentChatId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Fetch chat history from MongoDB when component mounts
    const fetchChats = async () => {
      try {
        setIsLoading(true);
        const response = await fetch('/api/chat/history');
        
        if (response.ok) {
          const data = await response.json();
          setChats(data.chats || []);
          
          // Set current chat ID to the first chat if available
          if (data.chats && data.chats.length > 0) {
            setCurrentChatId(data.chats[0].conversationId);
          }
        } else {
          console.error('Failed to fetch chat history');
        }
      } catch (error) {
        console.error('Error fetching chats:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchChats();
  }, []);

  const handleNewChat = () => {
    const newChatId = `conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const newChat = {
      conversationId: newChatId,
      title: `New Chat`,
      timestamp: new Date(),
    };
    
    setChats((prev) => [newChat, ...prev]);
    setCurrentChatId(newChatId);
  };

  const handleSelectChat = (chatId) => {
    setCurrentChatId(chatId);
  };

  const handleSettings = () => {
    console.log("Settings clicked");
    // Implement settings functionality
  };

  const handleAccount = () => {
    console.log("Account clicked");
    // Implement account functionality
  };

  return (
    <div className="flex h-screen bg-gray-950">
      <Sidebar
        chats={chats}
        currentChatId={currentChatId}
        onNewChat={handleNewChat}
        onSelectChat={handleSelectChat}
        onSettings={handleSettings}
        onAccount={handleAccount}
        isLoading={isLoading}
      />
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <div className="bg-white border-b border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-800">
                KIPS ERP Assistant
              </h1>
              <p className="text-gray-600">
                Intelligent Database Assistant with Context Awareness
              </p>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 flex">
          {/* Chat Interface */}
          <div className="w-full transition-all duration-300">
            <ChatInterface key={currentChatId} initialConversationId={currentChatId} />
          </div>
        </div>
      </div>
    </div>
  );
}
