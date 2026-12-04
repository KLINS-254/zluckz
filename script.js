const $ = (s) => document.querySelector(s);
const boxes = [...document.querySelectorAll(".mystery-box")];
const stakeInput = $("#stake"), phoneInput = $("#phone"), payButton = $("#payButton");
const statusEl = $("#status"), overlay = $("#overlay"), resultCard = $("#resultCard");
const muteButton = $("#muteButton");
let paymentId = null, roundId = null, busy = false, selected = false, muted = true;
let pollTimer = null, audioCtx = null;

function status(message, type="") { statusEl.textContent = message; statusEl.className = `status ${type}`; }
function setBoxes(enabled) {
  boxes.forEach((b) => {
    b.disabled = !enabled || selected;
    b.classList.toggle("unlocked", enabled && !selected);
    b.querySelector(".box-lock").textContent = enabled ? "CHOOSE" : "LOCKED";
  });
}
function normalizePhone(raw) {
  let p = raw.replace(/\D/g,"");
  if (p.startsWith("0")) p = "254" + p.slice(1);
  if (p.startsWith("7") || p.startsWith("1")) p = "254" + p;
  if (!/^254[17]\d{8}$/.test(p)) throw new Error("Enter a valid Kenyan M-Pesa number.");
  return p;
}
async function api(path, body) {
  const response = await fetch(path, {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data = await response.json().catch(()=>({error:"Invalid server response"}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}
payButton.addEventListener("click", async () => {
  if (busy || roundId) return;
  try {
    const amount = Number(stakeInput.value);
    if (!Number.isInteger(amount) || amount < 1) throw new Error("Enter a whole-number stake of at least KSh 1.");
    const phone = normalizePhone(phoneInput.value);
    busy = true; payButton.disabled = true; status("Sending M-Pesa request…");
    const result = await api("/api/stkpush", {amount, phone});
    paymentId = result.paymentId;
    status("STK Push sent. Enter your M-Pesa PIN, then wait for confirmation.");
    pollPayment();
  } catch (e) {
    status(e.message, "error"); busy = false; payButton.disabled = false;
  }
});
async function pollPayment() {
  let attempts = 0;
  clearInterval(pollTimer);
  pollTimer = setInterval(async () => {
    attempts++;
    try {
      const result = await api("/api/create-round", {paymentId});
      if (result.status === "paid" && result.roundId) {
        clearInterval(pollTimer); roundId = result.roundId; busy = false;
        setBoxes(true); payButton.disabled = true;
        status("Payment confirmed. Choose ONE box.", "success");
      } else if (result.status === "failed") {
        clearInterval(pollTimer); busy = false; payButton.disabled = false;
        status("Payment was not completed. You can try again.", "error");
      } else if (attempts > 30) {
        clearInterval(pollTimer); busy = false; payButton.disabled = false;
        status("Still awaiting confirmation. Check M-Pesa before retrying; do not pay twice.");
      }
    } catch(e) {
      if (attempts > 30) { clearInterval(pollTimer); busy = false; payButton.disabled = false; status(e.message,"error"); }
    }
  }, 3000);
}
boxes.forEach((box) => box.addEventListener("click", async () => {
  if (!roundId || selected || busy) return;
  selected = true; busy = true;
  const index = Number(box.dataset.box);
  boxes.forEach(b => b.disabled = true);
  box.classList.add("selected");
  status("Opening your box…");
  try {
    // The server returns the committed result only after a one-time selection.
    const result = await api("/api/select-box", {roundId, boxIndex:index});
    await new Promise(r => setTimeout(r, 1100));
    showResult(result.rewardAmount);
  } catch(e) {
    selected = false; busy = false;
    status(e.message,"error");
    setBoxes(true);
  }
}));
function showResult(amount) {
  const win = amount > 0;
  resultCard.classList.toggle("loss", !win);
  $("#resultEmoji").textContent = win ? "🏆" : "😔";
  $("#resultHeading").textContent = win ? "CONGRATULATIONS!" : "SORRY!";
  $("#resultMessage").textContent = win ? "YOU WON!" : "BETTER LUCK NEXT TIME.";
  $("#resultAmount").textContent = `KSh ${Number(amount).toLocaleString("en-KE")}`;
  overlay.classList.add("show"); overlay.setAttribute("aria-hidden","false");
  status(win ? "Winning result revealed." : "Round completed.");
  if (!muted) playTone(win);
}
$("#closeResult").addEventListener("click", () => {
  overlay.classList.remove("show"); overlay.setAttribute("aria-hidden","true");
  // A new round requires a new payment.
  roundId = null; paymentId = null; selected = false; busy = false;
  boxes.forEach(b => { b.disabled = true; b.classList.remove("unlocked","selected"); b.querySelector(".box-lock").textContent="LOCKED"; });
  payButton.disabled = false;
  status("Round complete. Enter a new stake to play again.");
});
muteButton.addEventListener("click", () => {
  muted = !muted; muteButton.textContent = muted ? "♫" : "🔊";
});
function playTone(win) {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = "sine"; osc.frequency.value = win ? 740 : 220;
    gain.gain.setValueAtTime(.08,audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+.35);
    osc.connect(gain); gain.connect(audioCtx.destination); osc.start(); osc.stop(audioCtx.currentTime+.36);
  } catch {}
}
if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(()=>{}));
