/*
 * Lusso Vita - 3D kat planları (daire-tipleri.html, villalar.html).
 *
 * Sayfa içi plan:  <div class="lvp yok" data-plan="1+1"><img ...yedek 2D plan...></div>
 *   Ekrana yaklaşınca yüklenir, parmakla/fareyle döner; "3D" düğmesi tam ekran pencereyi açar.
 *   Tarayıcı 3D açamıyorsa .yok sınıfı kalır ve 2D görsel görünür.
 *   LVPlan.sec(kutu, '2+1 K1') planı değiştirir.
 * Tam ekran pencere: üstte Daireler / Kat Planları / Villa, altında o grubun planları.
 *   Kapanınca kutuya 'lvp-kapandi' olayı gider (detail.plan = son bakılan plan).
 *
 * Modeller assets/3d/ altında; "3D Daire Modelleri/kaynak/web/site_paketi.mjs" üretir.
 */
(function () {
    const GRUP = [
        { ad: 'Daireler', plan: [['1+1', '1+1', '1-plus-1'], ['2+1 K1', '2+1 K1', '2-plus-1-k1'], ['2+1 K2', '2+1 K2', '2-plus-1-k2'], ['2+1 K3', '2+1 K3', '2-plus-1-k3'], ['2+1 B1', '2+1 B1', '2-plus-1-b1'], ['2+1 B2', '2+1 B2', '2-plus-1-b2']] },
        { ad: 'Kat Planları', plan: [['zemin-6', 'Zemin–6. Kat', 'kat-5-daire'], ['6-8', '6.–8. Kat', 'kat-3-daire']] },
        { ad: 'Villa', plan: [['bodrum', 'Bodrum', 'villa-bodrum'], ['zemin', 'Zemin Kat', 'villa-zemin'], ['1kat', '1. Kat', 'villa-kat1']], ilk: 1 }
    ];
    const PLAN = {};
    GRUP.forEach((g, i) => { g.son = g.plan[g.ilk || 0][0]; g.plan.forEach(([k, ad, yol]) => { PLAN[k] = { k, ad, grup: i, yol: 'assets/3d/' + yol + '/index.html' }; }); });

    const dar = Math.min(screen.width, screen.height) < 700; // telefon: aynı anda tek model bellekte
    let destek = (() => {
        try { const c = document.createElement('canvas').getContext('webgl2'); if (c) c.getExtension('WEBGL_lose_context')?.loseContext(); return !!c && 'DecompressionStream' in window; } catch (e) { return false; }
    })();
    const soyle = (f, m) => f && f.contentWindow && f.contentWindow.postMessage(m, location.origin);
    const el = (ad, sinif, yazi) => { const e = document.createElement(ad); if (sinif) e.className = sinif; if (yazi) e.textContent = yazi; if (ad === 'button') e.type = 'button'; return e; };
    const cerceve = (p, ek, baslik) => { const f = el('iframe'); f.src = p.yol + ek; f.title = p.ad + baslik; f.dataset.plan = p.k; return f; };

    const stil = el('style');
    stil.textContent = `
        .lvp { position: relative; width: 100%; aspect-ratio: 4 / 3; }
        .lvp.genis { aspect-ratio: 16 / 9; }
        .lvp-alan, .lvp-alan iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
        .lvp-alan iframe { opacity: 0; transition: opacity .4s ease; }
        .lvp-alan iframe.hazir { opacity: 1; }
        .lvp:not(.yok) > img, .lvp.yok > .lvp-alan, .lvp.yok > .lvp-ac { display: none; }
        .lvp > img { width: 100%; height: 100%; object-fit: contain; cursor: zoom-in; }
        .lvp-ac { position: absolute; right: 0; bottom: 0; display: flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 20px; background: #041627; color: #fcf9f1; border-radius: 8px; font-family: Manrope, sans-serif; font-weight: 700; transition: background-color .2s; }
        @media (hover: hover) { .lvp-ac:hover { background: #4a3a2e; } }
        .lvp-ac:focus-visible { outline: 2px solid #041627; outline-offset: 3px; }
        @media (max-width: 767px) { .lvp { aspect-ratio: 1 / 1; } .lvp.genis, .lvp.boy { aspect-ratio: 3 / 4; } }

        #lvp-pencere { position: fixed; inset: 0; z-index: 110; display: none; flex-direction: column; background: #041627; color: #fcf9f1; font: 600 14px/1.2 Manrope, sans-serif; }
        #lvp-pencere.acik { display: flex; }
        .lvp-ust { display: grid; grid-template-columns: auto 1fr auto; align-items: center; column-gap: 28px; padding: 8px 12px 8px 24px; }
        .lvp-sira { display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; }
        .lvp-sira::-webkit-scrollbar { display: none; }
        .lvp-sira button { flex: none; min-height: 44px; padding: 0 16px; border-radius: 6px; white-space: nowrap; color: #fcf9f1; transition: background-color .2s, color .2s; }
        @media (hover: hover) { .lvp-sira button:hover { background: rgba(255,255,255,.1); } }
        .lvp-grup button { padding: 0 12px; border-radius: 0; box-shadow: inset 0 -2px transparent; opacity: .75; }
        .lvp-grup button[aria-pressed=true] { opacity: 1; box-shadow: inset 0 -2px #E3D9C6; }
        .lvp-liste { justify-content: center; }
        .lvp-liste button[aria-pressed=true] { background: #E3D9C6; color: #041627; }
        #lvp-kapat { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 12px; border-radius: 6px; }
        @media (hover: hover) { #lvp-kapat:hover { background: rgba(255,255,255,.1); } }
        #lvp-pencere button:focus-visible { outline: 2px solid #E3D9C6; outline-offset: -2px; }
        #lvp-sahne { position: relative; flex: 1; min-height: 0; background: #E3D9C6; overflow: hidden; }
        #lvp-sahne iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; visibility: hidden; }
        #lvp-sahne iframe.on { visibility: visible; z-index: 1; }
        #lvp-sahne iframe.cik { visibility: visible; z-index: 2; opacity: 0; pointer-events: none; transition: opacity .6s cubic-bezier(.4,0,.3,1); }
        #lvp-bekle { position: absolute; z-index: 3; top: 0; left: 0; right: 0; height: 3px; overflow: hidden; opacity: 0; transition: opacity .2s .25s; }
        #lvp-bekle::after { content: ''; position: absolute; inset: 0; width: 35%; background: #4a3a2e; animation: lvp-bekle 1.1s ease-in-out infinite; }
        .yukleniyor #lvp-bekle { opacity: 1; }
        @keyframes lvp-bekle { from { transform: translateX(-100%); } to { transform: translateX(300%); } }
        .gezinti-acik #lv-cerez { visibility: hidden !important; }
        @media (max-width: 1023px) {
            .lvp-ust { grid-template-columns: 1fr auto; padding: 4px 4px 8px 8px; }
            #lvp-kapat { grid-area: 1 / 2; }
            .lvp-liste { grid-area: 2 / 1 / auto / -1; justify-content: flex-start; padding: 4px 4px 0; }
        }
        @media (max-width: 479px) { .lvp-grup button { padding: 0 10px; font-size: 13px; } #lvp-kapat span:first-child { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } }
        @media (max-height: 430px) { .lvp-ust { grid-template-columns: auto 1fr auto; padding: 0 4px 0 8px; column-gap: 12px; } #lvp-kapat { grid-area: 1 / 3; } .lvp-liste { grid-area: 1 / 2; padding: 0; } }
        @media (prefers-reduced-motion: reduce) { #lvp-sahne iframe.cik, .lvp-alan iframe { transition: none; } #lvp-bekle::after { animation: none; width: 100%; } }
    `;
    document.head.append(stil);

    // ---------- önden indirme: bilgisayarda aynı gruptaki öbür planlar arkada sırayla iner, sekme beklemeden açılır ----------
    const inen = new Set(), ag = navigator.connection;
    const tasarruf = dar || (ag && (ag.saveData || (ag.effectiveType && ag.effectiveType !== '4g')));
    let indirme = null;
    const indirmeyiBirak = (k) => { if (indirme && indirme.k !== k) { indirme.iptal.abort(); indirme = null; } }; // istenen plan hattı paylaşmasın
    const uzak = (q) => { const r = q.e.getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - innerHeight / 2); };
    async function ondenIndir() { // her adımda ekrana en yakın kutunun grubundan başlar
        if (tasarruf || indirme || !destek) return;
        const k = kutular.filter((q) => q.yakin && q.f && inen.has(q.plan)).sort((a, b) => uzak(a) - uzak(b)).flatMap((q) => GRUP[PLAN[q.plan].grup].plan).map((p) => p[0]).find((x) => !inen.has(x));
        if (!k) return;
        const is = indirme = { k, iptal: new AbortController() }, yol = PLAN[k].yol.replace('index.html', '');
        try { await Promise.all(['maket.glb.gz', 'maket-isik.webp'].map((d) => fetch(yol + d, { priority: 'low', signal: is.iptal.signal }).then((r) => r.arrayBuffer()))); } catch (e) { if (indirme === is) indirme = null; return; }
        inen.add(k); if (indirme === is) { indirme = null; ondenIndir(); }
    }

    // ---------- sayfa içindeki planlar ----------
    const kutular = [];
    const birak = (k) => { k.alan.replaceChildren(); k.f = null; };
    function kur(k) {
        const p = PLAN[k.plan];
        k.e.classList.toggle('yok', !destek);
        if (!destek || !k.yakin || !p || (dar && acik()) || (k.f && k.f.dataset.plan === p.k)) return;
        if (k.f && !k.f.classList.contains('hazir')) k.f.remove();
        indirmeyiBirak(p.k);
        k.f = cerceve(p, '', ', döndürülebilir 3D plan');
        k.alan.append(k.f);
    }
    function baslat(e) {
        const k = { e, plan: e.dataset.plan, yakin: false, f: null, alan: el('div', 'lvp-alan') };
        const ac3 = el('button', 'lvp-ac');
        ac3.setAttribute('aria-label', '3D planı tam ekran aç');
        ac3.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">3d_rotation</span>3D';
        ac3.onclick = () => ac(k.plan, k);
        e.append(k.alan, ac3); kutular.push(k);
        new IntersectionObserver((x) => {
            k.yakin = x[x.length - 1].isIntersecting;
            if (k.yakin) { kur(k); ondenIndir(); } else if (dar) birak(k); // telefonda uzaktaki model bellekten çıkar
        }, { rootMargin: '400px' }).observe(e);
        e.classList.toggle('yok', !destek);
    }

    // ---------- tam ekran pencere ----------
    const pen = el('div'), sahne = el('div'), grupE = el('div', 'lvp-sira lvp-grup'), listeE = el('div', 'lvp-sira lvp-liste'), kapatE = el('button');
    let simdi = null, secili = null, kaynak = null, odak = null, sira = 0; const havuz = new Map();
    pen.id = 'lvp-pencere'; sahne.id = 'lvp-sahne'; kapatE.id = 'lvp-kapat';
    pen.setAttribute('role', 'dialog'); pen.setAttribute('aria-modal', 'true'); pen.setAttribute('aria-label', '3D kat planları');
    grupE.setAttribute('role', 'group'); grupE.setAttribute('aria-label', 'Bölüm'); listeE.setAttribute('role', 'group'); listeE.setAttribute('aria-label', 'Plan');
    kapatE.append(el('span', '', 'Kapat'), Object.assign(el('span', 'material-symbols-outlined', 'close'), { ariaHidden: 'true' }));
    kapatE.setAttribute('aria-label', 'Kapat'); kapatE.onclick = () => kapat();
    const bekleE = el('div'); bekleE.id = 'lvp-bekle'; sahne.append(bekleE);
    const ust = el('div', 'lvp-ust'); ust.append(grupE, listeE, kapatE); pen.append(ust, sahne); document.body.append(pen);
    GRUP.forEach((g) => { const b = el('button', '', g.ad); b.onclick = () => goster(g.son); grupE.append(b); });

    const acik = () => pen.classList.contains('acik');
    const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
    const cevap = (f, uygun, ms) => new Promise((r) => {
        const d = (e) => { if (e.source === f.contentWindow && uygun(e.data)) bit(e.data); };
        const bit = (v) => { removeEventListener('message', d); clearTimeout(z); r(v); }, z = setTimeout(bit, ms, null);
        addEventListener('message', d);
    });
    function isaretle() {
        const p = PLAN[secili], g = GRUP[p.grup];
        [...grupE.children].forEach((b, i) => b.setAttribute('aria-pressed', i === p.grup));
        if (listeE.dataset.grup !== String(p.grup)) {
            listeE.dataset.grup = p.grup;
            listeE.replaceChildren(...g.plan.map(([k, ad]) => { const b = el('button', '', ad); b.dataset.plan = k; b.onclick = () => goster(k); return b; }));
        }
        for (const b of listeE.children) { const s = b.dataset.plan === secili; b.setAttribute('aria-pressed', s); if (s) listeE.scrollTo({ left: b.offsetLeft - listeE.offsetLeft - (listeE.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); }
    }
    function hazirla(k) {
        let f = havuz.get(k); if (f) { havuz.delete(k); havuz.set(k, f); return f; }
        for (const [a, x] of havuz) { if (havuz.size < (dar ? 2 : 4)) break; if (x !== simdi) { x.remove(); havuz.delete(a); } }
        indirmeyiBirak(k);
        f = cerceve(PLAN[k], '?pencere=1&bekle=1', ', 3D plan'); f.allow = 'fullscreen'; sahne.append(f); havuz.set(k, f); return f;
    }
    // Yeni plan arkada hazırlanır, sonra eskisinin yerine yumuşakça geçer. Aynı grupta bakış açısı korunur.
    async function goster(k) {
        if (!PLAN[k] || !acik() || k === secili) return;
        const no = ++sira, eskiPlan = secili, vazgec = () => no !== sira;
        secili = k; GRUP[PLAN[k].grup].son = k; isaretle(); pen.classList.add('yukleniyor');
        const f = hazirla(k), t0 = performance.now();
        while (!f.lvHazir && performance.now() - t0 < (simdi ? 9000 : 0)) { await bekle(40); if (vazgec()) return; }
        const eski = simdi; if (f === eski) { pen.classList.remove('yukleniyor'); return; }
        let aci = null;
        if (f.lvHazir) {
            if (eski && eski.lvHazir && PLAN[eskiPlan].grup === PLAN[k].grup) { const c = cevap(eski, (m) => m && m.lv === 'aci', 250); soyle(eski, { lv: 'ver' }); aci = (await c)?.aci; }
            if (vazgec()) return;
            const c = cevap(f, (m) => m === 'lv-3d-cizildi', 900); soyle(f, { lv: 'uyan', aci }); await c; if (vazgec()) return;
        }
        simdi = f; f.className = 'on'; for (const x of havuz.values()) if (x !== f && x !== eski) x.className = ''; if (f.lvHazir) pen.classList.remove('yukleniyor');
        if (!eski) return;
        eski.className = 'cik'; await bekle(640);
        if (eski === simdi) return;
        eski.className = ''; soyle(eski, 'lv-3d-uyu');
        if (dar) for (const [a, x] of havuz) if (x === eski) { x.remove(); havuz.delete(a); }
    }
    function ac(k, kutu) {
        if (!destek || !PLAN[k] || acik()) return;
        kaynak = kutu || null; odak = document.activeElement;
        pen.classList.add('acik'); document.body.classList.add('gezinti-acik'); document.body.style.overflow = 'hidden';
        for (const q of kutular) dar ? birak(q) : soyle(q.f, 'lv-3d-uyu');
        for (const x of document.body.children) if (x !== pen && !x.inert) { x.inert = true; x.dataset.lvpInert = ''; }
        history.pushState({ lvp: true }, ''); kapatE.focus(); goster(k);
    }
    function gizle() {
        if (!acik()) return;
        const son = secili, k = kaynak; ++sira;
        pen.classList.remove('acik', 'yukleniyor'); document.body.classList.remove('gezinti-acik'); document.body.style.overflow = '';
        for (const x of havuz.values()) x.remove(); havuz.clear(); simdi = secili = kaynak = null;
        document.querySelectorAll('[data-lvp-inert]').forEach((x) => { x.inert = false; delete x.dataset.lvpInert; });
        for (const q of kutular) dar ? kur(q) : soyle(q.f, 'lv-3d-uyan');
        if (odak) odak.focus({ preventScroll: true });
        if (k && k.plan !== son && PLAN[son].grup === PLAN[k.plan].grup) k.e.dispatchEvent(new CustomEvent('lvp-kapandi', { detail: { plan: son } }));
    }
    const kapat = () => { if (!acik()) return; if (history.state && history.state.lvp) history.back(); else gizle(); };
    addEventListener('popstate', gizle);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') kapat(); });

    addEventListener('message', (e) => {
        if (e.origin !== location.origin) return;
        const m = e.data, x = [...havuz.values()].find((f) => f.contentWindow === e.source), k = kutular.find((q) => [...q.alan.children].some((f) => f.contentWindow === e.source));
        if (m === 'lv-3d-yok' && (x || k)) { destek = false; kapat(); for (const q of kutular) { birak(q); q.e.classList.add('yok'); } return; }
        if (x) {
            if (m === 'lv-3d-hazir') { x.lvHazir = true; inen.add(x.dataset.plan); ondenIndir(); if (x === simdi) { soyle(x, 'lv-3d-uyan'); pen.classList.remove('yukleniyor'); } }
            if (m === 'lv-3d-kapat') kapat();
            if (m && m.lv === 'daire') goster(m.tip === '1+1' ? '1+1' : '2+1 ' + m.tip);
        } else if (k) {
            if (m === 'lv-3d-hazir' && k.f && e.source === k.f.contentWindow) { inen.add(k.f.dataset.plan); ondenIndir(); k.f.classList.add('hazir'); for (const f of [...k.alan.children]) if (f !== k.f) { f.classList.remove('hazir'); setTimeout(() => f.remove(), 450); } if (acik()) soyle(k.f, 'lv-3d-uyu'); }
            if (m && m.lv === 'daire') ac(m.tip === '1+1' ? '1+1' : '2+1 ' + m.tip, k);
        }
    });

    window.LVPlan = { sec(e, plan) { const k = kutular.find((q) => q.e === e); if (!k || !PLAN[plan]) return; k.plan = plan; kur(k); }, ac, get destek() { return destek; } };
    document.querySelectorAll('.lvp').forEach(baslat);
})();
