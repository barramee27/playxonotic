require('dotenv').config();
const dgram = require('dgram');
const { WebSocketServer } = require('ws');

const WS_PORT = parseInt(process.env.WS_PORT, 10) || 27960;
const GAME_HOST = process.env.GAME_SERVER_HOST || '127.0.0.1';
const GAME_PORT = parseInt(process.env.GAME_SERVER_PORT, 10) || 26000;
const MAX_PAYLOAD = 65536;
const MAX_BUFFERED_AMOUNT = 262144; // Drop stale UDP frames if WS lags >256KB (prevents bufferbloat)
const HEARTBEAT_INTERVAL_MS = 30_000;
const IDLE_TIMEOUT_MS = 5 * 60_000;

const wss = new WebSocketServer({
  port: WS_PORT,
  maxPayload: MAX_PAYLOAD,
  perMessageDeflate: false, // Never zlib-buffer real-time FPS UDP packets
});

console.log(`WebSocket proxy listening on port ${WS_PORT}`);
console.log(`Forwarding to game server at ${GAME_HOST}:${GAME_PORT}`);

wss.on('connection', (ws, req) => {
  const clientAddr = req.headers['x-real-ip'] || req.socket.remoteAddress;
  console.log(`Client connected: ${clientAddr} (active: ${wss.clients.size})`);

  // Disable Nagle's algorithm to minimize input/snapshot latency
  if (ws._socket && ws._socket.setNoDelay) {
    ws._socket.setNoDelay(true);
  }

  ws.isAlive = true;
  ws.lastActivity = Date.now();
  ws.on('pong', () => { ws.isAlive = true; });

  const udpSocket = dgram.createSocket('udp4');
  let alive = true;

  // Forward WebSocket messages -> UDP
  ws.on('message', (data) => {
    if (!alive) return;
    ws.lastActivity = Date.now();
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
    if (buf.length === 0 || buf.length > MAX_PAYLOAD) return;
    udpSocket.send(buf, 0, buf.length, GAME_PORT, GAME_HOST, (err) => {
      if (err && alive) console.error(`UDP send error for ${clientAddr}:`, err.message);
    });
  });

  // Forward UDP responses -> WebSocket (with bufferbloat protection)
  udpSocket.on('message', (msg) => {
    if (!alive || ws.readyState !== ws.OPEN) return;
    ws.lastActivity = Date.now();
    if (ws.bufferedAmount > MAX_BUFFERED_AMOUNT) return;
    ws.send(msg, { binary: true, compress: false });
  });

  udpSocket.on('error', (err) => {
    console.error(`UDP socket error for ${clientAddr}:`, err.message);
    cleanup();
  });

  ws.on('close', () => {
    console.log(`Client disconnected: ${clientAddr} (active: ${wss.clients.size})`);
    cleanup();
  });

  ws.on('error', (err) => {
    console.error(`WebSocket error for ${clientAddr}:`, err.message);
    cleanup();
  });

  function cleanup() {
    if (!alive) return;
    alive = false;
    try { udpSocket.close(); } catch {}
    try { if (ws.readyState === ws.OPEN || ws.readyState === ws.CONNECTING) ws.close(); } catch {}
  }

  ws._cleanupUdp = cleanup;
});

// Reap half-open and idle WebSocket/UDP sessions so sockets never leak
const heartbeat = setInterval(() => {
  const now = Date.now();
  wss.clients.forEach((ws) => {
    if (!ws.isAlive || (now - ws.lastActivity > IDLE_TIMEOUT_MS)) {
      if (ws._cleanupUdp) ws._cleanupUdp();
      ws.terminate();
      return;
    }
    ws.isAlive = false;
    ws.ping();
  });
}, HEARTBEAT_INTERVAL_MS);
heartbeat.unref();

wss.on('error', (err) => {
  console.error('WebSocket server error:', err.message);
});

function shutdown(signal) {
  console.log(`Proxy received ${signal}, closing ${wss.clients.size} sessions...`);
  clearInterval(heartbeat);
  wss.clients.forEach((ws) => {
    if (ws._cleanupUdp) ws._cleanupUdp();
    ws.terminate();
  });
  wss.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 3000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
