const endpoint = "https://xusixfgqtozuagzkxsme.supabase.co/functions/v1/offer-notes-confirmation";
const request = (details) => fetch(endpoint, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Offer-Notes": "1" },
  body: JSON.stringify(details),
  credentials: "omit",
  signal: AbortSignal.timeout(18000),
});
const form = document.querySelector("#offer-notes");
const status = document.querySelector("#status");

if (form) {
  const submit = form.querySelector("button");
  const challenge = document.createElement("script");
  let widget;
  let proof = "";
  let sending = false;
  const clearProof = () => { proof = ""; submit.disabled = true; };
  challenge.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  challenge.onload = () => {
    widget = window.turnstile.render("#challenge", {
      sitekey: "0x4AAAAAAG03hfPDSR0FI1OY",
      action: "swiftshift_offer_notes",
      size: "flexible",
      callback(token) { proof = token; submit.disabled = sending; },
      "expired-callback": clearProof,
      "error-callback"() {
        clearProof();
        status.textContent = "The security check couldn’t load. Refresh or try again shortly.";
      },
    });
  };
  challenge.onerror = () => { status.textContent = "The security check couldn’t load. Try refreshing the page."; };
  document.head.append(challenge);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!proof || sending || !form.reportValidity()) return;
    sending = true;
    submit.disabled = true;
    const fields = new FormData(form);
    status.textContent = "Checking your request…";
    try {
      const result = await request({ action: "request", email: fields.get("email"), consent: fields.get("consent") === "on", challenge: proof });
      if (result.status === 429) {
        status.textContent = "We’ve reached the confirmation limit for now. Please try again later.";
        return;
      }
      if (result.status !== 202) throw new Error("unavailable");
      form.reset();
      status.textContent = "If this address can join and a confirmation is due, check your inbox for a message from Ian at SwiftShift.";
    } catch {
      status.textContent = "We couldn’t complete the request. Please check your email address and try again.";
    } finally {
      sending = false;
      clearProof();
      if (widget !== undefined) window.turnstile.reset(widget);
    }
  });
} else {
  const match = /^#(confirm|block)\/([a-f0-9]{64})$/.exec(location.hash);
  const apply = document.querySelector("#apply");
  if (match && !location.search && window.top === window && apply) {
    const [, action, token] = match;
    const blocking = action === "block";
    document.querySelector("#heading").textContent = blocking ? "Stop Offer Notes." : "Ready to join?";
    document.querySelector("#description").textContent = blocking
      ? "Block future Offer Notes requests for this address and cancel any subscription. Your SwiftShift account and sign-in emails stay available."
      : "Confirm five SwiftShift emails on pay, hours and commuting over seven days once the series launches, then at most one a month. Unsubscribe anytime.";
    apply.textContent = blocking ? "Block future requests" : "Confirm my subscription";
    apply.hidden = false;
    apply.addEventListener("click", async () => {
      apply.disabled = true;
      status.textContent = "Updating your request…";
      try {
        const result = await request({ action, token });
        if (!result.ok) throw new Error("unavailable");
        const { complete } = await result.json();
        status.textContent = !complete
          ? "This link is used or expired. You can return to Offer Notes to make a new request if needed."
          : blocking ? "Offer Notes requests are blocked for this address."
          : "You’re confirmed. Your first email will arrive when the series launches.";
        apply.hidden = true;
        history.replaceState(null, "", location.pathname);
      } catch {
        status.textContent = "We couldn’t update your request. Please try again.";
        apply.disabled = false;
      }
    });
  }
}
