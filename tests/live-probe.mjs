// EasyLaw live probe — checks the deployed site answers and serves the app.
// Run: node tests/live-probe.mjs [url]
const BASE = process.argv[2] || "https://easylaw.vercel.app";
let pass = 0, fail = 0;
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name} ${extra}`); }
}
async function get(path) {
  const res = await fetch(BASE + path, { redirect: "follow" });
  return { status: res.status, text: await res.text() };
}
const home = await get("/");
check("home returns 200", home.status === 200, `got ${home.status}`);
for (const needle of ["EasyLaw", "Demo prototype", "easylaw-v1", "view-today", "module-nav", "search-box"]) {
  check(`home contains "${needle}"`, home.text.includes(needle));
}
for (const f of ["/rules.js", "/finance.js", "/permissions.js", "/seed.js", "/store.js", "/i18n.js", "/app.js", "/styles.css"]) {
  const r = await get(f);
  check(`${f} returns 200 (${r.text.length} bytes)`, r.status === 200 && r.text.length > 500, `got ${r.status}`);
}
const seed = (await get("/seed.js")).text;
check("seed.js served contains the storage key marker", seed.includes("easylaw-v1") || (await get("/store.js")).text.includes("easylaw-v1"));
check("seed.js served contains Singh v. Maple Developments", seed.includes("Singh v. Maple Developments"));
check("seed.js served contains the reconciled firm billed figure", seed.includes("14500") || seed.includes("14,500"));
const appJs = (await get("/app.js")).text;
check("app.js served contains Today greeting", appJs.includes("greetingMorning") && appJs.includes("greetingEvening"));
check("app.js served contains Today tabs", appJs.includes("priorities") && appJs.includes("yourTasks") && appJs.includes("notifications"));
check("app.js served contains the DocketCA link", appJs.includes("https://docketca.vercel.app"));
check("app.js served contains the Legal Help link", appJs.includes("https://legal-help-app.vercel.app"));
check("app.js served contains Clio-order nav", appJs.includes('"today"') && appJs.includes('"manage"'));
const rules = (await get("/rules.js")).text;
check("rules.js served contains Rule 3.01", rules.includes("3.01"));
const i18n = (await get("/i18n.js")).text;
check("i18n.js served contains FR strings", i18n.includes("Aujourd'hui") && i18n.includes("Tableau"));
// Connected apps must be live.
for (const url of ["https://docketca.vercel.app", "https://legal-help-app.vercel.app"]) {
  try {
    const r = await fetch(url, { redirect: "follow" });
    check(`${url} returns 200`, r.status === 200, `got ${r.status}`);
  } catch (e) {
    check(`${url} returns 200`, false, String(e).slice(0, 120));
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
