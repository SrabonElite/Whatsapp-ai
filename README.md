# Gemini WhatsApp AI

A small Node.js webhook that receives WhatsApp Cloud API text messages, asks Google Gemini for a reply, and sends the reply back through WhatsApp Cloud API.

## 1. Keep your keys private

Do not paste API keys into source code or commit `.env` files. Add secrets in Render → your service → Environment.

Because an API key was previously shared in chat, revoke it in Google AI Studio and create a replacement before deploying.

## 2. Create a private GitHub repository

Create a private repository, then upload these project files. Do not upload `.env` or real credentials.

## 3. Deploy on Render

Create a **Web Service** and connect the GitHub repository.

- Runtime: Node
- Build command: `npm install`
- Start command: `npm start`

Render will provide a public HTTPS URL, for example `https://your-service.onrender.com`.

## 4. Add Render environment variables

In Render → Environment, add:

- `GEMINI_API_KEY`: your newly created Gemini API key
- `WHATSAPP_VERIFY_TOKEN`: create your own long random phrase; you'll enter the same phrase in Meta
- `WHATSAPP_ACCESS_TOKEN`: the WhatsApp Cloud API access token from Meta
- `WHATSAPP_PHONE_NUMBER_ID`: the phone number ID shown in Meta WhatsApp API Setup
- `META_APP_SECRET`: your Meta app secret (recommended; enables webhook signature verification)
- `GRAPH_API_VERSION`: `v22.0` (change if Meta's current supported version differs)
- `GEMINI_MODEL`: `gemini-2.5-flash`

Never expose these values in GitHub, screenshots, or public messages.

## 5. Configure the Meta webhook

In Meta for Developers → your app → WhatsApp → Configuration:

- Callback URL: `https://YOUR-RENDER-SERVICE.onrender.com/webhook`
- Verify token: exactly the value you set as `WHATSAPP_VERIFY_TOKEN`
- Subscribe to the `messages` webhook field

Meta must be able to reach the public HTTPS URL. The GET `/webhook` route handles verification.

## 6. Test

Open `https://YOUR-RENDER-SERVICE.onrender.com/health`. It should return:

```json
{"ok":true}
```

Then send a text message to your WhatsApp Cloud API test number.

## Notes and limitations

- This project handles incoming text messages and sends text replies. It does not handle images, audio, documents, or interactive buttons.
- WhatsApp Cloud API test recipients must be added/authorized in Meta's API Setup.
- WhatsApp's customer-service window and template rules still apply. A reply to a user-initiated message is generally allowed within the service window; messages outside it may require an approved template.
- Render free services may sleep when idle. The first webhook can be delayed or retried; make sure the service wakes and Meta's webhook delivery succeeds.
- Message de-duplication is in memory only and resets when the service restarts. For a production bot, use persistent storage and a durable queue.
- Gemini and WhatsApp usage are subject to their own quotas, pricing, and policies. Free usage is not guaranteed to be unlimited.
- Set `META_APP_SECRET` so incoming webhook signatures are verified. Do not use this as a substitute for protecting your Render environment variables.
