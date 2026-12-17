/* Nácar — lógica del sitio. Los datos se leen de config.js (window.CLINIC). */
(() => {
  const C = window.CLINIC;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };

  /* ---------- Idioma ---------- */
  const EN = {
    nav_t: "Treatments", nav_f: "Payments", nav_r: "Results", nav_i: "International", nav_c: "Contact", nav_faq: "FAQ",
    cta_val: "Free assessment", cta_val2: "Get my free assessment", cta_sim: "Estimate my payment",
    h1: "Your new smile starts with three photos on WhatsApp",
    hero_p: "Send your photos, get a treatment plan with an exact price from home, and pay in monthly installments that fit your budget.",
    tr1b: "Licensed practice", tr2: "Monthly installments, with or without a down payment", tr3b: "ES · EN", tr3: "Care for patients from abroad",
    chip1: "3 photos · plan in 24 h", chip2: "per month, resin smile design",
    t_h: "Clear prices, before you sit in the chair", t_p: "Reference ranges per treatment. You get the exact price in writing at your assessment.",
    sample_prices: "Sample prices in the template: edit them in a single file.",
    q_h: "Not sure which treatment you need?", q_p: "Answer three questions and we will point you in the right direction. It does not replace an assessment.",
    q1: "1. What would you like to change?", q2: "2. Are you in pain right now?", q3: "3. How fast do you want results?", q_btn: "See my recommendation",
    ba_h: "Slide to see the difference", ba_p: "This is what a smile design looks like: even color, aligned edges and natural proportions.",
    ba_s: "Sample illustration. Replace it with real patient photos, with written consent.", before: "Before", after: "After", ba_lbl: "Compare before and after",
    f_h: "Estimate your monthly payment in 10 seconds", f_p: "Pick a treatment, adjust the amount and the term. If it works for you, send it to us on WhatsApp.",
    s_t: "Treatment", s_a: "Treatment cost", s_d: "Down payment", s_m: "Term", s_o: "Your reference monthly payment",
    s_btn: "Send this estimate on WhatsApp", s_legal: "Reference estimate. Subject to credit approval and clinical assessment.",
    v_h: "Free virtual assessment, step by step", v_p: "We guide you so your photos are actually useful. At the end, WhatsApp opens with your message ready.",
    v1: "Reason", v2: "Photos", v3: "Your details", v1h: "What would you like to improve?", v2h: "Take these three photos in daylight",
    v2n: "Photos are not uploaded to this page: they stay on your phone so you can attach them in the WhatsApp chat.",
    v3h: "Who should we write to?", f_name: "Name", f_city: "City or country", f_note: "Anything we should know (optional)",
    f_ok: "I authorize the processing of my data under the", f_ok2: "privacy policy", back: "Back", next: "Next", send: "Open WhatsApp with my message",
    i_h: "Live outside Colombia? Your treatment, organized end to end",
    i_p: "You know the plan and the price before buying your ticket. Appointments run on consecutive days and follow-up continues on WhatsApp.",
    ref_h: "Reference prices", e_h: "Who will treat you", e_p: "Professionals with visible license numbers and a licensed practice. No surprises.",
    r_h: "What patients say", e_s: "Sample team and reviews: replace them with real ones (reviews copied from Google with permission).",
    faq_h: "Frequently asked questions", c_h: "Come and meet us", c_map: "Get directions", c_tel: "Phone", c_mail: "Email", c_hours: "Opening hours",
    ft_priv: "Privacy policy", ft_note: "The information on this page does not replace a dental assessment.", m_call: "Call", m_val: "Assessment"
  };
  const ES = {};
  $$("[data-i]").forEach(el => { ES[el.dataset.i] = el.textContent; });
  let lang = store.get("lang") === "en" ? "en" : "es";
  const t = k => (lang === "en" ? EN[k] : ES[k]) || ES[k] || k;
  const L = (o, k) => (lang === "en" && o[k + "_en"]) ? o[k + "_en"] : o[k];

  /* ---------- Formatos ---------- */
  let currency = "COP";
  const fCOP = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
  const fUSD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const money = (cop, cur = "COP") => cur === "USD" ? fUSD.format(Math.round(cop / C.usdRate / 10) * 10) : fCOP.format(cop);
  const wa = text => `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(text)}`;
  const quota = (P, n, i) => i ? P * i / (1 - Math.pow(1 + i, -n)) : P / n;

  /* ---------- Iconos ---------- */
  const IC = {
    spark: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14q4 4 8 0M9 9h.01M15 9h.01"/>',
    gem: '<path d="M6 3h12l3 6-9 12L3 9z"/><path d="M3 9h18M12 21L8 9l4-6 4 6z"/>',
    brace: '<rect x="3" y="8" width="18" height="8" rx="3"/><path d="M3 12h18M8 8v8M16 8v8"/>',
    clear: '<path d="M4 9c0-3 3-5 8-5s8 2 8 5-3 9-8 9-8-6-8-9z"/><path d="M8 9h8"/>',
    screw: '<path d="M8 3h8l-1 5H9zM10 8v12l2 2 2-2V8M10 12h4M10 16h4"/>',
    drop: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>'
  };
  const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k] || IC.spark}</svg>`;

  /* ---------- Datos fijos de la clínica ---------- */
  function fillClinic() {
    $$("[data-c]").forEach(el => {
      const k = el.dataset.c;
      if (k === "city-line") el.textContent = lang === "en" ? `Cosmetic dentistry in ${C.city}` : `Odontología estética en ${C.city}`;
      else if (C[k] != null) el.textContent = k === "emergencyText" && lang === "en" ? "Dental pain emergencies: message us on WhatsApp and we will prioritize you the same day." : C[k];
    });
    const tel = "tel:" + C.phone.replace(/[^\d+]/g, "");
    $("#cTel").href = tel; $("#cTel").textContent = C.phone; $("#mTel").href = tel;
    $("#cMail").href = "mailto:" + C.email; $("#cMail").textContent = C.email;
    $("#cMap").href = C.mapsUrl;
    const hello = lang === "en" ? `Hi ${C.name}, I'd like information about a treatment.` : `Hola ${C.name}, quiero información sobre un tratamiento.`;
    $("#cWa").href = wa(hello); $("#waFloat").href = wa(hello);
    $("#year").textContent = new Date().getFullYear();
  }

  /* ---------- Abierto ahora ---------- */
  const DAYS = { es: ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"], en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] };
  function nowInTZ() {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: C.timezone, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date()).map(x => [x.type, x.value]));
    return { day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday), min: (+p.hour % 24) * 60 + +p.minute };
  }
  const toMin = s => { const [h, m] = s.split(":"); return +h * 60 + +m; };
  function status() {
    const n = nowInTZ();
    const open = (C.hours[n.day] || []).find(([a, b]) => n.min >= toMin(a) && n.min < toMin(b));
    $("#dot").classList.toggle("open", !!open);
    if (open) { $("#status").textContent = (lang === "en" ? "Open until " : "Abierto hasta las ") + open[1]; return; }
    for (let d = 0; d < 8; d++) {
      const day = (n.day + d) % 7;
      const next = (C.hours[day] || []).find(([a]) => d > 0 || toMin(a) > n.min);
      if (next) {
        const when = d === 0 ? (lang === "en" ? "today" : "hoy") : d === 1 ? (lang === "en" ? "tomorrow" : "mañana") : DAYS[lang][day].toLowerCase();
        $("#status").textContent = (lang === "en" ? `Closed · opens ${when} ${next[0]}` : `Cerrado · abre ${when} ${next[0]}`);
        return;
      }
    }
    $("#status").textContent = lang === "en" ? "Closed" : "Cerrado";
  }
  function hoursTable() {
    const today = nowInTZ().day;
    $("#hoursT").innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => {
      const h = C.hours[d] || [];
      const txt = h.length ? h.map(r => r.join(" – ")).join(", ") : (lang === "en" ? "Closed" : "Cerrado");
      return `<tr class="${d === today ? "today" : ""}"><td>${DAYS[lang][d]}</td><td>${esc(txt)}</td></tr>`;
    }).join("");
  }

  /* ---------- Tratamientos ---------- */
  function cards() {
    $("#cards").innerHTML = C.treatments.map(x => `
      <article class="card reveal">
        <div class="ico">${icon(x.icon)}</div>
        <h3>${esc(L(x, "name"))}</h3>
        <p>${esc(L(x, "desc"))}</p>
        <div class="price"><small>${lang === "en" ? "From" : "Desde"}</small>${money(x.min)}</div>
        <div class="meta">${esc(x.sessions)} · ${lang === "en" ? "or" : "o"} ${money(quota(x.min, C.financing.defaultMonths, C.financing.monthlyRate))}/${lang === "en" ? "mo" : "mes"}</div>
        <button type="button" data-sim="${esc(x.id)}">${lang === "en" ? "Simulate payments →" : "Simular cuotas →"}</button>
      </article>`).join("");
    observe();
  }

  /* ---------- Test ---------- */
  const Q1 = [
    { v: "color", es: "El color", en: "The color" },
    { v: "forma", es: "Forma o desgaste", en: "Shape or wear" },
    { v: "torcidos", es: "Dientes torcidos", en: "Crooked teeth" },
    { v: "falta", es: "Me falta un diente", en: "A missing tooth" },
    { v: "revision", es: "Solo una revisión", en: "Just a check-up" }
  ];
  const Q2 = [{ v: "si", es: "Sí", en: "Yes" }, { v: "no", es: "No", en: "No" }];
  const Q3 = [{ v: "rapido", es: "Lo antes posible", en: "As soon as possible" }, { v: "calma", es: "Prefiero lo más duradero", en: "I prefer the most durable" }];
  const radios = (list, name) => list.map(o => `<label><input type="radio" name="${name}" value="${o.v}"><span>${esc(o[lang])}</span></label>`).join("");
  function quizRender() {
    $("#q1").innerHTML = radios(Q1, "q1"); $("#q2").innerHTML = radios(Q2, "q2"); $("#q3").innerHTML = radios(Q3, "q3");
    $("#wMotive").innerHTML = radios(Q1, "motive");
  }
  function recommend(q1, q2, q3) {
    if (q2 === "si") return "endodoncia";
    return { color: "blanqueamiento", forma: q3 === "calma" ? "carillas" : "resina", torcidos: q3 === "rapido" ? "alineadores" : "ortodoncia", falta: "implante", revision: "limpieza" }[q1] || "limpieza";
  }
  $("#quiz").addEventListener("submit", e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const r = $("#qResult");
    if (!f.get("q1")) { r.hidden = false; r.innerHTML = `<p>${lang === "en" ? "Choose at least what you would like to change." : "Elige al menos qué te gustaría cambiar."}</p>`; return; }
    const tr = C.treatments.find(x => x.id === recommend(f.get("q1"), f.get("q2"), f.get("q3")));
    const urgent = f.get("q2") === "si";
    r.hidden = false;
    r.innerHTML = `<h3>${esc(L(tr, "name"))}</h3><p>${esc(L(tr, "desc"))} ${urgent ? (lang === "en" ? "Since you are in pain, we recommend seeing you first." : "Como tienes dolor, te recomendamos atenderte primero.") : ""}</p>
      <p><b>${lang === "en" ? "From" : "Desde"} ${money(tr.min)}</b></p>
      <a class="btn btn-main" target="_blank" rel="noopener" href="${wa((lang === "en" ? "Hi, the quiz recommended " : "Hola, el test me recomendó ") + L(tr, "name") + (urgent ? (lang === "en" ? ". I am in pain right now." : ". Tengo dolor en este momento.") : "."))}">${lang === "en" ? "Ask on WhatsApp" : "Consultar por WhatsApp"}</a>`;
    r.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  /* ---------- Antes / después (ilustración) ---------- */
  function teeth(after) {
    const w = [22, 27, 31, 38, 38, 31, 27, 22];
    let x = 84, up = "", low = "";
    const col = after ? ["#fbfbf7"] : ["#e6d39b", "#ecdcaa", "#dcc78a", "#efe1b4"];
    w.forEach((ww, i) => {
      const bottom = after ? 160 : 156 + [3, -6, 4, 8, -2, 5, -4, 2][i];
      const rot = after ? 0 : [-3, 4, -2, -5, 6, 3, -4, 2][i];
      const gap = !after && i === 4 ? 6 : 0;
      up += `<rect x="${x + 1 + gap}" y="70" width="${ww - 2}" height="${bottom - 70}" rx="8" fill="${col[i % col.length]}" stroke="#c9b9a0" stroke-width="1" transform="rotate(${rot} ${x + ww / 2} 120)"/>`;
      x += ww;
    });
    x = 104;
    [20, 24, 28, 28, 24, 20].concat([24, 24]).slice(0, 8).forEach((ww, i) => {
      low += `<rect x="${x + 1}" y="${after ? 166 : 168 + (i % 3) * 2}" width="${ww - 2}" height="70" rx="7" fill="${col[(i + 1) % col.length]}" stroke="#c9b9a0" stroke-width="1"/>`;
      x += ww;
    });
    return `<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="400" height="300" fill="${after ? "#f6dfd8" : "#f0d4cb"}"/>
      <defs><clipPath id="m${after ? 1 : 0}"><path d="M70 150Q200 78 330 150Q200 238 70 150Z"/></clipPath></defs>
      <path d="M36 150Q200 36 364 150Q200 280 36 150Z" fill="#c76b6b"/>
      <path d="M70 150Q200 78 330 150Q200 238 70 150Z" fill="#4a1824"/>
      <g clip-path="url(#m${after ? 1 : 0})">${low}${up}<ellipse cx="200" cy="215" rx="70" ry="22" fill="#d9707e"/></g>
      ${after ? '<path d="M150 98l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="#fff" opacity=".9"/>' : ""}
    </svg>`;
  }
  $("#baBefore").innerHTML = teeth(false);
  $("#baAfter").innerHTML = teeth(true);
  const baSet = v => { $("#baAfter").style.clipPath = `inset(0 0 0 ${v}%)`; $("#baLine").style.left = v + "%"; };
  $("#baRange").addEventListener("input", e => baSet(e.target.value));

  /* ---------- Simulador ---------- */
  const F = C.financing;
  let months = F.defaultMonths, simReady = false;
  const sT = $("#sTreat"), sA = $("#sAmount"), sD = $("#sDown");
  function simOptions() {
    const cur = sT.value;
    sT.innerHTML = C.treatments.map(x => `<option value="${esc(x.id)}">${esc(L(x, "name"))}</option>`).join("");
    sT.value = cur || "resina";
    $("#sMonths").innerHTML = F.months.map(m => `<button type="button" role="radio" aria-checked="${m === months}" data-m="${m}">${m} ${lang === "en" ? "mo" : "m"}</button>`).join("");
    $("#finNote").textContent = (F.monthlyRate ? (lang === "en" ? `Reference rate: ${(F.monthlyRate * 100).toFixed(1)}% monthly. ` : `Tasa de referencia: ${(F.monthlyRate * 100).toFixed(1).replace(".", ",")} % mensual. `) : (lang === "en" ? "No interest. " : "Sin intereses. ")) + (lang === "en" ? "Financing through partners or directly with the clinic." : F.partner + ".");
  }
  function setTreat(id, keepAmount) {
    const x = C.treatments.find(t => t.id === id) || C.treatments[0];
    sT.value = x.id; sA.min = x.min; sA.max = x.max;
    if (!keepAmount) sA.value = Math.round((x.min + (x.max - x.min) * 0.3) / 50000) * 50000;
    calc();
  }
  function calc() {
    const x = C.treatments.find(t => t.id === sT.value);
    const amount = +sA.value, down = Math.round(amount * +sD.value / 100), fin = amount - down;
    const q = quota(fin, months, F.monthlyRate);
    $("#oAmount").textContent = money(amount);
    $("#oDown").textContent = `${sD.value} % · ${money(down)}`;
    $("#oQuota").textContent = money(q) + (lang === "en" ? "/mo" : "/mes");
    $("#oDetail").textContent = lang === "en" ? `${months} payments · financed amount ${money(fin)}` : `${months} cuotas · valor financiado ${money(fin)}`;
    $$("#sMonths button").forEach(b => b.setAttribute("aria-checked", +b.dataset.m === months));
    const msg = lang === "en"
      ? `Hi ${C.name}, I simulated ${L(x, "name")}: cost ${money(amount)}, down payment ${money(down)}, ${months} payments of about ${money(q)}. I'd like to schedule an assessment.`
      : `Hola ${C.name}, simulé ${L(x, "name")}: valor ${money(amount)}, cuota inicial ${money(down)}, ${months} cuotas de aprox. ${money(q)}. Quiero agendar mi valoración.`;
    $("#simWa").href = wa(msg);
  }
  sT.addEventListener("change", () => setTreat(sT.value));
  sA.addEventListener("input", calc); sD.addEventListener("input", calc);
  $("#sMonths").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { months = +b.dataset.m; calc(); } });
  $("#sMonths").addEventListener("keydown", e => {
    if (!["ArrowRight", "ArrowLeft"].includes(e.key)) return;
    const i = F.months.indexOf(months) + (e.key === "ArrowRight" ? 1 : -1);
    if (i >= 0 && i < F.months.length) { months = F.months[i]; calc(); $(`#sMonths [data-m="${months}"]`).focus(); }
  });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-sim]");
    if (b) { setTreat(b.dataset.sim); $("#financiacion").scrollIntoView({ behavior: "smooth" }); }
  });
  function heroQuota() {
    const r = C.treatments.find(x => x.id === "resina") || C.treatments[0];
    $("#fromQuota").textContent = (lang === "en" ? "Up to " : "Hasta ") + Math.max(...F.months) + (lang === "en" ? " payments" : " cuotas");
    $("#chipQuota").textContent = money(quota(r.min, F.defaultMonths, F.monthlyRate));
  }

  /* ---------- Valoración virtual ---------- */
  const SHOTS = [
    { es: ["Sonrisa de frente", "Sonríe amplio mirando a la cámara, a la altura de la boca."], en: ["Front smile", "Smile wide facing the camera, at mouth level."], d: "M20 50q40 30 80 0" },
    { es: ["De perfil", "Gira la cabeza de lado y sonríe mostrando los dientes."], en: ["Side view", "Turn your head sideways and smile showing your teeth."], d: "M40 30q30 10 40 30q-20 20-40 10" },
    { es: ["Boca abierta", "Abre la boca para que se vean las muelas de arriba."], en: ["Open mouth", "Open your mouth so the upper molars are visible."], d: "M25 45q35-30 70 0q-35 30-70 0z" }
  ];
  function shotsRender() {
    $("#shots").innerHTML = SHOTS.map((s, i) => `<div class="shot">
      <div class="pic" id="pic${i}"><svg viewBox="0 0 120 90" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"><path d="${s.d}"/></svg></div>
      <b>${i + 1}. ${esc(s[lang][0])}</b><p>${esc(s[lang][1])}</p>
      <label class="visually-hidden" for="f${i}">${esc(s[lang][0])}</label>
      <input type="file" id="f${i}" accept="image/*" data-pic="${i}">
    </div>`).join("");
  }
  $("#shots").addEventListener("change", e => {
    const f = e.target.files && e.target.files[0];
    if (f) $("#pic" + e.target.dataset.pic).innerHTML = `<img alt="" src="${URL.createObjectURL(f)}">`;
  });
  let step = 0;
  function showStep() {
    $$(".step").forEach(s => { s.hidden = +s.dataset.step !== step; });
    $$("#stepsNav li").forEach((li, i) => li.classList.toggle("on", i <= step));
    $("#wBack").hidden = step === 0;
    $("#wNext").hidden = step === 2;
    $("#wSend").hidden = step !== 2;
    $("#wErr").hidden = true;
  }
  function wizMsg() {
    const motive = (Q1.find(o => o.v === (($("input[name=motive]:checked") || {}).value)) || {})[lang] || "—";
    const name = $("#wName").value.trim(), city = $("#wCity").value.trim(), note = $("#wNote").value.trim();
    return lang === "en"
      ? `Hi ${C.name}, I'm ${name}${city ? " from " + city : ""}. I'd like a free virtual assessment. I want to improve: ${motive}.${note ? " Note: " + note : ""} I'm attaching my 3 photos.`
      : `Hola ${C.name}, soy ${name}${city ? " de " + city : ""}. Quiero mi valoración virtual gratis. Me gustaría mejorar: ${motive}.${note ? " Nota: " + note : ""} Te adjunto mis 3 fotos.`;
  }
  $("#wNext").addEventListener("click", () => {
    if (step === 0 && !$("input[name=motive]:checked")) { const box = $("#wErr"); $(".step[data-step='0']").append(box); box.hidden = false; box.textContent = lang === "en" ? "Choose an option to continue." : "Elige una opción para continuar."; return; }
    step = Math.min(2, step + 1); showStep();
    $(`.step[data-step="${step}"] h3`).setAttribute("tabindex", "-1"); $(`.step[data-step="${step}"] h3`).focus();
  });
  $("#wBack").addEventListener("click", () => { step = Math.max(0, step - 1); showStep(); });
  $("#wSend").addEventListener("click", e => {
    const err = [];
    if (!$("#wName").value.trim()) err.push(lang === "en" ? "your name" : "tu nombre");
    if (!$("#wOk").checked) err.push(lang === "en" ? "the data authorization" : "la autorización de datos");
    if (err.length) {
      e.preventDefault();
      const box = $("#wErr"); $(".step[data-step='2']").append(box);
      box.hidden = false; box.textContent = (lang === "en" ? "Please complete: " : "Falta completar: ") + err.join(lang === "en" ? " and " : " y ") + ".";
      (!$("#wName").value.trim() ? $("#wName") : $("#wOk")).focus();
      return;
    }
    $("#wSend").href = wa(wizMsg());
  });
  ["input", "change"].forEach(ev => $("#wiz").addEventListener(ev, () => { $("#wSend").href = wa(wizMsg()); }));

  /* ---------- Pacientes internacionales ---------- */
  const TRIP = {
    es: [["Antes de viajar", "Tu plan por escrito", "Envías fotos por WhatsApp y recibes plan, precio y número de días."], ["Día 1", "Valoración presencial", "Radiografías, confirmación del plan y primer paso."], ["Días 2 a 5", "Tratamiento", "Citas en días seguidos para que no pierdas tiempo."], ["Día 6", "Control final", "Revisión, ajustes y recomendaciones de cuidado."], ["En casa", "Seguimiento", "Resolvemos dudas por WhatsApp y te recordamos tus controles."]],
    en: [["Before you travel", "Your plan in writing", "Send photos on WhatsApp and get the plan, price and number of days."], ["Day 1", "In-person assessment", "X-rays, plan confirmation and first step."], ["Days 2 to 5", "Treatment", "Appointments on consecutive days so you don't waste time."], ["Day 6", "Final check", "Review, adjustments and aftercare advice."], ["At home", "Follow-up", "We answer questions on WhatsApp and remind you of check-ups."]]
  };
  function tripRender() {
    $("#trip").innerHTML = TRIP[lang].map(s => `<li class="reveal"><b>${esc(s[0])}</b><h3>${esc(s[1])}</h3><p>${esc(s[2])}</p></li>`).join("");
    $("#ref").innerHTML = C.treatments.map(x => `<div><span>${esc(L(x, "name"))}</span><b>${lang === "en" ? "from" : "desde"} ${money(x.min, currency)}</b></div>`).join("");
    $("#rateNote").textContent = currency === "USD"
      ? (lang === "en" ? `Approximate conversion at ${fCOP.format(C.usdRate)} per USD. Final payment in COP. ${C.airportMinutes} min from the airport.` : `Conversión aproximada a ${fCOP.format(C.usdRate)} por dólar. El pago final se hace en pesos. A ${C.airportMinutes} min del aeropuerto.`)
      : (lang === "en" ? `Prices in Colombian pesos. ${C.airportMinutes} min from the airport.` : `Precios en pesos colombianos. A ${C.airportMinutes} min del aeropuerto.`);
    observe();
  }
  ["COP", "USD"].forEach(c => $("#cur" + c).addEventListener("click", () => {
    currency = c;
    $("#curCOP").setAttribute("aria-pressed", c === "COP"); $("#curUSD").setAttribute("aria-pressed", c === "USD");
    tripRender();
  }));

  /* ---------- Equipo, reseñas y FAQ ---------- */
  function people() {
    $("#team").innerHTML = C.team.map(p => `<div class="doc reveal"><div class="av" aria-hidden="true">${esc(p.initials)}</div><div><b>${esc(p.name)}</b><p>${esc(p.role)}</p><p>${esc(p.card)}</p></div></div>`).join("");
    $("#reviews").innerHTML = [1, 2, 3].map(() => `<figure class="rev reveal"><div class="stars" aria-label="5 de 5">★★★★★</div><p>${lang === "en" ? "A real Google review from one of your patients goes here, copied with their permission." : "Aquí va una reseña real de Google de uno de tus pacientes, copiada con su permiso."}</p><figcaption><b>${lang === "en" ? "Patient name" : "Nombre del paciente"}</b></figcaption></figure>`).join("");
    $("#faqs").innerHTML = C.faqs.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("");
    observe();
  }

  /* ---------- Aparición suave ---------- */
  const io = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { threshold: 0.12 }) : null;
  function observe() { $$(".reveal:not(.in)").forEach(el => io ? io.observe(el) : el.classList.add("in")); }

  /* ---------- Menú móvil ---------- */
  $("#menuBtn").addEventListener("click", () => {
    const open = $("#nav").classList.toggle("open");
    $("#menuBtn").setAttribute("aria-expanded", open);
  });
  $("#nav").addEventListener("click", e => { if (e.target.closest("a")) { $("#nav").classList.remove("open"); $("#menuBtn").setAttribute("aria-expanded", false); } });

  /* ---------- Render general ---------- */
  function render() {
    document.documentElement.lang = lang;
    $$("[data-i]").forEach(el => { el.textContent = t(el.dataset.i); });
    $("#lang").textContent = lang === "en" ? "ES" : "EN";
    $("#lang").setAttribute("aria-label", lang === "en" ? "ES, español" : "EN, English"); $("#lang").lang = lang === "en" ? "es" : "en";
    fillClinic(); status(); hoursTable(); cards(); quizRender(); shotsRender(); showStep();
    simOptions(); setTreat(sT.value || "resina", simReady); simReady = true; heroQuota(); tripRender(); people();
  }
  $("#lang").addEventListener("click", () => { lang = lang === "en" ? "es" : "en"; store.set("lang", lang); render(); });

  render();
  setInterval(status, 60000);
})();
