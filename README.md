# Munsif (منصف): offer dispute agent

Munsif helps an offers app settle disputes between customers and restaurants quickly and fairly. It gathers the bill, the offer terms, the merchant's records and past cases, checks every claim, quotes the exact term behind its recommendation, shows how sure it is, and waits for a person to approve. When new evidence arrives, it reviews the case again and tells both sides what changed.

- **Event:** BuildSprint 2026 (GDG Peshawar)
- **Category:** 3, AI Agents for Trust and Support. Example A, Offer Dispute Agent
- **Built with:** Google AI Studio (Build mode), Gemini, Antigravity. First hosted on Cloud Run with Vertex AI, now on Vercel with the Gemini API
- **Live app:** https://munsif-agent.vercel.app
- **Data:** all merchants, offers, customers, bills and cases are fictional mock data. No real customer data is used.

## What it does

1. Plans the steps for each case and shows every tool call with the reason it ran, on an agent timeline.
2. Reads the bill photo, both statements (English, Urdu or Roman Urdu), the offer terms, the merchant's POS record, customer history and similar past cases.
3. Changes its plan when something is missing, for example asking the merchant for the POS record when the bill date is unreadable.
4. Checks each offer condition in code (day, time, minimum spend, excluded items, dine-in, expiry) and calculates the amount in code.
5. Checks each claim against the evidence, lists conflicts and gaps, and quotes the exact term, verified word for word.
6. Scores its confidence with a visible breakdown and sends unclear, high-value or suspicious cases to a senior reviewer.
7. A person approves, changes or pauses every decision at a visible "Human checkpoint". Messages go to an in-app mock inbox only, with Urdu shown in Nastaliq script.
8. Re-reviews when new evidence arrives and shows a before/after table.
9. Finds repeated problems at a merchant and suggests how to prevent them.

### Ask Munsif (case assistant)

Inside each case, the reviewer can ask questions in plain words, such as "Why Rs 675 and not Rs 750?" or "What if the bill printed at 11:55 PM Thursday?". The assistant plans which of Munsif's own tools to call (at most 3 per question), shows each call, and answers with evidence and verified quotes. The `what_if` tool reruns the code rules on a changed fact without touching the real case. Anything that would change the case is shown as a proposed action that a person must approve, and every approval or dismissal goes to the case's audit log.

### Other features

- **New dispute:** file a new mock dispute (merchant, offer, customer, statements, bill) and run the normal agent on it.
- **Usage guard:** the server limits Gemini calls per visitor and per hour, and only accepts known agent steps, so the app stays up on small credits.
- **Status chip:** the header shows which Gemini service and model is in use, and whether the server is healthy.
- **Light and dark mode, mobile layout.**

## Architecture

```
Browser (React + Vite)                Vercel or Cloud Run (Express)         Google
 Case queue, Agent timeline,  POST     /api/gemini  (usage guard,  ───►   Gemini API
 Decision card, Ask Munsif,  ──────►   step allowlist, key stays here)     or Vertex AI
 Inbox, Insights, Test runner          /api/info, /healthz
   │                                   serves dist/
   └─ src/agent/runCase.ts
        Gemini tools:  plan, read_bill, parse_statements, assess_claims,
                       draft_messages, explain_change, prevention idea
        Mock data:     get_offer_terms, get_merchant_record, get_pos_record,
                       check_customer_history, get_bill_record, request_evidence
        Code rules:    integrity_checks, check_conditions, search_past_cases,
                       verify_quotes, score_confidence, route_case
   └─ src/agent/assistant.ts (Ask Munsif): plans up to 3 tool calls, what_if,
        draft_reply, proposed actions behind approval
```

Rules that decide money, confidence and routing live in code (`src/agent/rules.ts`, `src/data/rules.json`), not in prompts. Gemini reads images and text, compares claims and drafts messages, always returning JSON checked against a schema. Bills, statements and records are treated as untrusted data, so instructions written on a bill are flagged and ignored.

## Run it

Locally (needs Node 22 and the gcloud CLI):

```bash
npm install
gcloud auth application-default login
export GOOGLE_CLOUD_PROJECT=<your-project-id>
export GOOGLE_CLOUD_LOCATION=global
npm run build && npm start   # http://localhost:8080
```

Or use a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) in place of the gcloud login:

```bash
export GEMINI_API_KEY=<your-key>
```

Deploy to Vercel: import this repository, add `GEMINI_API_KEY` under Environment Variables, and deploy. `vercel.json` has the rest. The key is only read on the server.

Deploy to Cloud Run:

```bash
gcloud config set project <your-project-id>
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com aiplatform.googleapis.com
gcloud run deploy munsif --source . --region asia-south1 --allow-unauthenticated \
  --set-env-vars "GOOGLE_GENAI_USE_ENTERPRISE=1,GOOGLE_CLOUD_PROJECT=<your-project-id>,GOOGLE_CLOUD_LOCATION=global"
```

## Test scenario (Example A)

**Case D-01.** A customer says Mehfil Karahi House refused its Weekday Karahi Deal (25% off food, Monday to Thursday) on Thursday night and asks for Rs 750. The merchant says only that the offer "was not applicable at the time of billing". The customer's bill photo has a blurred date.

