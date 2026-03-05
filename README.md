# Challenge: Refactor AuthContext — Remove Bloat, Keep Core Functionality

## The Task

You've been handed a production `AuthContext.tsx` from a real platform. Over time it became a dumping ground — localStorage caching, streak tracking, retry/backoff logic, and session helpers all crammed into a single context. Your job is to cut it down to what a context should actually do: manage auth state and expose only what components need. Keep `userProfile`, `refreshUser`, and `loading` — everything else goes.

## Difficulty

`Expert` — 400 XP

## Timeframe

1 week

## Skills

`TypeScript` `React` `Supabase` `Auth` `Refactoring`

---

## Getting Started

### 1. Clone the repo

```bash
git clone <this-repo-url>
cd authcontext-challenge
```

### 2. Install dependencies

```bash
npm install
```

### 3. Set up environment variables

```bash
cp .env.example .env.local
```

Fill in your Supabase credentials in `.env.local`. You don't need a real Supabase project to pass the tests — mocks are provided.

### 4. Run the tests

```bash
npm test
```

---

## Your Job

Open `context/AuthContext.tsx`. It contains the original, bloated implementation.

Refactor it so that:

- ✅ It exposes: `user`, `session`, `userProfile`, `loading`, `signOut`, `refreshUser`
- ✅ `userProfile` correctly maps both `intern` and `company` user types
- ✅ `loading` starts as `true` and resolves to `false` after auth state is determined
- ✅ State is cleared and user is redirected to `/` on `SIGNED_OUT`
- ✅ `refreshUser` re-fetches the profile from the database
- ❌ No `localStorage` usage
- ❌ No streak logic
- ❌ No retry/backoff
- ❌ No caching layer

**All 7 tests in `__tests__/AuthContext.test.tsx` must pass.**

---

## Deliverable

Push your refactored code to a public GitHub repository and submit the link.

---

## File Structure

```
├── context/
│   └── AuthContext.tsx        # 👈 This is the file you refactor
├── __tests__/
│   └── AuthContext.test.tsx   # Do not modify
├── lib/
│   └── supabase.ts            # Supabase client (mocked in tests)
├── .env.example
├── jest.config.ts
├── tsconfig.json
└── package.json
```

> **Note:** Do not modify any file outside of `context/AuthContext.tsx`.
