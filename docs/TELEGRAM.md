# Telegram assistant

Chat with NEXUS Core from Telegram instead of opening the app: ask about your own data, say what happened and it is
saved, and approve changes with a button.

| You send | NEXUS does |
|---|---|
| `agenda gua hari ini apa?` | answers from your schedule and tasks (a question is never saved) |
| `pengeluaran minggu ini berapa?` | answers from your finance data, if you share Finance |
| `makan siang 25rb` | saves a 25.000 expense (Food) |
| `besok jam 3 meeting dengan Dina` | adds a schedule block |
| a **voice note** with any of the above | listens (Gemini) and answers or saves it |
| `ganti jam meeting jadi jam 4` / `hapus tugas laporan` | sends the change as a message with **Terapkan** / **Batal** buttons; nothing changes until you press Terapkan |
| `/agenda` | replies with today's schedule and numbered tasks |
| `selesai 2` | ticks off task 2 from the last `/agenda` |
| `/batal` | removes what it saved last |

Free-form text and voice notes go to the same assistant as the Assistant page and share its daily AI allowance.
`/agenda`, `selesai` and `/batal` use no AI. Reminders (morning briefing, event, deadline, habit, insights) are also sent
to the linked chat.

## How it works

```
Telegram ──► telegram-bot (Supabase Edge Function)
               ├─ checks Telegram's secret header
               ├─ finds your account from the linked chat (chat_links)
               ├─ Gemini answers from your data (the modules you share) or turns text/voice into records
               └─ saves new records, sends edits/deletes as buttons, and answers on Telegram
send-reminders (cron, every 5 min) ──► same chat
```

A chat is linked with a one-time code carried by the button in Settings. Until it is linked the bot only explains how to link.
Group chats are ignored.

## Setup

1. **Create the bot.** In Telegram, message [@BotFather](https://t.me/BotFather), send `/newbot`, and pick a name and a
   username. It replies with a **token**. Treat it like a password.
2. **Database.** `npx supabase db push --remote`
3. **Secret.** Supabase dashboard → Edge Functions → Secrets → add `TELEGRAM_BOT_TOKEN`. `GEMINI_API_KEY` and
   `GEMINI_MODEL` from the main setup are reused. The model must accept audio for voice notes (the Gemini 2.5 and 3
   families do).
4. **Deploy:**

   ```sh
   npx supabase functions deploy telegram-bot --project-ref <project-ref> --no-verify-jwt
   npx supabase functions deploy send-reminders --project-ref <project-ref>
   ```

   `--no-verify-jwt` is required: Telegram sends no Supabase login. The function rejects any message that lacks the secret
   it registered with Telegram.
5. **Link.** NEXUS → Settings → Telegram → *Connect Telegram* → *Open Telegram* → **Start**.

The webhook registers itself when you press *Connect Telegram*; there is nothing to configure by hand. If you change the
token, redeploy `telegram-bot` and connect again.

## Limits worth knowing

- **Privacy.** Your messages pass through Telegram (bot chats are not end-to-end encrypted). Text, voice notes and the parts of
  your data needed to answer are sent to Gemini. Voice notes are not stored by NEXUS.
- **Saved at once.** Unlike the in-app review step, new records are saved immediately; send `/batal` to undo the last one.
  Edits, deletions and saved memories are different: they wait for **Terapkan**, and a proposal expires after a week or
  once the time it would change has passed.
- **What it can read.** The same modules you share with NEXUS Core in the app (Assistant page → modules; the choice is
  copied to your account). Until you have chosen, that is Planner and Growth. Asking about something not shared gets a
  pointer to the setting, not a guess.
- **One chat, remembered.** The conversation is saved as "Telegram" (also visible on the Assistant page); the last 10
  messages from the last 12 hours are sent back to Gemini as context. To edit a record, name it in the text (a voice note
  can only record new things, not edit).
- **Troubleshooting.** `supabase functions logs telegram-bot`. A 401 when replying means the token is wrong.

## The day guide

- A planned block that starts sends `Sekarang: …` with three buttons: **Selesai** (ticks the block and its task), **+15 mnt** (pushes the rest of the day) and **Lewati** (does the next block first).
- If the day has no planned work at the morning briefing time, the briefing says so. Set the `APP_URL` secret to the address of the app to get a **Susun hari ini** button under it.
- At 21:00, once no planned block is still running, a recap says how many blocks were finished.
- After deploying, open Settings → Telegram once: that registers the webhook again, which is what lets button presses reach the bot.
