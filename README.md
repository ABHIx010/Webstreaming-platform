# Dual-Stream Live Video Application

A real-time web application that streams webcam and screen-share feeds simultaneously from a client to a host dashboard using WebRTC and Socket.IO.

## Tech Stack

- Frontend: React (JavaScript) + Vite
- Backend: Node.js + Express + Socket.IO
- Media: WebRTC (browser-native)
- Timestamp: HTML Canvas API

## Folder Structure

project/
├── client/         # React frontend
├── server/         # Node.js signaling server
├── README.md
└── METHODOLOGY.md

## Installation & Running

### Dependencies

#### server:
npm install express socket.io cors
npm install -D nodemon

#### client:
npm create vite@latest
npm install socket.io-client react-router-dom

### Server

cd server
npm install
npm run dev

### Client

cd client
npm install
npm run dev

## Environment

No .env required for local development.
Server runs on: http://localhost:5000
Client runs on: http://localhost:5173

## Routes

- http://localhost:5173/       → Client (Sender)
- http://localhost:5173/host   → Host Dashboard

