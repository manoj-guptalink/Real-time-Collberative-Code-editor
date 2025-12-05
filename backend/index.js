import express from "express";
import http from "http";
import { Server } from "socket.io";
import path from "path";
import axios from "axios";

const app = express();

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
  },
});



const rooms = new Map();

io.on("connection", (socket) => {

  // WebRTC signaling events
socket.on("voice-offer", ({ offer, to }) => {
  io.to(to).emit("voice-offer", { offer, from: socket.id });
});

socket.on("voice-answer", ({ answer, to }) => {
  io.to(to).emit("voice-answer", { answer, from: socket.id });
});

socket.on("ice-candidate", ({ candidate, to }) => {
  io.to(to).emit("ice-candidate", { candidate, from: socket.id });
});

socket.on("join-voice-room", ({ roomId }) => {
  socket.join(roomId);
  socket.to(roomId).emit("user-connected", socket.id); // Notify others
});

socket.on("disconnect", () => {
  socket.broadcast.emit("user-disconnected", socket.id);
});

  socket.on("sendMessage", ({ roomId, userName, message }) => {
    const msgData = {
      userName,
      message,
      timestamp: Date.now(), // optional
    };

    // Broadcast to the same room
    socket.to(roomId).emit("chatMessage", msgData);
  });

  // ✅ Alternate chat handler
  socket.on("message", ({ roomId, userName, message }) => {
    const timestamp = new Date().toISOString();
    io.to(roomId).emit("chatMessage", {
      userName,
      message,
      timestamp,
    });
  });

  // ✅ Room join
  let currentRoom;
   let currentUser;
  socket.on("join", ({ roomId, userName }) => {
    currentRoom = roomId;
    currentUser = userName;

    socket.join(roomId);

    if (!rooms.has(roomId)) {
      rooms.set(roomId, { users: new Set(), code: "// start code here" });
    }

    rooms.get(roomId).users.add(userName);

    socket.emit("codeUpdate", rooms.get(roomId).code);

    io.to(roomId).emit("userJoined", Array.from(rooms.get(currentRoom).users));
  });

  // ✅ Code change
  socket.on("codeChange", ({ roomId, code }) => {
    if (rooms.has(roomId)) {
      rooms.get(roomId).code = code;
    }
    socket.to(roomId).emit("codeUpdate", code);
  });

  // ✅ Leave room
  socket.on("leaveRoom", () => {
    if (currentRoom && currentUser) {
      rooms.get(currentRoom).users.delete(currentUser);
      io.to(currentRoom).emit(
        "userJoined",
        Array.from(rooms.get(currentRoom).users)
      );

      socket.leave(currentRoom);

      currentRoom = null;
      currentUser = null;
    }
  });

  // ✅ Typing event
  socket.on("typing", ({ roomId, userName }) => {
    socket.to(roomId).emit("userTyping", userName);
  });

  // ✅ Language change
  socket.on("languageChange", ({ roomId, language }) => {
    io.to(roomId).emit("languageUpdate", language);
  });

  // ✅ Compile code
  socket.on("compileCode", async ({ code, roomId, language, version, input }) => {
    if (rooms.has(roomId)) {
      const room = rooms.get(roomId);
      const response = await axios.post(
        "https://emkc.org/api/v2/piston/execute",
        {
          language,
          version,
          files: [{ content: code }],
          stdin: input,
        }
      );

      room.output = response.data.run.output;
      io.to(roomId).emit("codeResponse", response.data);
    }
  });

  // ✅ Handle disconnect
  socket.on("disconnect", () => {
    if (currentRoom && currentUser) {
      rooms.get(currentRoom).users.delete(currentUser);
      io.to(currentRoom).emit(
        "userJoined",
        Array.from(rooms.get(currentRoom).users)
      );
    }
    console.log("User Disconnected");
  });
});

const port = process.env.PORT || 5000;

const __dirname = path.resolve();

app.use(express.static(path.join(__dirname, "/frontend/dist")));

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "frontend", "dist", "index.html"));
});

server.listen(port, () => {
  console.log("server is working on port 5000");
});
