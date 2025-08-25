"use client";

import { cn } from "@/lib/utils";
import { User, Bot, Database, Brain, Info } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function ChatMessage({
  message,
  isUser = false,
  metadata = {},
}) {
  // Extract relevant metadata
  const contextUsed = metadata.contextUsed;
  const entitiesTracked = metadata.entitiesTracked || [];
  const lastQueryPurpose = metadata.lastQueryPurpose;
  const conversationLength = metadata.conversationLength || 0;

  return (
    <div
      className={cn(
        "flex gap-3 p-4 message-animate",
        isUser ? "justify-end" : "justify-start"
      )}
    >
      {!isUser && (
        <div className="flex-shrink-0 w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center shadow-sm">
          <Bot className="w-4 h-4 text-white" />
        </div>
      )}

      <div
        className={cn(
          "max-w-[80%] rounded-xl px-4 py-3 shadow-sm",
          isUser
            ? "bg-blue-500 text-white"
            : "bg-white text-gray-800 border border-gray-100"
        )}
      >
        {/* AI Message Metadata */}
        {!isUser && metadata && Object.keys(metadata).length > 0 && (
          <div className="mb-3 p-2 bg-gray-50 rounded-lg border border-gray-200">
            <div className="flex items-center gap-2 text-xs text-gray-600 mb-2">
              <Info className="w-3 h-3" />
              <span className="font-medium">AI Assistant Info</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {contextUsed && (
                <div className="flex items-center gap-1 text-green-600">
                  <Brain className="w-3 h-3" />
                  <span>Context Used</span>
                </div>
              )}

              {conversationLength > 0 && (
                <div className="flex items-center gap-1 text-blue-600">
                  <Database className="w-3 h-3" />
                  <span>{conversationLength} messages</span>
                </div>
              )}
            </div>

            {entitiesTracked.length > 0 && (
              <div className="mt-2 pt-2 border-t border-gray-200">
                <div className="text-xs text-gray-500 mb-1">Tracking:</div>
                <div className="flex flex-wrap gap-1">
                  {entitiesTracked.slice(0, 3).map((entity, index) => (
                    <span
                      key={index}
                      className="px-2 py-1 bg-blue-100 text-blue-700 text-xs rounded-full"
                    >
                      {entity}
                    </span>
                  ))}
                  {entitiesTracked.length > 3 && (
                    <span className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded-full">
                      +{entitiesTracked.length - 3} more
                    </span>
                  )}
                </div>
              </div>
            )}

            {lastQueryPurpose && (
              <div className="mt-2 pt-2 border-t border-gray-200">
                <div className="text-xs text-gray-500 mb-1">Last Query:</div>
                <div className="text-xs text-gray-700 bg-gray-100 p-2 rounded">
                  {lastQueryPurpose}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Message Content */}
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          className="prose max-w-none"
          components={{
            p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
            ul: ({ children }) => (
              <ul className="list-disc list-inside mb-2">{children}</ul>
            ),
            ol: ({ children }) => (
              <ol className="list-decimal list-inside mb-2">{children}</ol>
            ),
            li: ({ children }) => <li className="mb-1">{children}</li>,
            strong: ({ children }) => (
              <strong className="font-semibold">{children}</strong>
            ),
            em: ({ children }) => <em className="italic">{children}</em>,
            code: ({ children }) => (
              <code className="bg-gray-100 px-1 py-0.5 rounded text-sm font-mono">
                {children}
              </code>
            ),
            pre: ({ children }) => (
              <pre className="bg-gray-100 p-3 rounded-lg overflow-x-auto mb-2">
                {children}
              </pre>
            ),
          }}
        >
          {message}
        </ReactMarkdown>

        {/* Context Usage Indicator */}
        {!isUser && contextUsed && (
          <div className="mt-3 pt-2 border-t border-gray-200">
            <div className="flex items-center gap-2 text-xs text-green-600">
              <Brain className="w-3 h-3" />
              <span>Answered using conversation context</span>
            </div>
          </div>
        )}
      </div>

      {isUser && (
        <div className="flex-shrink-0 w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center shadow-sm">
          <User className="w-4 h-4 text-gray-600" />
        </div>
      )}
    </div>
  );
}
