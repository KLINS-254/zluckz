
const {
  db,
  json,
  method,
  env,
  baseUrl,
  darajaToken,
  timestamp,
  randomUUID
} = require("./_lib");

module.exports = async function (req, res) {
  try {
    // Only accept POST requests.
    method(req, "POST");

    // Sandbox protection.
    if (
      process.env.GAME_MODE !== "sandbox" ||
      process.env.DARAJA_ENV !== "sandbox"
    ) {
      return json(res, 403, {
        error: "Only sandbox testing is enabled in this build."
      });
    }

    // Validate payment amount.
    const amount = Number(req.body?.amount);
    const phone = String(req.body?.phone || "");

    if (
      !Number.isInteger(amount) ||
      amount < 1 ||
      amount > 250000
    ) {
      return json(res, 400, {
        error: "Stake must be a whole KSh amount between 1 and 250,000."
      });
    }

    // Validate Kenyan phone number.
    if (!/^254[17]\d{8}$/.test(phone)) {
      return json(res, 400, {
        error: "Phone must be in 2547XXXXXXXX or 2541XXXXXXXX format."
      });
    }

    // Connect to Supabase.
    const supabase = db();
    const paymentId = randomUUID();

    // Save initial payment record.
    const { error: insertError } = await supabase
      .from("lb_payments")
      .insert({
        id: paymentId,
        phone,
        amount,
        status: "initiated"
      });

    if (insertError) {
      console.error("Supabase payment insert failed:", {
        code: insertError.code,
        message: insertError.message
      });

      throw new Error("Could not create payment record.");
    }

    // Read Daraja configuration.
    const shortcode = env("DARAJA_SHORTCODE");
    const passkey = env("DARAJA_PASSKEY");
    const callbackSecret = env("CALLBACK_SECRET");
    const publicBaseUrl = env("PUBLIC_BASE_URL");

    const ts = timestamp();

    const transactionType =
      process.env.DARAJA_TRANSACTION_TYPE ||
      "CustomerPayBillOnline";

    const partyB =
      process.env.DARAJA_PARTY_B ||
      shortcode;

    // Generate STK password.
    const password = Buffer
      .from(`${shortcode}${passkey}${ts}`)
      .toString("base64");

    // Get Daraja OAuth token.
    const token = await darajaToken();

    // Prepare STK Push request.
    const payload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: ts,
      TransactionType: transactionType,
      Amount: amount,
      PartyA: phone,
      PartyB: partyB,
      PhoneNumber: phone,
      CallBackURL:
        `${publicBaseUrl.replace(/\/+$/, "")}` +
        `/api/callback?token=${encodeURIComponent(callbackSecret)}`,
      AccountReference: "LUCKYBOX",
      TransactionDesc: "Lucky Box sandbox test"
    };

    // Send request to Safaricom.
    const stkUrl =
      `${baseUrl()}/mpesa/stkpush/v1/processrequest`;

    const response = await fetch(stkUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(payload)
    });

    // Safely read the response.
    const responseText = await response.text();

    let data;

    try {
      data = JSON.parse(responseText);
    } catch (parseError) {
      console.error("Non-JSON Daraja response:", {
        status: response.status,
        contentType: response.headers.get("content-type"),
        responsePreview: responseText.slice(0, 300)
      });

      await supabase
        .from("lb_payments")
        .update({
          status: "failed",
          failure_reason: "Daraja returned a non-JSON response."
        })
        .eq("id", paymentId);

      return json(res, 502, {
        error: "Safaricom returned an unexpected HTML or text response. Check Vercel function logs.",
        paymentId,
        httpStatus: response.status
      });
    }

    // Check Daraja response.
    if (
      !response.ok ||
      String(data.ResponseCode) !== "0" ||
      !data.CheckoutRequestID
    ) {
      const failureMessage =
        data.errorMessage ||
        data.ResponseDescription ||
        data.CustomerMessage ||
        "Daraja rejected the STK request.";

      console.error("Daraja STK rejected:", {
        status: response.status,
        responseCode: data.ResponseCode,
        errorCode: data.errorCode,
        message: failureMessage
      });

      await supabase
        .from("lb_payments")
        .update({
          status: "failed",
          failure_reason: String(failureMessage).slice(0, 250)
        })
        .eq("id", paymentId);

      return json(res, 502, {
        error: failureMessage,
        paymentId
      });
    }

    // Save successful STK initiation details.
    const { error: updateError } = await supabase
      .from("lb_payments")
      .update({
        merchant_request_id: data.MerchantRequestID,
        checkout_request_id: data.CheckoutRequestID,
        status: "pending"
      })
      .eq("id", paymentId);

    if (updateError) {
      console.error("Payment update failed:", {
        code: updateError.code,
        message: updateError.message
      });

      throw new Error("STK was initiated, but payment tracking could not be updated. Check payment status before retrying.");
    }

    // Return success.
    return json(res, 200, {
      paymentId,
      status: "pending",
      message: "STK Push initiated. Check your phone to complete payment."
    });

  } catch (error) {
    console.error("stkpush Error:", {
      message: error.message,
      status: error.status || 500
    });

    return json(res, error.status || 500, {
      error: error.message || "Payment request failed."
    });
  }
};
