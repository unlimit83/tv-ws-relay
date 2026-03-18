// ═══════════════════════════════════════════════════════════════
//  WebSocket Relay Server — Google Cloud Run, порт 25345
//  POST /signal  ← Google Cloud Function пуша сигнал
//  WS   /        ← cBot слуша (порт 25345 — изискване на cTrader Cloud)
// ═══════════════════════════════════════════════════════════════

const http = require("http");
const { WebSocketServer } = require("ws");

// Cloud Run подава PORT като env variable (обикновено 8080)
// Но cTrader изисква порт 25345 — затова пускаме ВТОРИ сървър на 25345
const HTTP_PORT = process.env.PORT || 8080;
const WS_PORT   = 25345;

// ── HTTP сървър (за Cloud Function POST + health check) ──────────
const httpServer = http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/health") {
        res.writeHead(200); res.end("OK"); return;
    }
    if (req.method === "POST" && req.url === "/signal") {
        let body = "";
        req.on("data", chunk => body += chunk);
        req.on("end", () => {
            try {
                JSON.parse(body); // валидация
                let sent = 0;
                wss.clients.forEach(c => {
                    if (c.readyState === 1) { c.send(body); sent++; }
                });
                console.log(`[${new Date().toISOString()}] → ${sent} cBot клиента: ${body.substring(0,80)}`);
                res.writeHead(200, {"Content-Type": "application/json"});
                res.end(JSON.stringify({ status: "ok", clients: sent }));
            } catch(e) {
                res.writeHead(400); res.end("Bad JSON");
            }
        });
        return;
    }
    res.writeHead(404); res.end();
});

// ── WebSocket сървър на порт 25345 (cTrader Cloud изисква този порт) ──
const wsServer = http.createServer();
const wss = new WebSocketServer({ server: wsServer });

wss.on("connection", (ws) => {
    console.log(`[${new Date().toISOString()}] ✅ cBot свързан | Клиенти: ${wss.clients.size}`);
    ws.isAlive = true;
    ws.on("pong", () => { ws.isAlive = true; });
    ws.on("close", () => console.log(`[${new Date().toISOString()}] ❌ cBot изключен | Клиенти: ${wss.clients.size}`));
    ws.on("error", err => console.error("WS грешка:", err.message));
});

// Keepalive ping на всеки 30 сек
setInterval(() => {
    wss.clients.forEach(ws => {
        if (!ws.isAlive) { ws.terminate(); return; }
        ws.isAlive = false;
        ws.ping();
    });
}, 30000);

httpServer.listen(HTTP_PORT, () => console.log(`HTTP сървър: порт ${HTTP_PORT}`));
wsServer.listen(WS_PORT,   () => console.log(`WS сървър:   порт ${WS_PORT}`));
console.log("WebSocket Relay готов — чака cBot връзки на порт 25345");
