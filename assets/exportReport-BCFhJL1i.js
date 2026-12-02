function a(t){const n=t==null?"":String(t);return/[",\n\r]/.test(n)?`"${n.replace(/"/g,'""')}"`:n}function u(t,n){const e=[];for(const c of n){e.push(a(c.title)),e.push(c.headers.map(a).join(","));for(const i of c.rows)e.push(i.map(a).join(","));e.push("")}const p="\uFEFF",l=new Blob([p+e.join(`
`)],{type:"text/csv;charset=utf-8"}),r=URL.createObjectURL(l),o=document.createElement("a");o.href=r,o.download=`${t}.csv`,o.rel="noopener",document.body.appendChild(o),o.click(),o.remove(),URL.revokeObjectURL(r)}function h(t,n,e){const p=window.open("","_blank","noopener,noreferrer,width=900,height=700");if(!p)return;const l=n.map(r=>{const o=r.headers.map(i=>`<th style="text-align:left;padding:6px 8px;border-bottom:1px solid #ccc">${s(i)}</th>`).join(""),c=r.rows.map(i=>`<tr>${i.map(d=>`<td style="padding:6px 8px;border-bottom:1px solid #eee">${s(d==null?"":String(d))}</td>`).join("")}</tr>`).join("");return`<h2 style="font:700 16px system-ui;margin:24px 0 8px">${s(r.title)}</h2>
        <table style="width:100%;border-collapse:collapse;font:13px system-ui">${`<thead><tr>${o}</tr></thead><tbody>${c}</tbody>`}</table>`}).join("");p.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"/><title>${s(t)}</title></head>
    <body style="margin:24px;color:#1e1e1e">
      <h1 style="font:800 22px system-ui;margin:0 0 8px">${s(t)}</h1>
      ${e?`<p style="color:#635a52;font:13px system-ui">${s(e)}</p>`:""}
      ${l}
      <script>window.onload=function(){setTimeout(function(){window.print()},250)}<\/script>
    </body></html>`),p.document.close()}function s(t){return t.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}export{u as downloadReportCsv,h as openReportPdfPrint};
//# sourceMappingURL=exportReport-BCFhJL1i.js.map
