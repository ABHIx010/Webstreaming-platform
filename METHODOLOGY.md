# METHODOLOGY

## Architecture Choice

### Why WebRTC?
WebRTC is a browser-native protocol built for real-time peer-to-peer media transmission.
It supports low-latency video and audio without requiring a media relay server.
It is the industry standard for browser-based video streaming.

### Why Socket.IO for Signaling?
WebRTC requires an out-of-band signaling channel to exchange SDP offers, answers, and ICE candidates before the peer connection is established.
Socket.IO provides a simple, reliable WebSocket-based channel for this purpose.
Once the peer connection is established, Socket.IO is no longer involved in media transmission.

### Why React + Node.js?
React provides a component-based UI model suited for managing multiple video streams and state.
Node.js is lightweight and non-blocking, making it ideal for a signaling server that only relays messages.

### Overall System Design
Client → captures webcam and screen → draws timestamp on canvas → adds canvas stream to RTCPeerConnection → sends offer via Socket.IO → ICE negotiation → Host receives tracks via ontrack → displays both streams.

## Challenges Faced

### 1. Simultaneous Webcam and Screen Capture
Both getUserMedia() and getDisplayMedia() are async and require separate user permission prompts.

### 2. Timestamp Rendering
Timestamps cannot be overlaid directly on a MediaStream. A canvas intermediary is required.

### 3. WebRTC Negotiation
Managing offer/answer exchange and ICE candidates across two browser windows requires careful event handling.

### 4. Track Identification on Host
The host receives tracks but has no built-in label. Track order must be agreed upon between client and host.

### 5. Browser Permissions
Both webcam and screen share require explicit user permission. Denials must be handled gracefully.

---

## Solutions

### Simultaneous Capture
Both streams are started independently using their respective browser APIs before streaming begins.

### Timestamp Canvas
Each raw stream is drawn frame-by-frame onto an HTML Canvas using requestAnimationFrame. The timestamp is rendered as text over the canvas. canvas.captureStream(30) produces a 30fps processed stream.

### WebRTC Negotiation
Socket.IO relays offer, answer, and ice-candidate events between client and host. Broadcast is used so each message reaches only the other peer.

### Track Order Convention
WebRTC tracks are added to RTCPeerConnection first, screen tracks second. The host assigns the first received track to the webcam view and the second to the screen view.

### Browser Permissions
Buttons are used to trigger media capture separately so users grant permissions clearly before streaming starts.
