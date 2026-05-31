const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const signalingHandler = require('./signaling/signalingHandler');

const app = express();
app.use(cors());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id);
  signalingHandler(socket, io);
});

const PORT = 5000;
server.listen(PORT, () => {
  console.log(`Signaling server running on http://localhost:${PORT}`);
});