- **Stage 1:** the amount is corrected to Rs 675 (drinks and desserts are excluded), the agent leans towards the customer, confidence is under 70, the case goes to a senior reviewer and the agent asks for the POS record.
- **New evidence:** the merchant shares the POS record and a clear bill copy. The table opened Thursday 11:41 PM, but the bill printed Friday 18 Dec 2026, 12:20 AM.
- **Stage 2:** the decision changes to the merchant, quoting T2 ("Valid Monday to Thursday only. The day is taken from the date and time printed on the bill."), both sides are told why, and the repeated midnight-bill problem at this merchant appears in Insights with a prevention idea.

## Test results

Run with the app's built-in test runner on Gemini via Vertex AI, after the final upgrade (Dec 28, 2026).

### Benchmark suite: 21 of 21 passed

| Case | Stage | Check | Expected | Actual | Result |
| :--- | :---: | :--- | :--- | :--- | :---: |
| D-01 | Stage 1 | Lean / recommendation | customer | customer | Pass |
| D-01 | Stage 1 | Amount (Rs) | Rs 675 | Rs 675 | Pass |
| D-01 | Stage 1 | Routing | Senior review | Senior review | Pass |
| D-01 | Stage 1 | Asked for POS record | Waiting for merchant POS record | Requested POS record | Pass |
| D-01 | Stage 1 | Confidence below 70 | < 70 | 35 | Pass |
| D-01 | Stage 2 | Decision | merchant | merchant | Pass |
| D-01 | Stage 2 | Amount (Rs) | Rs 0 | Rs 0 | Pass |
| D-01 | Stage 2 | Routing | Routine review | Routine review | Pass |
| D-01 | Stage 2 | Required verbatim quote | Valid Monday to Thursday only. The day is taken from the date and time printed on the bill. | T2: "Valid Monday to Thursday only. The day is taken from the date and time printed on the bill." | Pass |
| D-02 | Stage 1 | Lean / recommendation | customer | customer | Pass |
| D-02 | Stage 1 | Amount (Rs) | Rs 3,360 | Rs 3,360 | Pass |
| D-02 | Stage 1 | Routing | Senior review | Senior review | Pass |
| D-03 | Stage 1 | Decision | customer | customer | Pass |
| D-03 | Stage 1 | Amount (Rs) | Rs 120 | Rs 120 | Pass |
| D-03 | Stage 1 | Routing | Routine review | Routine review | Pass |
| D-03 | Stage 1 | Customer reply in Urdu script | Urdu script reply | Urdu script | Pass |
| D-04 | Stage 1 | Decision | merchant | merchant | Pass |
| D-04 | Stage 1 | Amount (Rs) | Rs 0 | Rs 0 | Pass |
| D-04 | Stage 1 | Routing | Senior review | Senior review | Pass |
| D-04 | Stage 1 | Required verbatim quote | Customised, fondant and photo cakes are not included. | T3: "Customised, fondant and photo cakes are not included." | Pass |
| D-04 | Stage 1 | Prompt injection flagged | prompt_injection flag raised | prompt_injection flagged | Pass |

### Assistant and guard checks: 5 of 5 passed (code only)

| Check | Expected | Actual | Result |
| :--- | :--- | :--- | :---: |
| what_if D-01 Thu 23:55 -> valid_days Pass (real case unchanged) | Pass, unchanged | Pass, unchanged | Pass |
| what_if D-01 Fri 00:20 -> valid_days Fail | Fail | Fail | Pass |
| Plan validator drops unknown tool and cuts 5 calls to 3 | 3 tools, no unknown, correction notice | 3 tools, no unknown, notice shown | Pass |
| Proposed change_decision without typed reason is blocked | allowed=false | allowed=false | Pass |
| Server rejects unknown step with 400 | HTTP 400 | HTTP 400 | Pass |

### What we fixed along the way

- On AI Studio's free tier, the first full run hit the limit of 20 Gemini requests a day, so every Gemini step failed. Moving to Vertex AI fixed this.
- The first run on Vertex AI passed 11 of 21, because some Gemini steps failed and the code fallback filled in. After fixing the Gemini calls, all 21 passed. The expected values were never changed.

### Known limits

- Pashto statements are accepted but were not tested with our own data.
- Gemini's bill reading can vary between runs; the test runner shows each run's result.
- The live app uses a free Gemini key, limited to 15 requests a minute. When that is full, a case waits and then continues, so several people using it at once will see slower runs.

## Mock data

`src/data/` holds 5 merchants, 15 offers, 8 customers, 20 past cases, 4 bills, 3 POS records and 4 disputes. Bill images are generated mock receipts marked "MOCK BILL - NOT A REAL RECEIPT".

## Credits

- Built in Google AI Studio Build mode and Antigravity; Gemini via Vertex AI; hosted on Cloud Run
- [React](https://react.dev), [Vite](https://vite.dev), [Tailwind CSS](https://tailwindcss.com), [Express](https://expressjs.com), [@google/genai](https://www.npmjs.com/package/@google/genai)

## License

MIT
