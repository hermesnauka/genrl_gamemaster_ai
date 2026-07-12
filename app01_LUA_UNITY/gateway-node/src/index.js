import express from "express";
import http from "node:http";
import { WebSocketServer } from "ws";

const PORT = process.env.PORT || 4000;
const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || "http://localhost:8000";

const app = express();
app.use(express.json());

// react-ui is served from a different origin/port (nginx, e.g. :18080) than this gateway
// (e.g. :14000), so the browser enforces CORS on every /api/* fetch from it.
app.use((req, res, next) => {
  res.set("Access-Control-Allow-Origin", req.headers.origin || "*");
  res.set("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

// Local health route - does not touch the orchestrator, useful for smoke-testing the
// gateway process in isolation.
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "gateway-node" });
});

// Generic proxy for everything else under /api/*  ->  ORCHESTRATOR_URL/api/*
app.use("/api", async (req, res) => {
  const targetUrl = `${ORCHESTRATOR_URL}/api${req.originalUrl.slice("/api".length)}`;

  const init = {
    method: req.method,
    headers: {
      "content-type": req.headers["content-type"] || "application/json",
    },
  };
  if (!["GET", "HEAD"].includes(req.method)) {
    init.body = JSON.stringify(req.body ?? {});
  }

  try {
    const upstream = await fetch(targetUrl, init);
    const text = await upstream.text();
    res
      .status(upstream.status)
      .set("content-type", upstream.headers.get("content-type") || "application/json")
      .send(text);
  } catch (err) {
    console.error(`[gateway] proxy error for ${targetUrl}:`, err.message);
    res.status(502).json({
      error: "bad_gateway",
      message: `orchestrator-py unreachable at ${ORCHESTRATOR_URL}`,
      detail: err.message,
    });
  }
});

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

// Match ws://.../ws/runs/:runId
const RUN_WS_PATH = /^\/ws\/runs\/([^/]+)\/?$/;

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const match = url.pathname.match(RUN_WS_PATH);

  if (!match) {
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit("connection", ws, req, match[1]);
  });
});

wss.on("connection", (ws, _req, runId) => {
  console.log(`[gateway] ws client connected for run ${runId}`);

  const controller = new AbortController();
  let closed = false;

  const closeAll = (code, reason) => {
    if (closed) return;
    closed = true;
    controller.abort();
    if (ws.readyState === ws.OPEN || ws.readyState === ws.CONNECTING) {
      try {
        ws.close(code, reason);
      } catch {
        // ignore - socket may already be closing
      }
    }
  };

  const safeSend = (payload) => {
    if (ws.readyState !== ws.OPEN) return;
    try {
      ws.send(JSON.stringify(payload));
    } catch (err) {
      console.error(`[gateway] ws send error for run ${runId}:`, err.message);
    }
  };

  streamRunEvents(runId, controller.signal, safeSend)
    .then(() => {
      // Upstream SSE stream ended on its own (run_complete was already
      // relayed, or the orchestrator closed it) - this is a normal, expected
      // completion, not an error.
      closeAll(1000, "run_complete");
    })
    .catch((err) => {
      if (controller.signal.aborted) return; // expected on client disconnect / cleanup
      console.error(`[gateway] SSE stream error for run ${runId}:`, err.message);
      safeSend({
        type: "gateway_error",
        message: `orchestrator-py events stream unreachable: ${err.message}`,
      });
      closeAll(1011, "sse_stream_error");
    });

  ws.on("close", (code, reason) => {
    console.log(`[gateway] ws client disconnected for run ${runId}, code=${code}, reason=${reason}`);
    closeAll();
  });

  ws.on("error", (err) => {
    console.error(`[gateway] ws error for run ${runId}:`, err.message);
    closeAll();
  });
});

/**
 * Opens an SSE connection to orchestrator-py's /api/v1/runs/:runId/events endpoint and
 * invokes `onEvent` with each parsed JSON payload as it arrives. Resolves when the stream
 * ends normally; rejects (or resolves silently if aborted) on network/parse failure.
 */
async function streamRunEvents(runId, signal, onEvent) {
  const eventsUrl = `${ORCHESTRATOR_URL}/api/v1/runs/${encodeURIComponent(runId)}/events`;

  const upstream = await fetch(eventsUrl, {
    headers: { accept: "text/event-stream" },
    signal,
  });

  if (!upstream.ok || !upstream.body) {
    throw new Error(`unexpected status ${upstream.status} from ${eventsUrl}`);
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // SSE frames are separated by a blank line; each frame may have one or more
      // "data: ..." lines. sse-starlette/uvicorn emit CRLF ("\r\n\r\n"), not just LF,
      // so the boundary/line splits must tolerate an optional "\r" before each "\n".
      let boundary;
      const frameBoundary = /\r?\n\r?\n/;
      while ((boundary = buffer.match(frameBoundary)) !== null) {
        const frame = buffer.slice(0, boundary.index);
        buffer = buffer.slice(boundary.index + boundary[0].length);

        const dataLines = frame
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim());

        if (dataLines.length === 0) continue;

        const dataStr = dataLines.join("\n");
        try {
          onEvent(JSON.parse(dataStr));
        } catch {
          onEvent({ type: "raw", data: dataStr });
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

server.listen(PORT, () => {
  console.log(`[gateway] gateway-node listening on port ${PORT}`);
  console.log(`[gateway] proxying /api/* -> ${ORCHESTRATOR_URL}/api/*`);
  console.log(`[gateway] ws endpoint: ws://localhost:${PORT}/ws/runs/:runId`);
});
