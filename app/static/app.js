"use strict";
const $ = (s) => document.querySelector(s);
const view = $("#view"),
  dialog = $("#dialog");
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const icon = (name) =>
  `<i aria-hidden="true" style="--icon:url(/static/assets/icons/${name}.svg)"></i>`;
const box = (name, cls = "") =>
  `<span class="ibox ${cls}">${icon(name)}</span>`;
const types = {
  Streetlight: "lightbulb",
  Waste: "trash-2",
  Road: "construction",
  Water: "droplets",
};
const services = {
  "Street lighting": "lightbulb",
  Sanitation: "trash-2",
  "Road maintenance": "construction",
  "Water supply": "droplets",
};
const states = {
  Open: "open",
  "In progress": "progress",
  Escalated: "escalated",
  "Awaiting review": "review",
  Reopened: "reopened",
  Verified: "verified",
};
const pill = (status) =>
  `<span class="pill ${states[status]}"><b></b>${status}</span>`;
const pct = (part, whole) =>
  whole ? Math.round((part / whole) * 100) + "%" : "—";
const ago = (sec) =>
  sec < 60
    ? Math.max(0, Math.floor(sec)) + "s"
    : (sec >= 3600 ? Math.floor(sec / 3600) + "h " : "") +
      Math.floor((sec % 3600) / 60) +
      "m";
const wrap = (title, sub, cta = "") =>
  `<div class="hgroup"><div><h1>${title}</h1><p>${sub}</p></div><div class="row">${cta}</div></div>`;
const link = (page, label, symbol, cls = "primary") =>
  `<a href="#${page}" class="btn ${cls}">${icon(symbol)}${label}</a>`;
const note = (symbol, text, cls = "open") =>
  `<div class="notice ${cls}">${icon(symbol)}<div>${text}</div></div>`;
const proof = (key, value) =>
  `<div class="proofline"><span class="muted">${key}</span><strong>${value}</strong></div>`;
const btn = (action, label, symbol, cls = "") =>
  `<button type="button" class="${cls}" data-action="${action}">${symbol ? icon(symbol) : ""}${label}</button>`;
const modalHead = (title) =>
  `<div class="line"><h2>${title}</h2><button class="close" aria-label="Close" data-action="close">${icon("x")}</button></div>`;
const actions = (...items) => `<div class="actions">${items.join("")}</div>`;
const feedback = '<div class="error" role="alert"></div>';
let desk,
  board,
  current,
  role,
  page,
  selected = 0,
  category = "Streetlight",
  hindi = false,
  busy = false,
  loaded,
  routeNumber = 0,
  timer;
