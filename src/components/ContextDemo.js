'use client';

import { useState } from 'react';
import { Lightbulb, MessageCircle, Database, Brain, ArrowRight } from 'lucide-react';

export default function ContextDemo() {
  const [activeExample, setActiveExample] = useState(0);

  const examples = [
    {
      title: "Follow-up Questions",
      description: "Ask for more details without repeating context",
      conversation: [
        { role: "user", message: "How many cities are in our system?" },
        { role: "assistant", message: "There are 15 cities in your system.", context: "Database query executed" },
        { role: "user", message: "What are their names?" },
        { role: "assistant", message: "Based on our previous conversation about cities, here are the 15 city names: [city list]. I used the context from your previous question to understand you were asking about the cities we just discussed.", context: "Context used - no new query needed" }
      ]
    },
    {
      title: "Entity Tracking",
      description: "System remembers what you're talking about",
      conversation: [
        { role: "user", message: "Show me student admissions data" },
        { role: "assistant", message: "Here's the student admissions data: [data summary].", context: "Database query executed" },
        { role: "user", message: "How many are from engineering programs?" },
        { role: "assistant", message: "From the admissions data we just discussed, there are 127 students from engineering programs. I filtered the previous results to answer your follow-up question.", context: "Context used - filtered previous data" }
      ]
    },
    {
      title: "Intelligent Query Planning",
      description: "Only queries database when necessary",
      conversation: [
        { role: "user", message: "What's the total fee collection this month?" },
        { role: "assistant", message: "The total fee collection this month is $45,230.", context: "Database query executed" },
        { role: "user", message: "Break it down by program" },
        { role: "assistant", message: "Here's the breakdown by program from the fee collection data: [breakdown]. I used the existing data to provide this breakdown without needing a new database query.", context: "Context used - analyzed existing data" }
      ]
    },
    {
      title: "Conversation Memory",
      description: "Remembers entire conversation flow",
      conversation: [
        { role: "user", message: "Show me active students" },
        { role: "assistant", message: "There are 1,247 active students in the system.", context: "Database query executed" },
        { role: "user", message: "How many are in their final year?" },
        { role: "assistant", message: "From the active students data, 89 are in their final year.", context: "Context used - filtered previous data" },
        { role: "user", message: "What are their graduation dates?" },
        { role: "assistant", message: "The 89 final-year students have graduation dates ranging from May to August 2024. I'm using the context from our conversation about active students and final-year students.", context: "Context used - extended previous query" }
      ]
    }
  ];

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
          <Lightbulb className="w-5 h-5 text-blue-500" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-gray-800">Intelligent Context Features</h3>
          <p className="text-sm text-gray-500">See how the AI understands conversation flow</p>
        </div>
      </div>

      {/* Example Selector */}
      <div className="flex gap-2 mb-6 overflow-x-auto">
        {examples.map((example, index) => (
          <button
            key={index}
            onClick={() => setActiveExample(index)}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
              activeExample === index
                ? 'bg-blue-500 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {example.title}
          </button>
        ))}
      </div>

      {/* Active Example */}
      <div className="space-y-4">
        <div className="text-center mb-4">
          <h4 className="text-lg font-medium text-gray-800 mb-2">
            {examples[activeExample].title}
          </h4>
          <p className="text-gray-600">{examples[activeExample].description}</p>
        </div>

        {/* Conversation Flow */}
        <div className="space-y-3">
          {examples[activeExample].conversation.map((msg, index) => (
            <div key={index} className="flex gap-3">
              {/* Role Icon */}
              <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                msg.role === 'user' ? 'bg-gray-200' : 'bg-blue-500'
              }`}>
                {msg.role === 'user' ? (
                  <MessageCircle className="w-4 h-4 text-gray-600" />
                ) : (
                  <Brain className="w-4 h-4 text-white" />
                )}
              </div>

              {/* Message */}
              <div className="flex-1">
                <div className={`rounded-lg px-4 py-3 ${
                  msg.role === 'user' 
                    ? 'bg-blue-500 text-white' 
                    : 'bg-gray-50 text-gray-800 border border-gray-200'
                }`}>
                  <p className="text-sm">{msg.message}</p>
                  
                  {/* Context Indicator */}
                  {msg.context && (
                    <div className={`mt-2 pt-2 text-xs ${
                      msg.role === 'user' ? 'border-blue-400' : 'border-gray-200'
                    } border-t`}>
                      <div className={`flex items-center gap-1 ${
                        msg.role === 'user' ? 'text-blue-200' : 'text-gray-500'
                      }`}>
                        {msg.context.includes('Context used') ? (
                          <>
                            <Brain className="w-3 h-3" />
                            <span>Smart Context Usage</span>
                          </>
                        ) : (
                          <>
                            <Database className="w-3 h-3" />
                            <span>Database Query</span>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Arrow for flow */}
              {index < examples[activeExample].conversation.length - 1 && (
                <div className="flex-shrink-0 w-8 h-8 flex items-center justify-center">
                  <ArrowRight className="w-4 h-4 text-gray-400" />
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Key Benefits */}
        <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
          <h5 className="font-medium text-blue-800 mb-3">Key Benefits:</h5>
          <ul className="space-y-2 text-sm text-blue-700">
            <li className="flex items-center gap-2">
              <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
              <span>No need to repeat context in follow-up questions</span>
            </li>
            <li className="flex items-center gap-2">
              <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
              <span>Intelligent query planning reduces database calls</span>
            </li>
            <li className="flex items-center gap-2">
              <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
              <span>Natural conversation flow like talking to a human</span>
            </li>
            <li className="flex items-center gap-2">
              <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
              <span>Entity tracking for better understanding</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
