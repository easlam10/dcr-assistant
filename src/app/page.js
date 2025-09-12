"use client";

import ChatInterface from "@/components/ChatInterface";

export default function Home() {
  return (
    <div className="h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800">
              KIPS ERP Assistant
            </h1>
            <p className="text-gray-600">
              Intelligent Database Assistant
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1">
        <ChatInterface />
      </div>
    </div>
  );
}