function toast(text) {
  clearTimeout(timer);
  $("#toast").textContent = text;
  timer = setTimeout(() => ($("#toast").textContent = ""), 3200);
}
function modal(html) {
  dialog.innerHTML = html;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
async function api(path, payload) {
  const r = await fetch(
    "/api/" + path,
    payload === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
  );
  const data = await r.json();
  if (!r.ok)
    throw Error(
      typeof data.detail === "string"
        ? data.detail
        : "Check the form fields and try again.",
    );
  return data;
}
function nav() {
  $("nav").innerHTML = [
    ["public", "chart-column-big", "Public pulse"],
    ["citizen", "user-round", "Citizen desk"],
    ["officer", "briefcase-business", "Officer desk"],
  ]
    .map(
      ([id, s, label]) =>
        `<a href="#${id}" ${id === role ? 'class="on" aria-current="page"' : ""}>${icon(s)}${label}</a>`,
    )
    .join("");
}
function timeline(c, publicView = false) {
  const symbols = {
    filed: "file-text",
    assigned: "route",
    handoff: "wrench",
    demo: "clock",
    escalated: "bell",
    evidence: "file-check-2",
    rejected: "rotate-ccw",
    verified: "check",
  };
  return `<div class="timeline">${c.events
    .slice()
    .reverse()
    .map((e) => {
      const tone =
        {
          verified: "green",
          escalated: "red",
          rejected: "red",
          evidence: "blue",
          handoff: "blue",
          assigned: "green",
        }[e.kind] || "";
      return `<div class="times">${box(symbols[e.kind], tone)}<p><strong>${esc(e.label)}</strong><small>${esc(e.actor)}</small></p><small>+${ago(publicView ? e.seconds : e.at - c.start)}</small></div>`;
    })
    .join("")}</div>`;
}
function stat(iconName, tone, title, value, sub) {
  return `<article class="card stat">${box(iconName, tone)}<div class="muted">${title}</div><div class="big">${value}</div><small>${sub}</small></article>`;
}
function audit(c, showBreach = false) {
  return `<button class="audit" data-case="${c.id}"><span>${c.id}<small>${showBreach ? (c.missed ? '<span class="risk">Missed deadline</span>' : "No recorded breach") : c.department}</small></span>${pill(c.status)}${icon("chevron-right")}</button>`;
}
function renderBoard() {
  const rows = board.cases,
    groups = board.departments;
  const sum = (k) => groups.reduce((n, d) => n + d[k], 0);
  const count = groups.filter((d) => d.chronic).length;
  view.innerHTML =
    wrap(
      "Public pulse",
      "See who missed a deadline and which repairs citizens confirmed.",
      btn("checks", "Test results", "flask-conical") +
        link("new", "File a complaint", "plus"),
    ) +
    `<section class="stats">
    ${stat("inbox", "blue", "Complaints", rows.length, "Across " + groups.length + " departments")}
    ${stat("clock-alert", "red", "Missed SLA", sum("missed"), pct(sum("missed"), rows.length) + " of all cases")}
    ${stat("badge-check", "teal", "Citizen verified", pct(sum("verified"), sum("requests")), sum("verified") + " of " + sum("requests") + " requests")}
    ${stat("rotate-ccw", "", "Closures rejected", sum("rejected"), "Returned for rework")}
  </section>
  <div class="split">
    <section class="card">
      <div class="cardhead"><div class="line"><h2>Department performance</h2><span class="pill ${count ? "red" : "teal"}">${icon(count ? "triangle-alert" : "check")}${count} flagged</span></div><p>Select a department to inspect its cases.</p></div>
      <div class="chartrow"><span>Department</span><span>Missed SLA</span><span>Verified</span></div>
      ${groups
        .map(
          (d, i) => `<button class="chartrow" data-dept="${i}">
        <span class="row">${box(services[d.department], d.chronic ? "red" : "")}<span class="dept">${d.department}<br><small class="${d.chronic ? "risk" : "muted"}">${d.chronic ? "Chronic delay" : d.total + " cases"}</small></span></span>
        <span class="score ${d.chronic ? "risk" : ""}"><span class="track"><div class="${d.chronic ? "hot" : ""}" style="width:${pct(d.missed, d.total)}"></div></span>${pct(d.missed, d.total)}</span>
        <span>${pct(d.verified, d.requests)}<br><small class="muted">${d.verified} of ${d.requests}</small></span>${icon("chevron-right")}</button>`,
        )
        .join("")}
      <div class="footnote muted">${icon("info")} &nbsp;Flagged at 5+ cases, 3+ missed deadlines and a miss rate of at least 40%.</div>
    </section>
    <section class="card">
      <div class="cardhead"><div class="line"><h2>Public case log</h2>${btn("all", "View all", "arrow-right", "link")}</div><p>Open a case to see its hand-offs.</p></div>
      ${rows
        .slice(0, 4)
        .map((c) => audit(c))
        .join("")}
      <div class="footnote muted">${icon("shield-check")} &nbsp;Locations, notes and evidence stay private.</div>
    </section>
  </div>`;
}
function caseLog(rows, showBreach = false) {
  $("#list").innerHTML =
    rows.map((c) => audit(c, showBreach)).join("") ||
    '<div class="zero">No matching cases.</div>';
}
function department(idx) {
  const d = board.departments[idx],
    rows = d
      ? board.cases.filter((r) => r.department === d.department)
      : board.cases;
  modal(
    modalHead(d ? d.department : "Public case log") +
      `<div class="topgap">${
        d
          ? note(
              d.chronic ? "triangle-alert" : "chart-column",
              `<strong>${d.chronic ? "Chronic delay" : "Below the flag threshold"}</strong><br>${d.missed} of ${d.total} cases missed a deadline (${pct(d.missed, d.total)}).`,
              d.chronic ? "red" : "teal",
            ) +
            proof("Verified requests", d.verified + " of " + d.requests) +
            proof("Returned for rework", d.rejected)
          : '<input id="search" placeholder="Search by case ID or department" aria-label="Search cases">'
      }</div><div class="topgap" id="list"></div>`,
  );
  caseLog(rows, Boolean(d));
  if (d) {
    $("#list").insertAdjacentHTML(
      "beforebegin",
      '<div class="row topgap">' +
        btn("missed", "Only missed deadlines", "clock-alert", "small") +
        btn("export", "Export CSV", "download", "small") +
        "</div>",
    );
    let missed = false;
    $("[data-action=missed]").onclick = (e) => {
      missed = !missed;
      e.currentTarget.classList.toggle("selected", missed);
      e.currentTarget.setAttribute("aria-pressed", missed);
      caseLog(
        rows.filter((c) => !missed || c.missed),
        true,
      );
    };
    $("[data-action=export]").onclick = () => {
      const csv = [
        "case_id,department,status,missed_sla,requests,rejections",
        ...rows
          .filter((c) => !missed || c.missed)
          .map((c) =>
            [
              c.id,
              c.department,
              c.status,
              c.missed,
              c.requests,
              c.rejected,
            ].join(","),
          ),
      ].join("\r\n");
      const a = document.createElement("a");
      a.download = d.department.replaceAll(" ", "-") + ".csv";
      a.href = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8" }),
      );
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
  }
  if ($("#search"))
    $("#search").oninput = (e) =>
      caseLog(
        rows.filter((r) =>
          (r.id + " " + r.department)
            .toLowerCase()
            .includes(e.target.value.toLowerCase().trim()),
        ),
      );
}
function publicDetail(id) {
  const c = board.cases.find((x) => x.id === id);
  modal(
    modalHead(id + " · Public record") +
      `<div class="line topgap"><strong>${c.department}</strong>${pill(c.status)}</div><div class="topgap">${note("eye-off", "Only process events and elapsed times are shown here.", "blue")}</div>
    <div class="line topgap"><h3>Case history</h3><small>Time since filing</small></div>${timeline(c, true)}`,
  );
}
async function checks() {
  const res = await fetch("/static/evaluation.json", { cache: "no-store" });
  if (!res.ok)
    throw Error("Run python evaluate.py to generate the evaluation report.");
  const metrics = await res.json();
  modal(
    modalHead("Workflow test results") +
      `<p class="muted topgap">A saved run against the local API using controlled, synthetic cases.</p>` +
      metrics
        .map(
          (m) =>
            `<section class="evidence"><div class="line"><h3>${esc(m.label)}</h3><span class="pill ${m.passed === m.total ? "teal" : "red"}">${m.passed} / ${m.total} passed</span></div><p class="muted">${esc(m.detail)}</p></section>`,
        )
        .join("") +
      '<div class="topgap">' +
      note(
        "info",
        "Run <strong>python evaluate.py</strong> to reproduce. These checks measure the workflow, not whether a physical repair took place.",
      ) +
      "</div>",
  );
}
const txt = (en, hi) => (hindi ? hi : en);
function form() {
  const translated = {
    Streetlight: "स्ट्रीट लाइट",
    Waste: "कचरा",
    Road: "सड़क",
    Water: "पानी",
  };
  const [dept, , hours] = desk.services[category];
  const example = {
    Streetlight: "L-17",
    Waste: "B-22",
    Road: "R-10",
    Water: "P-04",
  }[category];
  const step = (ic, title, body) =>
    `<div class="step">${box(ic)}<div><h4>${title}</h4><p>${body}</p></div></div>`;
  view.innerHTML =
    wrap(
      txt("File a complaint", "शिकायत दर्ज करें"),
      txt(
        "Give the field crew a specific place to check.",
        "कर्मचारियों को सही जगह बताएं।",
      ),
      btn("language", txt("हिन्दी", "English"), "languages") +
        (desk.cases.length
          ? link("citizen", "My cases", "clipboard-list", "")
          : ""),
    ) +
    `<div class="split"><form class="card pad" id="filing" lang="${hindi ? "hi" : "en"}">
    <h3>${txt("What needs attention?", "समस्या का प्रकार चुनें")}</h3>
    <div class="selection topgap">${Object.keys(types)
      .map(
        (k) =>
          `<button type="button" data-type="${k}" aria-pressed="${k === category}" class="${k === category ? "selected" : ""}">${icon(types[k])}${txt(k, translated[k])}</button>`,
      )
      .join("")}</div>
    <div class="duo">
    <div><label for="ward">${txt("Ward", "वार्ड")}</label><select id="ward" name="ward">${[1, 2, 3, 4].map((n) => `<option value="Ward ${n}">${txt("Ward", "वार्ड")} ${n}</option>`).join("")}</select></div>
    <div><label for="asset">${txt("Asset or site ID", "स्थान का कोड")}</label><input id="asset" name="asset" maxlength="12" placeholder="${txt("Example", "उदाहरण")} · ${example}" required autocomplete="off"></div></div>
    <label for="desc">${txt("Describe the problem", "समस्या का विवरण")}</label>
    <textarea id="desc" name="description" rows="3" maxlength="500" minlength="10" required placeholder="${txt("What happened and where?", "क्या हुआ और कहाँ?")}"></textarea>
    <small class="block topgap">${txt("Use fictional details only. Leave out names, phone numbers and addresses.", "केवल काल्पनिक जानकारी भरें। नाम, फोन नंबर और पता न लिखें।")}</small>
    <div id="related"></div>${feedback}
    ${actions('<button class="primary" id="submit">' + icon("send") + txt("Submit complaint", "शिकायत भेजें") + "</button>")}
  </form><aside class="card pad"><div class="eyebrow">${icon("route")}${txt("Routing preview", "शिकायत की प्रक्रिया")}</div>
    <h2>${txt(dept, { Streetlight: "पथ प्रकाश विभाग", Waste: "सफाई विभाग", Water: "जल आपूर्ति", Road: "सड़क रखरखाव" }[category])}</h2>
    ${step("timer", txt(hours + "-hour service deadline", hours + " घंटे की समय सीमा"), txt("The clock starts as soon as you file. Hand-offs keep the same deadline.", "समय शिकायत दर्ज करते ही शुरू होता है। विभाग बदलने से समय नहीं बढ़ता।"))}
    ${step("bell", txt("Automatic escalation", "स्वचालित कार्रवाई"), txt("If the deadline passes, the duty supervisor takes ownership.", "समय सीमा बीतने पर जिम्मेदारी पर्यवेक्षक को मिलेगी।"))}
    ${step("shield-check", txt("You decide when it closes", "आपकी पुष्टि ज़रूरी है"), txt("Check the work order and return incomplete work to the crew.", "काम की जाँच करें और अधूरा होने पर शिकायत दोबारा खोलें।"))}
    ${note("lock-keyhole", txt("Your description and site ID stay out of the public log.", "समस्या का विवरण और स्थान का कोड सार्वजनिक नहीं होंगे।"), "teal")}
    </aside></div>`;
  $("#filing").oninput = nearby;
}
function keepForm() {
  const old = new FormData($("#filing"));
  form();
  for (const [k, v] of old) $("#filing").elements[k].value = v;
  nearby();
}
function nearby() {
  const f = $("#filing").elements;
  const found = desk.cases.find(
    (c) =>
      c.asset === f.asset.value.trim().toUpperCase() &&
      c.ward === f.ward.value &&
      c.category === category &&
      c.status !== "Verified",
  );
  $("#related").innerHTML = found
    ? `<div class="topgap">${note("files", `<a href="#citizen/${found.id}"><strong>${found.id} ↗</strong> · ${txt("You already have a case at this site. Review it before filing again.", "इस जगह की शिकायत पहले से है।")}</a>`, "blue")}</div>`
    : "";
}
function remaining() {
  const c = current;
  const delta = Math.ceil(
    c.due - (desk.now + c.offset + (Date.now() - loaded) / 1000),
  );
  if (c.status === "Verified") return "Verified";
  if (c.status === "Awaiting review") return "In review";
  if (delta <= 0) return "Overdue";
  return [Math.floor(delta / 3600), Math.floor((delta % 3600) / 60), delta % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}
function caseInfo(c) {
  const late = c.status === "Escalated",
    done = c.status === "Verified",
    wait = c.status === "Awaiting review";
  return `<section class="card pad">
    <div class="line"><div class="titles">${box(types[c.category], "blue")}<div><h2>${c.category} · ${esc(c.asset)}</h2><p>${c.ward} &nbsp; / &nbsp; ${c.department}</p></div></div>${pill(c.status)}</div>
    <p class="report">${esc(c.description)}</p>
    <div class="caseclock ${late ? "late" : ""}">
      <div><div class="cap">${done ? "Outcome" : wait ? "Repair submitted" : late ? "SLA breached" : c.hours + "h SLA remaining"}</div><div class="clock" id="clock">${remaining()}</div></div>
      <div><div class="cap">Current owner</div><strong>${c.owner}</strong></div>
      ${icon(done ? "badge-check" : late ? "clock-alert" : "timer")}
    </div>
    ${c.notices.length ? `<div class="line topgap"><small>${c.notices.length} recorded breach${c.notices.length > 1 ? "es" : ""}</small>${btn("notice", "Escalation notice", "file-text", "link")}</div>` : ""}
    <hr><div class="line"><h3>Case history</h3><small>Time since filing</small></div>
    ${timeline(c)}
  </section>`;
}
function receipt(c, a) {
  return `<section class="evidence">
    <div class="line"><div class="compact">${icon("clipboard-check")}<strong>${esc(a.order)}</strong></div><span class="pill ${a.mismatch ? "red" : "teal"}">${icon(a.mismatch ? "triangle-alert" : "check")}${a.mismatch ? "Site mismatch" : "Site matches"}</span></div>
    ${proof("Reported site", esc(c.asset))}${proof("Serviced site", esc(a.asset))}
    <p>${esc(a.note)}</p>
    ${a.photo ? `<img src="${a.photo}" alt="Officer’s service attachment">` : ""}
    ${a.reason ? `<p class="red"><strong>Returned</strong> · ${esc(a.reason)}</p>` : ""}
    ${a.decision === "Verified" ? '<p class="green">Confirmed by the citizen</p>' : ""}
  </section>`;
}
function history(c, n = 1) {
  const earlier = c.attempts.slice(0, c.attempts.length - n).reverse();
  return earlier.length
    ? `<details><summary>Earlier requests (${earlier.length})</summary>${earlier.map((a) => receipt(c, a)).join("")}</details>`
    : "";
}
function citizen(c) {
  const a = c.attempts.at(-1);
  if (c.status === "Verified")
    return `<div class="eyebrow">${icon("badge-check")} Citizen verified</div><h2>Repair confirmed</h2><p class="muted topgap">This case is closed. Previous requests remain in the case history.</p>${receipt(c, a)}${history(c)}${actions(link("public/" + c.id, "See public record", "chart-column"), btn("download", "Save receipt", "download"))}`;
  if (c.status === "Awaiting review")
    return `<div class="line"><h2>Check the repair</h2><span class="pill open">Attempt ${c.attempts.length}</span></div>
    ${receipt(c, a)}
    <div class="topgap">${a.mismatch ? note("triangle-alert", "The work order names a different site. Return it for correction.", "red") : note("info", "A matching site ID does not prove the work is complete. Confirm only after checking.", "blue")}</div>
    ${feedback}<div id="decision">${actions(btn("return", "Reject & reopen", "rotate-ccw", "danger"), `<button class="primary" data-action="confirm" ${a.mismatch ? "disabled" : ""}>${icon("check")}Confirm repair</button>`)}</div>
    ${history(c)}`;
  return `<div class="eyebrow">${icon("shield-check")} Citizen desk</div><h2>${c.status === "Reopened" ? "Sent back for repair" : c.status === "Escalated" ? "Supervisor notified" : c.status === "Open" ? "Complaint registered" : "Crew assigned"}</h2>
    <p class="muted topgap">${c.status === "Reopened" ? "The case stays open. A new service window has started." : c.status === "Escalated" ? "A deadline was missed. The escalation notice is available in your case history." : "Your service clock is running. You can review the work order when the crew responds."}</p>
    ${c.status === "Reopened" ? receipt(c, a) + history(c) : proof("Case reference", c.id) + proof("Assigned department", c.department) + proof("Service deadline", c.hours + " hours")}
    <hr>${note("shield-check", "Only your confirmation can close this case.", "teal")}
    ${actions(link("officer/" + c.id, "Open officer desk", "briefcase-business"), btn("download", "Save receipt", "download"))}`;
}
function officer(c) {
  const a = c.attempts.at(-1);
  if (["Open", "Reopened"].includes(c.status))
    return `<div class="eyebrow">${icon("route")} Assignment</div><h2>${c.cycle === 1 ? "Send to field crew" : "Arrange another visit"}</h2>
    ${a ? `<div class="topgap">${note("rotate-ccw", "<strong>Citizen feedback</strong><br>" + esc(a.reason), "red")}</div>` : ""}
    ${proof("From", c.owner)}${proof("To", c.crew)}${proof("Service window", c.hours + " hours")}
    <div class="topgap">${note("timer", "The original deadline stays in place when the case changes hands.", "blue")}</div>
    ${feedback}${actions(btn("dispatch", "Assign to " + c.crew, "arrow-right", "primary"))}${history(c, 0)}`;
  if (["Awaiting review", "Verified"].includes(c.status))
    return `<h2>${c.status === "Verified" ? "Verified by citizen" : "Waiting for citizen review"}</h2>
    ${receipt(c, a)}${history(c)}${actions(link("citizen/" + c.id, "Open citizen desk", "user-round"))}`;
  return `<div class="line"><h2>Submit repair evidence</h2>${btn("sample", a ? "Sample · correct site" : "Sample · wrong site", "clipboard-list", "small")}</div>
    <p class="muted topgap">A work order starts a citizen review.</p>
    ${a ? `<div class="topgap">${note("rotate-ccw", esc(a.reason), "red")}</div>` : ""}
    <form id="work" novalidate>
    <div class="duo"><div><label for="order">Work order ID</label><input id="order" maxlength="11" placeholder="WO-1024" autocomplete="off"></div>
    <div><label for="site">Serviced site ID</label><input id="site" maxlength="12" placeholder="L-17" autocomplete="off"></div></div>
    <label for="note">Work performed</label>
    <textarea id="note" rows="2" maxlength="500" placeholder="Describe what the crew fixed."></textarea>
    ${desk.hosted ? '<small class="block topgap">This public demo accepts fictional work orders only. Photos are disabled.</small>' : '<details><summary>Attach a photo (optional)</summary><label for="photo">JPEG or PNG · Up to 2 MB</label><input type="file" accept="image/png,image/jpeg" id="photo"></details>'}
    ${feedback}
    ${actions('<button class="primary" id="send">' + icon("send") + "Request verification</button>")}</form>
    ${history(c, 0)}
    ${c.status === "In progress" ? '<hr><div class="line"><span class="compact muted sm">' + icon("clock") + " Demo clock</span>" + btn("advance", "Move past deadline", "arrow-right", "small") + "</div>" : ""}`;
}
function renderDesk() {
  if (!desk.cases.length) {
    if (role === "citizen") {
      form();
      return;
    }
    view.innerHTML =
      wrap("Officer desk", "Your demo workspace") +
      `<div class="card zero">${box("inbox", "blue")}<h2>No complaints yet</h2><p class="muted topgap">File a synthetic complaint to see a case here.</p>${link("new", "File a complaint", "plus")}</div>`;
    return;
  }
  const c = current;
  const pick =
    desk.cases.length > 1
      ? `<select id="pick" class="headselect" aria-label="Switch case">${desk.cases.map((a) => `<option ${a.id === c.id ? "selected" : ""} value="${a.id}">${a.id} · ${a.status}</option>`).join("")}</select>`
      : "";
  view.innerHTML =
    wrap(
      (role === "citizen" ? "My complaint" : "Officer desk") + " · " + c.id,
      "Service cycle " +
        c.cycle +
        (c.offset
          ? " &nbsp; / &nbsp; Demo clock advanced"
          : " &nbsp; / &nbsp; Demo workspace"),
      pick +
        (role === "citizen"
          ? link("new", "New complaint", "plus", "")
          : link("citizen/" + c.id, "Citizen view", "user-round", "")),
    ) +
    `<div class="formsplit">${caseInfo(c)}<section class="card pad">${role === "citizen" ? citizen(c) : officer(c)}</section></div>`;
  if ($("#pick"))
    $("#pick").onchange = (e) => (location.hash = role + "/" + e.target.value);
}
async function render() {
  const order = ++routeNumber;
  const [path, id] = location.hash.slice(1).split("/");
  page = ["new", "citizen", "officer"].includes(path) ? path : "public";
  role = page === "new" ? "citizen" : page;
  nav();
  dialog.close();
  try {
    if (role === "public") {
      const data = await api("public");
      if (order !== routeNumber) return;
      board = data;
      renderBoard();
      if (id && board.cases.some((c) => c.id === id)) publicDetail(id);
    } else {
      const data = await api("desk");
      if (order !== routeNumber) return;
      loaded = Date.now();
      desk = data;
      current =
        desk.cases.find((c) => c.id === (id || selected)) || desk.cases[0];
      selected = current?.id;
      page === "new" ? form() : renderDesk();
    }
    scrollTo(0, 0);
  } catch (e) {
    view.innerHTML =
      '<div class="card zero topgap">' +
      esc(e.message) +
      "<br><br>" +
      btn("refresh", "Retry", "rotate-ccw") +
      "</div>";
  }
}
function notice() {
  modal(
    modalHead("Escalation notice") +
      current.notices
        .slice()
        .reverse()
        .map(
          (n) =>
            `<section class="evidence"><div class="line"><h3>${n.ref}</h3><span class="pill red">SLA breached</span></div>
    ${proof("Case reference", current.id)}${proof("Department", n.department)}${proof("Previous owner", n.previous)}${proof("Escalated to", "Duty supervisor")}${proof("Deadline after filing", ago(n.due - current.start))}${proof("Issued after filing", ago(n.at - current.start))}
    <hr><p>Review the delay, arrange the repair and send a work order to the citizen for verification.</p></section>`,
        )
        .join("") +
      `<p class="muted topgap sm">Generated by the SLA monitor. This demo records notices and sends no external messages.</p>${actions(btn("print", "Print notice", "file-text", "primary"))}`,
  );
}
function download() {
  const c = current,
    lines = [
      "NagarPulse | Synthetic case receipt",
      c.id + " | " + c.status,
      c.department + " | " + c.ward + " | " + c.asset,
      c.description,
      "",
      ...c.events.map(
        (e) => "+" + ago(e.at - c.start) + "  " + e.actor + " · " + e.label,
      ),
      "",
      ...c.attempts.map((a) =>
        [
          a.order,
          a.asset,
          a.note,
          a.decision || "Pending",
          a.reason || "",
        ].join(" | "),
      ),
    ];
  const a = document.createElement("a");
  a.download = c.id + ".txt";
  a.href = URL.createObjectURL(
    new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function showError(err) {
  const msg = $(".error");
  if (msg) {
    msg.textContent = err.message;
    if (err.message.includes("Refresh"))
      msg.insertAdjacentHTML(
        "beforeend",
        btn("refresh", "Refresh case", "rotate-ccw", "small topgap"),
      );
    msg.scrollIntoView({ block: "nearest" });
  } else toast(err.message);
}
async function mutate(action, data = {}) {
  if (busy) return;
  busy = true;
  try {
    const create = action === "file";
    const updated = await api(
      create ? "cases" : "cases/" + current.id + "/" + action,
      create ? data : { revision: current.revision, ...data },
    );
    selected = updated.id;
    const hash = "#" + (create ? "citizen" : role) + "/" + selected;
    if (location.hash === hash) await render();
    else location.hash = hash;
  } catch (err) {
    showError(err);
  } finally {
    busy = false;
  }
}
function sample() {
  const n = current.attempts.length;
  const other = current.asset.replace(
    /\d+$/,
    (num) => (Number(num) + 1) % 1000000,
  );
  $("#site").value = n ? current.asset : other;
  $("#order").value = "WO-" + (8301 + n);
  $("#note").value = {
    Streetlight: "Replaced the lamp and tested the light after dark.",
    Waste: "Cleared the bins and swept the collection site.",
    Road: "Filled the pothole and checked the road surface.",
    Water: "Replaced the leaking joint and checked the flow.",
  }[current.category];
  $(".error").textContent = "";
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.type) {
    category = d.type;
    keepForm();
    return;
  }
  if (d.dept !== undefined) {
    department(+d.dept);
    return;
  }
  if (d.case) {
    publicDetail(d.case);
    return;
  }
  const handlers = {
    close: () => dialog.close(),
    print: () => window.print(),
    language: () => {
      hindi = !hindi;
      keepForm();
    },
    all: () => department(-1),
    checks: () => checks().catch(showError),
    notice,
    download,
    refresh: render,
    dispatch: () => mutate("dispatch"),
    advance: () => mutate("advance"),
    sample,
    return: () => {
      $("#decision").innerHTML =
        `<form id="reject"><label for="reason">Why is this still unresolved?</label><textarea id="reason" rows="2" required minlength="8" maxlength="400"></textarea>${actions(btn("cancel", "Cancel", ""), '<button id="reopen" class="danger">' + icon("rotate-ccw") + "Reopen case</button>")}</form>`;
      $("#reason").focus();
    },
    cancel: renderDesk,
    confirm: () =>
      modal(
        modalHead("Confirm this repair?") +
          `<p class="topgap">I checked ${esc(current.asset)} and the problem has been fixed. This will close ${current.id}.</p>${actions(btn("close", "Go back", ""), btn("verify", "Yes, close case", "check", "primary"))}`,
      ),
    verify: () => {
      dialog.close();
      mutate("review", { accept: true });
    },
  };
  if (Object.hasOwn(handlers, d.action)) handlers[d.action]();
});
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      dialog.close();
  }
});
function readPhoto(file) {
  if (!file) return null;
  if (file.size > 2e6) throw Error("Choose an image under 2 MB.");
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(Error("Could not read attachment."));
    r.readAsDataURL(file);
  });
}
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    if (e.target.id === "filing") {
      const item = Object.fromEntries(new FormData(e.target));
      item.asset = item.asset.trim().toUpperCase();
      if (!/^[A-Z]{1,5}-\d{1,6}$/.test(item.asset))
        throw Error(
          txt(
            "Use a site code such as L-17 or R-10.",
            "कोड L-17 या R-10 जैसा होना चाहिए।",
          ),
        );
      await mutate("file", { ...item, category });
    } else if (e.target.id === "work") {
      const data = {
        order: $("#order").value.toUpperCase(),
        asset: $("#site").value.toUpperCase(),
        note: $("#note").value,
      };
      data.image = await readPhoto($("#photo")?.files[0]);
      await mutate("evidence", data);
    } else if (e.target.id === "reject") {
      await mutate("review", { accept: false, reason: $("#reason").value });
    }
  } catch (err) {
    showError(err);
  }
});
window.addEventListener("hashchange", render);
window.addEventListener("focus", () => {
  if (role === "public" && !dialog.open) render();
});
setInterval(async () => {
  if ($("#clock") && current) {
    $("#clock").textContent = remaining();
    if (remaining() === "Overdue" && current.status !== "Escalated" && !busy) {
      try {
        const data = await api("desk"),
          fresh = data.cases.find((c) => c.id === current.id);
        if (
          fresh?.status === "Escalated" &&
          !busy &&
          fresh.id === current?.id &&
          $("#clock")
        ) {
          const savedPhoto = $("#photo")?.files;
          const saved = ["order", "site", "note"].map((k) => $("#" + k)?.value);
          current = fresh;
          desk = data;
          loaded = Date.now();
          renderDesk();
          ["order", "site", "note"].forEach((k, i) => {
            if (saved[i] && $("#" + k)) $("#" + k).value = saved[i];
          });
          if (savedPhoto?.length && $("#photo")) $("#photo").files = savedPhoto;
          toast("Deadline passed. Escalation notice generated.");
        }
      } catch {}
    }
  }
}, 1000);
setInterval(async () => {
  if (role === "public" && !dialog.open && !document.hidden) {
    try {
      const next = await api("public");
      if (
        role === "public" &&
        !dialog.open &&
        JSON.stringify(next) !== JSON.stringify(board)
      ) {
        board = next;
        renderBoard();
      }
    } catch {}
  }
}, 10000);
render();
