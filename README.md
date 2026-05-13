# 🏡 Family OS

Personal family app for Pooja & Mohan.
Python (FastAPI) backend + React Native (Expo) frontend.
**Local-first — no cloud database.**

## Architecture
```
📱 iPhone (React Native + Expo)
   expo-sqlite        → all structured data
   expo-secure-store  → tokens + sensitive data
   iCloud             → automatic backup
        ↕ HTTP (local WiFi)
🖥️  Mac (Python FastAPI — python main.py)
   Gmail API          → Amazon orders, trips, bills
   Google Drive API   → Vault doc metadata
   Monarch MCP        → Credit cards, transactions
   Anthropic API      → Receipt parsing, nutrition AI
   Open Food Facts    → Nutrition data
```

## Monthly Cost: ~$3-5 (Anthropic API only)

---

## Quick Start

### Backend
```bash
cd FamilyOS/backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # fill in your keys
python main.py              # → http://localhost:8000/docs
```

### Scheduler (separate terminal)
```bash
source venv/bin/activate
python scheduler.py
```

### Frontend
```bash
cd FamilyOS/frontend
npx create-expo-app@latest . --template blank
npm install expo-sqlite expo-secure-store
npm install @react-native-async-storage/async-storage
npm install @react-navigation/native @react-navigation/bottom-tabs
npm install react-native-screens react-native-safe-area-context
npm install expo-camera expo-notifications
npx expo start              # scan QR → opens in Expo Go
```

---

## Keys Needed
| Key | Where |
|-----|-------|
| ANTHROPIC_API_KEY | console.anthropic.com |
| GOOGLE credentials.json | console.cloud.google.com |
| MONARCH_MCP_URL | local monarch-mcp server |

## Phase 1 Modules ✅
- Receipt Scanner (Claude Vision)
- Pantry + Nutrition Scoring (Open Food Facts)
- Amazon Return Tracker (Gmail)
- Credit Cards + Loan Optimizer (Monarch)
- Document Vault (Google Drive metadata)
- Travel (Gmail parsing)
- Kid's Growth Tracker (local SQLite)
- Subscriptions Tracker
- Xoom Monthly Reminder
- Nightly Cron Jobs

## Phase 2 (after Garmin approval)
- Garmin API — Pooja's health data
- Apple HealthKit — Mohan's health data
- AI Purchase Advisor

## Phase 3
- Alexa Smart Home
- Tesla Fleet API
