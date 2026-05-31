// Store the host socket ID globally in server memory
let hostSocketId = null;

module.exports = function signalingHandler(socket, io) {

  // Host registers itself
  socket.on('register-host', () => {
    hostSocketId = socket.id;
    console.log(`[Signaling] Host registered with socket ID: ${hostSocketId}`);
    // Let the host know if they successfully registered
    socket.emit('host-registered');
  });

  // Client sends offer → relay to host
  socket.on('offer', (data) => {
    // data contains: sdp, clientId, webcamStreamId, screenStreamId
    if (hostSocketId) {
      console.log(`[Signaling] Relaying offer from client ${data.clientId} (${socket.id}) to host`);
      io.to(hostSocketId).emit('offer', {
        ...data,
        senderSocketId: socket.id
      });
    } else {
      console.log('[Signaling] Offer received but no host is registered');
    }
  });

  // Host sends answer → relay to the specific client
  socket.on('answer', (data) => {
    // data contains: sdp, recipientSocketId, clientId
    console.log(`[Signaling] Relaying answer from host to client socket ${data.recipientSocketId}`);
    io.to(data.recipientSocketId).emit('answer', data.sdp);
  });

  // ICE candidates → relay to the other targeted peer
  socket.on('ice-candidate', (data) => {
    // Clients send candidate: { candidate, clientId }
    // Host sends candidate: { candidate, recipientSocketId, clientId }
    if (socket.id === hostSocketId) {
      // Relaying from Host to a specific Client
      console.log(`[Signaling] Relaying ICE candidate from host to client socket ${data.recipientSocketId}`);
      io.to(data.recipientSocketId).emit('ice-candidate', data.candidate);
    } else {
      // Relaying from Client to Host
      if (hostSocketId) {
        console.log(`[Signaling] Relaying ICE candidate from client ${data.clientId} to host`);
        io.to(hostSocketId).emit('ice-candidate', {
          candidate: data.candidate,
          senderSocketId: socket.id,
          clientId: data.clientId
        });
      }
    }
  });

  // Client stops streaming cleanly
  socket.on('stop-streaming', (data) => {
    // data contains: clientId
    if (hostSocketId) {
      console.log(`[Signaling] Client ${data.clientId} stopped streaming. Informing host.`);
      io.to(hostSocketId).emit('client-stopped-streaming', {
        clientId: data.clientId,
        senderSocketId: socket.id
      });
    }
  });

  socket.on('disconnect', () => {
    if (socket.id === hostSocketId) {
      console.log(`[Signaling] Host disconnected: ${socket.id}`);
      hostSocketId = null;
    } else {
      console.log(`[Signaling] Client disconnected: ${socket.id}`);
      // Notify host that a client disconnected
      if (hostSocketId) {
        io.to(hostSocketId).emit('client-disconnected', {
          senderSocketId: socket.id
        });
      }
    }
  });
};
