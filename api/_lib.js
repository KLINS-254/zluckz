
const { createClient } = require("@supabase/supabase-js");
const { randomInt, randomUUID } = require("node:crypto");

// SUPABASE DATABASE CONNECTION
function db() {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  // Safe diagnostics: never print actual credentials.
  console.error("[LUCKY BOX DB CONFIG]", {
    vercelEnvironment: process.env.VERCEL_ENV || "unknown",
    hasSupabaseUrl: Boolean(url && url.trim()),
    hasServiceRoleKey: Boolean(serviceKey && serviceKey.trim()),
    validSupabaseUrlFormat: Boolean(
      url &&
      /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url.trim())
    )
  });

  if (
    !url ||
    !url.trim() ||
    !serviceKey ||
    !serviceKey.trim()
  ) {
    throw new Error("Database is not configured.");
  }

  return createClient(
    url.trim(),
    serviceKey.trim(),
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    }
  );
}

// JSON RESPONSE
function json(res, code, body) {
  return res
    .status(code)
    .setHeader("Content-Type", "application/json")
    .json(body);
}

// HTTP METHOD VALIDATION
function method(req, expected) {
  if (req.method !== expected) {
    const e = new Error("Method not allowed.");
    e.status = 405;
    throw e;
  }
}

// ENVIRONMENT VARIABLE VALIDATION
function env(name) {
  const value = process.env[name];

  if (!value || !value.trim()) {
    throw new Error(`Missing environment variable: ${name}`);
  }

  return value.trim();
}

// DARAJA BASE URL
function baseUrl() {
  return process.env.DARAJA_ENV === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";
}

// DARAJA ACCESS TOKEN
async function darajaToken() {
  const key = env("DARAJA_CONSUMER_KEY");
  const secret = env("DARAJA_CONSUMER_SECRET");

  const auth = Buffer
    .from(`${key}:${secret}`)
    .toString("base64");

  const response = await fetch(
    `${baseUrl()}/oauth/v1/generate?grant_type=client_credentials`,
    {
      headers: {
        Authorization: `Basic ${auth}`
      }
    }
  );

  const data = await response.json();

  if (!response.ok || !data.access_token) {
    console.error("Daraja authentication failed:", {
      status: response.status
    });

    throw new Error("Could not authenticate with Daraja.");
  }

  return data.access_token;
}

// NAIROBI TIMESTAMP
function timestamp() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );

  return (
    `${values.year}${values.month}${values.day}` +
    `${values.hour}${values.minute}${values.second}`
  );
}

// SERVER-SIDE BOX OUTCOME ALLOCATION
function allocateOutcomes() {
  // Exactly three losing boxes.
  const values = [0, 0, 0];

  // Exactly three winning boxes.
  for (let i = 0; i < 3; i++) {
    // Conditional distribution:
    // 90% small reward, 10% high reward.
    const high = randomInt(0, 10) === 0;

    let amount = high
      ? randomInt(301, 20001)
      : randomInt(50, 301);

    // Avoid duplicate positive rewards.
    while (values.includes(amount)) {
      amount = high
        ? randomInt(301, 20001)
        : randomInt(50, 301);
    }

    values.push(amount);
  }

  // Cryptographically secure shuffle.
  for (let i = values.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);

    [values[i], values[j]] = [
      values[j],
      values[i]
    ];
  }

  return values;
}

// EXPORT FUNCTIONS
module.exports = {
  db,
  json,
  method,
  env,
  baseUrl,
  darajaToken,
  timestamp,
  allocateOutcomes,
  randomUUID
};
