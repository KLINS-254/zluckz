# LUCKY BOX — sandbox starter

A single-screen, mobile-first mystery-box interface with a Daraja sandbox payment flow and Supabase-backed one-time box selection.

## Important limits

- This project is deliberately locked to `GAME_MODE=sandbox` and `DARAJA_ENV=sandbox`.
- It does not pay out money, offer withdrawals, or support live-money play.
- A six-box round has exactly three zero boxes and three positive boxes. Each positive box independently has a 10% high-tier chance and 90% small-tier chance. This produces a 50% zero / 45% small / 5% high probability for a uniformly selected box over many rounds; per-round counts of high-tier rewards can vary.
- The backend commits outcomes before selection and never sends the six outcomes to the browser.
- This is a starter, not a security or regulatory certification. Before any real-money operation, obtain specialist legal/compliance review, required Kenyan authorizations, Safaricom production approval, independent testing, abuse controls, and a complete payout/reconciliation design.

## 1. Supabase setup

1. Create a Supabase project.
2. Open SQL Editor.
3. Paste and run `supabase.sql`.
4. Copy Project URL and the `service_role` key into Vercel environment variables. Never put the service-role key in browser code or GitHub.

## 2. Daraja sandbox

1. Create/sign in to the Safaricom Daraja developer portal.
2. Create a sandbox app with the M-Pesa Express product.
3. Copy the sandbox Consumer Key and Consumer Secret.
4. Obtain the sandbox passkey from the Daraja app/simulator page.
5. The common sandbox shortcode is `174379`; use the matching sandbox configuration shown in your Daraja account.
6. The callback must be a public HTTPS Vercel URL.

This starter defaults to `CustomerPayBillOnline` for sandbox testing. Till STK uses `CustomerBuyGoodsOnline` and the correct merchant head-office shortcode/Till `PartyB`; do not assume a personal Till can be used with the shared sandbox shortcode. Safaricom's sandbox simulator may not support all Till flows. Confirm your Daraja app's supported sandbox product and shortcode setup before testing Till mode.

## 3. GitHub + Vercel using Samsung

1. Extract the ZIP.
2. Create a GitHub repository named `lucky-box`.
3. Upload all extracted files and folders, preserving the `api` folder.
4. In Vercel, import the GitHub repository.
5. Framework preset: Other. Build command: leave blank. Output directory: leave blank.
6. Add every variable from `.env.example` in Vercel Project Settings → Environment Variables. Replace every placeholder.
7. Set `PUBLIC_BASE_URL` to your deployed HTTPS Vercel URL.
8. Set a long random `CALLBACK_SECRET`.
9. Redeploy after adding variables.

## 4. Test flow

1. Open the Vercel URL on your phone.
2. Enter a whole-number stake and a Kenyan M-Pesa number in international format or local format.
3. Tap PAY WITH M-PESA.
4. Complete or cancel the sandbox STK prompt.
5. The page polls `/api/create-round`; only a successful callback marks the payment paid and unlocks the six boxes.
6. Tap one box. The backend atomically records the selection and returns only that box's result.
7. A new round requires a new payment.

## 5. Till configuration

For an approved Till integration, configure the merchant's Daraja values:
- `DARAJA_TRANSACTION_TYPE=CustomerBuyGoodsOnline`
- `DARAJA_SHORTCODE` = the shortcode/head-office number Safaricom has approved for the integration
- `DARAJA_PARTY_B` = the Till number

The Till's production STK capability and onboarding are merchant-specific. Do not change the environment to production in this starter.

## 6. Known next steps before public testing

- Add STK Push Query reconciliation for callbacks that are delayed or missed.
- Add rate limiting and bot protection at the edge.
- Add callback event logging and a manual reconciliation view restricted to operators.
- Add a session-bound payment/round ownership token to prevent someone who guesses a round UUID from attempting to open it.
- Add request signing/CSRF protection and stronger abuse monitoring.
- Add full privacy notice, terms, age controls, responsible-play tools and legally reviewed disclosures.
- Add independent probability and payout-liability testing.
