import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import https from "node:https";

const protocol = "nivedge-market-v1";

function decodeServerTextFrame(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 2) return null;
  const opcode = buffer[0] & 0x0f;
  const masked = (buffer[1] & 0x80) !== 0;
  let length = buffer[1] & 0x7f;
  let offset = 2;

  if (masked || opcode !== 1) return null;
  if (length === 126) {
    if (buffer.length < 4) return null;
    length = buffer.readUInt16BE(2);
    offset = 4;
  } else if (length === 127) {
    if (buffer.length < 10) return null;
    const high = buffer.readUInt32BE(2);
    const low = buffer.readUInt32BE(6);
    if (high !== 0) throw new Error("WebSocket frame too large.");
    length = low;
    offset = 10;
  }

  if (length > 64 * 1024) throw new Error("WebSocket smoke frame exceeded 64 KiB.");
  if (buffer.length < offset + length) return null;
  return buffer.subarray(offset, offset + length).toString("utf8");
}

export async function probeMarketStream(baseUrl, { timeoutMs = 10000, transport = https } = {}) {
  const base = new URL(baseUrl);
  assert.equal(base.protocol, "https:", "Market stream probe requires HTTPS.");
  const key = randomBytes(16).toString("base64");

  return await new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      error ? reject(error) : resolve(value);
    };
    const timer = setTimeout(
      () => finish(new Error("Market stream WebSocket did not become ready in time.")),
      timeoutMs
    );

    const request = transport.request({
      protocol: "https:",
      hostname: base.hostname,
      port: base.port || 443,
      path: "/api/market-stream?symbol=BTCUSD",
      method: "GET",
      headers: {
        Connection: "Upgrade",
        Upgrade: "websocket",
        Origin: base.origin,
        "Sec-WebSocket-Version": "13",
        "Sec-WebSocket-Key": key,
        "Sec-WebSocket-Protocol": protocol
      }
    });

    request.once("response", (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => finish(new Error(
        "Market stream returned HTTP " + response.statusCode + ": " +
        Buffer.concat(chunks).toString("utf8").slice(0, 300)
      )));
    });

    request.once("upgrade", (response, socket, head) => {
      try {
        assert.equal(response.statusCode, 101, "Market stream must upgrade with 101.");
        assert.equal(
          response.headers["sec-websocket-protocol"],
          protocol,
          "Market stream subprotocol mismatch."
        );
      } catch (error) {
        socket.destroy();
        finish(error);
        return;
      }

      let buffer = Buffer.from(head);
      const inspect = () => {
        try {
          const text = decodeServerTextFrame(buffer);
          if (text === null) return;
          const message = JSON.parse(text);
          assert.equal(message.type, "stream_status");
          assert.equal(message.provider, "kraken");
          assert.equal(message.symbol, "BTCUSD");
          assert.ok(["connecting", "live", "reconnecting"].includes(message.state));
          socket.destroy();
          finish(null, {
            status: message.state,
            symbol: message.symbol,
            provider: message.provider
          });
        } catch (error) {
          socket.destroy();
          finish(error);
        }
      };

      socket.on("data", (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);
        inspect();
      });
      socket.on("error", (error) => finish(error));
      inspect();
    });

    request.once("error", (error) => finish(error));
    request.end();
  });
}

export function testMarketStreamFrameParser() {
  assert.equal(
    decodeServerTextFrame(Buffer.from([0x81, 0x02, 0x6f, 0x6b])),
    "ok"
  );
  assert.equal(decodeServerTextFrame(Buffer.from([0x82, 0x00])), null);
}

if (process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href) {
  const target = process.argv[2];
  if (!target) {
    testMarketStreamFrameParser();
    console.log("Market stream deployment-probe parser tests passed.");
  } else {
    const result = await probeMarketStream(target);
    console.log("Stable market stream WebSocket handshake passed:", result);
  }
}
