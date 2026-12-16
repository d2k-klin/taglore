import type { ReleaseNotes } from "./schema.js";

const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

function entry(r: ReleaseNotes) {
  const title = r.title === "Release " + r.version ? r.version : r.title;
  const items = (["breaking", "highlights", "improvements", "fixes"] as const).map(key =>
    r[key].length ? `<h3>${key}</h3><ul>${r[key].map(item =>
      `<li><strong>${escape(item.title)}</strong> ${escape(item.description)}</li>`).join("")}</ul>` : "").join("");
  return `<h2>${escape(title)}</h2><p>${escape(r.summary)}</p>${items}`;
}

export function renderPortal(product: string, releases: ReleaseNotes[], latest: ReleaseNotes | null, names: string[]) {
  const current = releases[0]!;
  const downloads = [
    ["evidence.json", "Evidence index"], ["sbom.cdx.json", "Software bill of materials"],
    ["sbom-image.cdx.json", "Container SBOM"], ["security.json", "Security report"], ["vdr.cdx.json", "Vulnerability report"],
  ] as const;
  const links = downloads.filter(([name]) => name === "evidence.json" || names.includes(name))
    .map(([name, label]) => `<a href="./${name}" download>${label} <span aria-hidden="true">↓</span></a>`).join("");
  const rows = releases.map((r, i) => `<article>
    <div><time>${escape(r.date.slice(0, 10))}</time><div class="version">${escape(r.version)}</div></div>
    <section>${i === 0 ? '<small>Current release</small>' : ""}${entry(r)}</section></article>`).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(product)} · Changelog</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#172e29;background:#fbfcfa;font:16px/1.55 system-ui,sans-serif;overflow-wrap:anywhere}
header{background:#113d35;color:white}main,nav,.hero,footer{max-width:1160px;margin:auto;padding-inline:5%}
nav,.hero,a{display:flex;align-items:center;justify-content:space-between;gap:20px}
nav{padding-block:26px;font-size:20px;font-weight:720}nav b:before{content:"";display:inline-block;width:15px;height:15px;border:3px solid #94efca;transform:rotate(45deg);border-radius:50% 50% 50% 2px;margin-right:14px}
button,input{font:inherit;border:1px solid #ccd9d4;border-radius:8px;padding:10px 16px}
button{background:#a4f3cd;color:#10352e;cursor:pointer;font-size:14px;font-weight:650;border:0}
button:hover{background:#cdfbe6}.hero{padding-block:34px 52px}h1,h2,h3,p{margin:0}
h1{font-size:clamp(42px,6vw,74px);line-height:1.04;letter-spacing:-.06em}input{width:min(310px,100%);background:#fff;color:#123b32}
main{display:grid;grid-template-columns:minmax(0,1fr) 260px;gap:7%;padding-block:54px}
article{display:grid;grid-template-columns:114px minmax(0,1fr);gap:22px;margin-bottom:36px;border-bottom:1px solid #dce5df;padding-bottom:36px}
[hidden],.jump{display:none}time,.version,small{font:600 13px/1.6 ui-monospace,monospace}
time{color:#586c65}.version{margin-top:5px;color:#17654d}small{color:#167451;text-transform:uppercase;letter-spacing:.08em}
h2{font-size:28px;letter-spacing:-.035em;line-height:1.22;margin:6px 0 12px}p,li{color:#475951}strong{font-weight:550;color:#233c34}
h3{margin-top:20px;font-size:16px;text-transform:capitalize}ul{padding-left:20px;margin-block:7px}li{margin:6px 0}li::marker{color:#26946d}
aside{border-top:3px solid #227052;padding-top:16px}aside h2{font-size:21px}aside p{font-size:14px;margin-bottom:16px}
a{color:#165b46;text-decoration:none;padding:13px 0;border-bottom:1px solid #dce5df;font-size:15px;font-weight:550}
a:hover{text-decoration:underline}a span{font-size:18px}footer{color:#586c65;padding-bottom:30px;font-size:14px}
dialog{max-width:min(500px,92vw);border:0;border-radius:14px;padding:32px;color:inherit}dialog::backdrop{background:#0b211da8}form{margin-top:26px}
@media(max-width:780px){.jump{display:block;color:#a4f3cd;border:0;padding:0}main{grid-template-columns:1fr;gap:28px;padding-block:32px}.hero{align-items:flex-start;flex-direction:column;padding-block:20px 34px}
input{width:100%}article{grid-template-columns:1fr;gap:10px}time{margin-right:14px}.version{display:inline}nav{font-size:17px}button{padding:10px}}
@media(prefers-reduced-motion:no-preference){button{transition:background .18s}dialog[open]{animation:appear .18s ease-out}@keyframes appear{from{opacity:0;transform:translateY(8px)}}}
</style></head>
<body><header><nav><b>${escape(product)}</b>${latest ? '<button id="preview">What’s new ↗</button>' : ""}</nav>
<div class="hero"><h1>Changelog</h1><input type="search" aria-label="Search releases" placeholder="Search releases"><a class="jump" href="#evidence">Release evidence ↓</a></div></header>
<main><div>${rows}<p id="empty" role="status" hidden>No matching releases. Try a version or keyword.</p></div>
<aside id="evidence"><h2>Release evidence</h2><p>Downloads for ${escape(current.version)}</p>${links}</aside></main>
<footer>Published with Taglore</footer>
${latest ? `<dialog aria-label="What’s new"><small>What’s new · ${escape(latest.version)}</small>${entry(latest)}<form method="dialog"><button>Close</button></form></dialog>` : ""}
<script>
document.querySelector('#preview')?.addEventListener('click',()=>document.querySelector('dialog').showModal());
document.querySelector('input').addEventListener('input',event=>{
  const q=event.target.value.trim().toLowerCase();
  let count=0;
  for(const row of document.querySelectorAll('article')){
    row.hidden=!row.textContent.toLowerCase().includes(q);
    if(!row.hidden)count++;
  }
  document.querySelector('#empty').hidden=count>0;
});
</script></body></html>\n`;
}
