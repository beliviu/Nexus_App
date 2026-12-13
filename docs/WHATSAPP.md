# WhatsApp assistant

Message NEXUS from WhatsApp instead of opening the app.

| You send | NEXUS does |
|---|---|
| `makan siang 25rb` | saves a 25.000 expense (Food) |
| `besok jam 3 meeting dengan Dina` | adds a schedule block |
| a **voice note** with the same | listens (Gemini) and saves it |
| `agenda` | replies with today's schedule and numbered tasks |
| `selesai 2` | ticks off task 2 from the last `agenda` |
| `batal` | removes what it saved last |

Free-form text and voice notes use the same AI capture as Quick capture in the app and share its 50-a-day allowance.
`agenda`, `selesai` and `batal` use no AI. Reminders (morning briefing, event, deadline, habit, insights) are also sent to
WhatsApp while you have messaged the bot within the last 24 hours.

## How it works

```
WhatsApp ──► Meta Cloud API ──► whatsapp-bot (Supabase Edge Function)
                                   ├─ checks Meta's signature
                                   ├─ finds your account from the linked number (chat_links)
                                   ├─ Gemini turns text/voice into records
                                   └─ saves them and answers on WhatsApp
send-reminders (cron, every 5 min) ──► same WhatsApp number, inside the 24 h window
```

A number is linked with a one-time code (Settings → WhatsApp). Until it is linked the bot only explains how to link.

## Setup

You need a Meta developer account. Meta's screens change often; the names below are the stable ones.

1. **Create the app.** developers.facebook.com → Create app → type *Business* → add the *WhatsApp* product.
2. **Test number (free).** WhatsApp → API Setup. Meta gives you a test sender number and a **Phone number ID**.
   Add your own phone under *To* and confirm the code. A test number can message up to 5 recipients, which is enough for personal use.
3. **Token.** API Setup shows a temporary token (24 hours). For a permanent one, create a *System User* in Meta Business
   Settings, give it the app with `whatsapp_business_messaging` and `whatsapp_business_management`, and generate a token.
4. **App secret.** App settings → Basic → *App secret*.
5. **Database.** Apply the new migration: `npx supabase db push --remote`
6. **Secrets** (server side only; never put them in a `VITE_` variable):

   ```sh
   npx supabase secrets set \
     WHATSAPP_TOKEN="..." \
     WHATSAPP_PHONE_NUMBER_ID="..." \
     WHATSAPP_APP_SECRET="..." \
     WHATSAPP_VERIFY_TOKEN="any-long-random-string"
   ```

   `GEMINI_API_KEY` and `GEMINI_MODEL` from the main setup are reused. The model must accept audio for voice notes
   (the Gemini 2.5 and 3 families do).
7. **Deploy:**

   ```sh
   npx supabase functions deploy whatsapp-bot --project-ref <project-ref> --no-verify-jwt
   npx supabase functions deploy send-reminders --project-ref <project-ref>
   ```

   `--no-verify-jwt` is required: Meta sends no Supabase login. The function rejects anything that is not signed with the app secret.
8. **Webhook.** WhatsApp → Configuration → Webhook: callback URL
   `https://<project-ref>.supabase.co/functions/v1/whatsapp-bot`, verify token = `WHATSAPP_VERIFY_TOKEN`.
   Then subscribe to the **messages** field.
9. **App.** Set `VITE_WHATSAPP_NUMBER` to the sender number's digits (country code, no `+`) in `.env.local` and in Vercel, then redeploy.
10. **Link.** NEXUS → Settings → WhatsApp → *Connect WhatsApp* → *Open WhatsApp* → send the pre-filled `LINK …`.

## Limits worth knowing

- **24-hour window.** WhatsApp lets a bot send free-form messages only within 24 hours of your last message to it. After that,
  WhatsApp reminders pause (push reminders continue) until you message the bot again. Sending outside the window needs
  Meta-approved message templates, which are not built yet.
- **Test number.** Fine for yourself. Using your own number as the sender, or more than 5 people, needs Meta business verification.
- **Privacy.** Your messages pass through Meta. Text and voice notes are sent to Gemini only to be turned into records.
  Voice notes are not stored by NEXUS. Review Meta's and Google's terms before sending sensitive content.
- **Saved at once.** Unlike the in-app review step, WhatsApp captures are saved immediately; reply `batal` to undo the last one.
- **Troubleshooting.** `supabase functions logs whatsapp-bot`. A 401 from WhatsApp when replying means an expired token;
  error 131047 means the 24-hour window closed.
