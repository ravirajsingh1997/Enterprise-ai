# Enterprise AI Platform — Frontend

Frontend-only React + TypeScript + Tailwind CSS application. No backend — all data is mocked in
`src/data/`.

## Stack

- React 18 + TypeScript
- Vite
- Tailwind CSS
- React Router v6
- lucide-react (icons)
- framer-motion (animations)

## Getting started

```bash
npm install
npm run dev
```

Then open the printed local URL (default `http://localhost:5173`).

```bash
npm run build     # type-check + production build
npm run preview   # preview the production build locally
```

## Screens

- **Enterprise Dashboard** (`/`) — grid of agent tiles (CEO, CFO, COO, HR, Sales, Inventory,
  Procurement, Finance, Market Research). Only the CEO Agent tile is active; the rest are marked
  "Coming Soon".
- **CEO Workspace** (`/agents/ceo-agent`) — top navigation, left Question Library sidebar, and a
  ChatGPT-style conversation panel. AI answers render as structured cards: Executive Summary,
  Business Analysis, KPIs, Business Framework, Industry Benchmark, Risk Assessment,
  Recommendations, Action Plan, and Follow-up Questions.

## Structure

```
src/
├── main.tsx, App.tsx, index.css      # app entry, routes, global styles
├── types/                            # Agent and chat/AI-response TypeScript types
├── data/                             # Mock agents, question library, AI response generator
├── hooks/                            # useCeoConversation — chat state + mock "AI thinking" delay
├── components/
│   ├── layout/                       # TopNavigation
│   ├── dashboard/                    # AgentTile, AgentGrid
│   ├── workspace/                    # QuestionLibrary, ChatWindow, ChatInput, message bubbles
│   │   └── sections/                 # The 9 AI-answer card sections
│   └── common/                       # Badge, Avatar, SectionHeader
└── pages/                            # EnterpriseDashboardPage, CeoWorkspacePage
```

## Notes

- This environment has no Node.js installed, so the app has not been built/run here — install
  Node 20+ locally and run the commands above to verify.
- Swap `src/data/*.mock.ts` for real API calls when a backend is introduced; component props are
  already typed against `src/types/`, so the UI layer will not need to change.
