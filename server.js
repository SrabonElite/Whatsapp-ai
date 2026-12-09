const express = require("express");
const crypto = require("node:crypto");
const { GoogleGenAI } = require("@google/genai");

const app = express();
app.use(express.json({
  verify: (req, res, buf) => { req.rawBody = buf; }
}));

const PORT = process.env.PORT || 3000;
const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN;
const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
const APP_SECRET = process.env.META_APP_SECRET;
const GRAPH_VERSION = process.env.GRAPH_API_VERSION || "v22.0";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

if (!process.env.GEMINI_API_KEY) {
  console.error("Missing GEMINI_API_KEY environment variable.");
  process.exit(1);
}
if (!VERIFY_TOKEN || !ACCESS_TOKEN || !PHONE_NUMBER_ID) {
  console.error("Missing WhatsApp environment variables. Check the README.");
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const processedMessageIds = new Set();

function validMetaSignature(req) {
  // Configure META_APP_SECRET in Render for signature verification.
  // If unset, signature verification is skipped; set it for production.
  if (!APP_SECRET) return true;
  const signature = req.get("x-hub-signature-256") || "";
  if (!signature.startsWith("sha256=") || !req.rawBody) return false;

  const expected = "sha256=" + crypto
    .createHmac("sha256", APP_SECRET)
    .update(req.rawBody)
    .digest("hex");

  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function generateReply(message) {
  const result = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      "You are a helpful, friendly WhatsApp AI assistant. Keep replies clear and reasonably concise.",
      "User message: " + message
    ].join("\n\n")
  });
  return result.text || "Sorry, I couldn't generate a reply just now.";
}

async function sendWhatsAppText(to, body) {
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${PHONE_NUMBER_ID}/messages`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${ACCESS_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { preview_url: false, body: String(body).slice(0, 4000) }
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("WhatsApp send failed:", response.status, JSON.stringify(data));
    throw new Error("WhatsApp message send failed");
  }
  return data;
}

async function handleIncomingMessage(message) {
  const from = message.from;
  const text = message.text && message.text.body;
  if (!from || !text) return;

  try {
    const reply = await generateReply(text);
    await sendWhatsAppText(from, reply);
  } catch (error) {
    console.error("Message processing failed:", error.message);
    // Avoid repeated automatic error replies if the API is unavailable.
  }
}

app.get("/", (req, res) => {
  res.status(200).send("Gemini WhatsApp AI is running.");
});

app.get("/health", (req, res) => {
  res.status(200).json({ ok: true });
});

// Meta webhook verification
app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === VERIFY_TOKEN && challenge) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

// Receive WhatsApp events. Return quickly; process messages after acknowledging.
app.post("/webhook", (req, res) => {
  console.log("META WEBHOOK POST RECEIVED");
  if (!validMetaSignature(req)) return res.sendStatus(401);

  const body = req.body;
  if (body.object !== "whatsapp_business_account") {
    return res.sendStatus(404);
  }

  res.sendStatus(200);

  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};
      for (const message of value.messages || []) {
        if (!message.id || processedMessageIds.has(message.id)) continue;
        processedMessageIds.add(message.id);

        // Keep this in-memory cache bounded. For production, use persistent storage.
        if (processedMessageIds.size > 5000) {
          const oldest = processedMessageIds.values().next().value;
          processedMessageIds.delete(oldest);
        }
        void handleIncomingMessage(message);
      }
    }
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Gemini WhatsApp AI listening on port ${PORT}`);
});
