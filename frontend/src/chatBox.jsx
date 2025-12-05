import React, { useState, useEffect } from "react";
import "./ChatBox.css"; // Optional styling

const ChatBox = ({ socket, roomId, userName }) => {
  const [message, setMessage] = useState("");
  const [chat, setChat] = useState([]);

  useEffect(() => {
    socket.on("chatMessage", (data) => {
      setChat((prev) => [...prev, data]);
    });

    return () => {
      socket.off("chatMessage");
    };
  }, [socket]);
  const sendMessage = (e) => {
    e.preventDefault();
    if (message.trim() === "") return;
  
    const msgData = {
      userName,
      message,
      timestamp: Date.now(),
    };
  
    socket.emit("sendMessage", {
      roomId,
      ...msgData,
    });
  
    setChat((prev) => [...prev, msgData]); // 👈 Add your own message locally
  
    setMessage(""); // Clear input
  };
  

  return (
    <div className="chat-container">
      <div className="chat-messages">
        {chat.map((msg, idx) => (
          <div key={idx} className="chat-message">
            <strong>{msg.userName}:</strong> {msg.message}
            <div className="chat-time">
              {new Date(msg.timestamp || msg.time).toLocaleTimeString()}
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={sendMessage} className="chat-form">
        <input
          type="text"
          placeholder="Type your message..."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <button type="submit">Send</button>
      </form>
    </div>
  );
};

export default ChatBox;
