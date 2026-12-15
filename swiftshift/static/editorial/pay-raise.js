(() => {
  const el = (id) => document.getElementById(id),
    val = (id) => el(id).value.trim(),
    percent = () => val("mode") === "percent";
  const number = (id) => {
    const s = val(id)
      .replace(/^\$/, "")
      .replace(id === "next" && percent() ? /%$/ : /$/, "");
    return /^-?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)$/.test(s)
      ? Number(s.replaceAll(",", ""))
      : NaN;
  };
  const fmt = (n, d = 2) =>
      n.toLocaleString("en-US", { maximumFractionDigits: d }),
    cash = (n) =>
      n.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
      }),
    cents = (n) =>
      n.toLocaleString("en-US", { style: "currency", currency: "USD" }),
    sign = (n) => (n > 0 ? "+" : "");
  let announce;
  function update() {
    clearTimeout(announce);
    announce = setTimeout(() => {
      el("readout").textContent = el("live").innerText.replace(/\n+/g, " ");
    }, 650);
    const a = number("old"),
      x = number("next"),
      h = number("hours"),
      k = number("future"),
      b = percent() ? a * (1 + x / 100) : x,
      out = el("live");
    if (!(a >= 1 && a <= 1e9 && b >= 1 && b <= 1e9)) {
      out.textContent =
        "Enter amounts that give both jobs a salary between $1 and $1 billion.";
      return;
    }
    if (!(h >= 0.01 && k >= 0.01 && h <= 168 && k <= 168)) {
      out.textContent =
        "Enter weekly hours above zero and up to 168 for each job.";
      return;
    }
    const diff = Math.round((b - a) * 100) / 100,
      pct = (diff / a) * 100,
      match = (a * k) / h,
      gap = Math.round((match - b) * 100) / 100;
    out.innerHTML =
      '<div class="delta">' +
      sign(diff) +
      cash(diff) +
      " a year (" +
      sign(pct) +
      fmt(pct) +
      "%)</div><div>" +
      cash(Math.round(b * 100) / 100) +
      " new salary · " +
      sign(diff) +
      cents(diff / 26) +
      " every two weeks</div>" +
      '<div class="rates"><div>Current hourly pay<b>' +
      cents(a / 52 / h) +
      "</b></div><div>New hourly pay<b>" +
      cents(b / 52 / k) +
      "</b></div></div>" +
      "<div>At the new salary, your hourly rate breaks even at <b>" +
      fmt((b / a) * h) +
      " hours a week</b>.</div><div>At " +
      fmt(k) +
      " hours a week, you’d need <b>" +
      cash(Math.round(match * 100) / 100) +
      "</b> to match your current rate." +
      (gap > 0
        ? " That’s <b>" + cash(gap) + " more</b> than the offer."
        : gap < 0
          ? " The offer is " + cash(-gap) + " above that."
          : " The offer matches it.") +
      "</div>";
  }
  let entries = ["66000", "10"];
  function display() {
    el("what").textContent = percent() ? "Raise (%)" : "New salary ($)";
    el("next").value = entries[+percent()];
    update();
  }
  el("mode").onchange = () => {
    const a = number("old"),
      v = Number(val("next").replaceAll(",", "").replace(/[$%]/g, ""));
    if (a > 0 && val("next") && Number.isFinite(v))
      entries[+percent()] = String(
        percent()
          ? Number(((v / a - 1) * 100).toFixed(8))
          : Number((a * (1 + v / 100)).toFixed(2)),
      );
    display();
  };
  for (let id of ["old", "next", "hours", "future"])
    el(id).oninput = () => {
      entries[+percent()] = val("next");
      update();
    };
  el("reset").onclick = () => {
    entries = ["66000", "10"];
    el("mode").value = "salary";
    el("old").value = 60000;
    el("hours").value = 40;
    el("future").value = 45;
    display();
  };
  el("raise").hidden = false;
  display();
})();
