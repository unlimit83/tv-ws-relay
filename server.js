// ═══════════════════════════════════════════════════════════════
//  WebSocket Relay Server  — за Render.com (безплатен план)
//  Роля: получава сигнали от Google Cloud Function (HTTP POST)
//        и ги пуша към всички свързани cBot клиенти
// ═══════════════════════════════════════════════════════════════

const http      = require("http");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 8080;

// HTTP сървър — нужен е за Render health checks + POST от Cloud Function
const httpServer = http.createServer((req, res) => {

    // ── Health check (Render го пинга за да не спи) ──────────────
    if (req.method === "GET" && req.url === "/health") {
        res.writeHead(200, { "Content-Type": "text/plain" });
        res.end("OK");
        return;
    }

    // ── Приема сигнал от Google Cloud Function ───────────────────
    if (req.method === "POST" && req.url === "/signal") {
        let body = "";
        req.on("data", chunk => body += chunk);
        req.on("end", () => {
            try {
                // Проверяваме дали е валиден JSON
                JSON.parse(body);

                // Пушваме към всички свързани cBot клиенти
                let изпратени = 0;
                wss.clients.forEach(client => {
                    if (client.readyState === 1) { // OPEN
                        client.send(body);
                        изпратени++;
                    }
                });

                console.log(`[${new Date().toISOString()}] Сигнал → ${изпратени} клиента: ${body.substring(0, 100)}`);
                res.writeHead(200, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ status: "pushed", clients: изпратени }));

            } catch (e) {
                console.error("Невалиден JSON:", e.message);
                res.writeHead(400, { "Content-Type": "text/plain" });
                res.end("Bad JSON");
            }
        });
        return;
    }

    res.writeHead(404);
    res.end("Not Found");
});

// ── WebSocket сървър (върху същия HTTP сървър) ───────────────────
const wss = new WebSocketServer({ server: httpServer });

wss.on("connection", (ws, req) => {
    console.log(`[${new Date().toISOString()}] ✅ cBot свързан | Клиенти: ${wss.clients.size}`);

    ws.on("close", () => {
        console.log(`[${new Date().toISOString()}] ❌ cBot изключен | Клиенти: ${wss.clients.size}`);
    });

    ws.on("error", err => {
        console.error("WS грешка:", err.message);
    });

    // Ping-pong за да не затваря Render idle връзките
    ws.isAlive = true;
    ws.on("pong", () => { ws.isAlive = true; });
});

// Keepalive — пингва клиентите на всеки 30 сек
const keepAlive = setInterval(() => {
    wss.clients.forEach(ws => {
        if (!ws.isAlive) { ws.terminate(); return; }
        ws.isAlive = false;
        ws.ping();
    });
}, 30000);

wss.on("close", () => clearInterval(keepAlive));

httpServer.listen(PORT, () => {
    console.log(`═══════════════════════════════════════`);
    console.log(`  WebSocket Relay Server — порт ${PORT}`);
    console.log(`  POST /signal  → push към cBot`);
    console.log(`  GET  /health  → health check`);
    console.log(`  WS   /        → cBot връзки`);
    console.log(`═══════════════════════════════════════`);
});
