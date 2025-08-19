import React, { useState, useEffect, useRef, useCallback } from "react";

// Format time as hh:mm am/pm
const formatTime = (dateStr) => {
  const date = new Date(dateStr);
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

function App() {
  const [username, setUsername] = useState(
    localStorage.getItem("chat_username") || ""
  );
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState([]);

  const ws = useRef(null);
  const messagesEndRef = useRef(null);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Save username
  useEffect(() => {
    if (username) {
      localStorage.setItem("chat_username", username);
    }
  }, [username]);

  const connectWebSocket = () => {
    if (!username.trim()) {
      alert("Please enter a username");
      return;
    }

    const protocol = window.location.protocol === "https:" ? "wss://" : "ws://";
    const host = window.location.hostname;
    const port = 8000; // change to your server port
    const wsUrl = `${protocol}${host}:${port}/ws/${encodeURIComponent(
      username
    )}`;

    ws.current = new WebSocket(wsUrl);

    ws.current.onopen = () => {
      setIsConnected(true);
      setMessages((prev) => [
        ...prev,
        {
          type: "system",
          text: "Connected to chat",
          time: new Date().toISOString(),
        },
      ]);
    };

    ws.current.onmessage = (event) => {
      const data = JSON.parse(event.data);

      if (data.type === "users_list") {
        setOnlineUsers(data.users.filter((u) => u !== username));
      } else if (data.type === "message") {
        setMessages((prev) => [...prev, data]);
      }
    };

    ws.current.onclose = () => {
      setIsConnected(false);
      setMessages((prev) => [
        ...prev,
        {
          type: "system",
          text: "Disconnected from chat",
          time: new Date().toISOString(),
        },
      ]);
      setOnlineUsers([]);
    };
  };

  const sendMessage = useCallback(() => {
    if (
      ws.current &&
      ws.current.readyState === WebSocket.OPEN &&
      message.trim()
    ) {
      ws.current.send(
        JSON.stringify({
          type: "message",
          sender: username,
          text: message.trim(),
          time: new Date().toISOString(),
        })
      );
      setMessage("");
    }
  }, [message, username]);

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="h-screen flex items-center justify-center bg-gray-900 text-white">
      {!isConnected ? (
        // Login screen
        <div className="bg-gray-800 p-8 rounded-lg shadow-lg w-80 text-center">
          <h2 className="text-2xl font-bold mb-4">Welcome to Chat</h2>
          <input
            type="text"
            placeholder="Enter username..."
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full px-3 py-2 mb-4 rounded bg-gray-700 focus:outline-none focus:ring-2 focus:ring-green-500"
          />
          <button
            onClick={connectWebSocket}
            className="w-full bg-green-500 hover:bg-green-600 py-2 rounded font-semibold"
          >
            Join Chat
          </button>
        </div>
      ) : (
        // Chat UI
        <div className="flex flex-col w-full max-w-md h-[90vh] bg-gray-800 rounded-lg shadow-lg overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between bg-gray-700 p-4">
            <h3 className="font-bold">{username}</h3>
            <span className="text-sm text-gray-300">
              {onlineUsers.length} online
            </span>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-gray-900">
            {messages.map((msg, i) =>
              msg.type === "system" ? (
                <div
                  key={i}
                  className="text-center text-gray-400 text-sm italic"
                >
                  {msg.text}
                </div>
              ) : (
                <div
                  key={i}
                  className={`flex flex-col max-w-xs p-2 rounded-lg ${
                    msg.sender === username
                      ? "ml-auto bg-green-500 text-black"
                      : "bg-gray-700"
                  }`}
                >
                  <span className="font-bold text-xs">{msg.sender}</span>
                  <span>{msg.text}</span>
                  <span className="text-[0.7rem] text-gray-300 mt-1 self-end">
                    {formatTime(msg.time)}
                  </span>
                </div>
              )
            )}
            <div ref={messagesEndRef}></div>
          </div>

          {/* Input */}
          <div className="flex p-3 border-t border-gray-700">
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={handleKeyPress}
              placeholder="Type a message..."
              className="flex-1 resize-none rounded px-3 py-2 bg-gray-700 text-white focus:outline-none focus:ring-2 focus:ring-green-500"
            />
            <button
              onClick={sendMessage}
              className="ml-2 bg-green-500 hover:bg-green-600 px-4 rounded"
            >
              Send
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
