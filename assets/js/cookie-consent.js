/*
 * Lusso Vita - çerez tercih aracı (KVKK / Kurul'un Çerez Uygulamaları Rehberi).
 *
 *  - Nothing that needs consent runs before the visitor chooses: the Meta Pixel
 *    is NOT in the pages any more, it is loaded from here only after an explicit
 *    "pazarlama" consent.
 *  - It is a small, non-blocking card at the bottom centre of the page: no
 *    overlay, no blur, the page stays fully usable while it is shown.
 *  - First layer: "Reddet" and "Kabul Et" have the same size and style;
 *    "Tercihler" opens the per-category layer (off by default).
 *  - The choice is kept in localStorage (no cookie is written for it), with its
 *    date and the consent-text version; it is asked again after 6 months or
 *    when VERSION changes (bump VERSION whenever a tool/category is added).
 *  - Every element with [data-cerez-ayarlari] (footer link, policy page button)
 *    reopens the dialog, so withdrawing consent is as easy as giving it.
 *
 * Categories: zorunlu (always), analitik (Google Analytics 4), pazarlama
 * (Google Ads, Meta Pixel). Google tags are loaded from here only after an
 * explicit consent: with GTM_ID set, Google Tag Manager is loaded once the
 * visitor accepts analytics or marketing, and Consent Mode v2 tells each tag
 * what it may do; without it, GA4 is loaded directly after "analitik" consent.
 * Adding a tool: load it inside applyConsent(), bump VERSION, update
 * cerez-politikasi.html and the texts below.
 */
(function () {
    'use strict';

    var VERSION = 4;                         // consent text / tool list version (4: lv_kaynak under "pazarlama")
    var KEY = 'lv_cerez_tercihi';
    var MAX_AGE_MS = 1000 * 60 * 60 * 24 * 182;   // ~6 ay
    var META_PIXEL_ID = '28939791892284691';
    var GA_ID = 'G-M58H258ZFH';
    // Google Tag Manager container. Empty: GA4 is loaded directly as before (no
    // Google Ads tags). Set it (e.g. 'GTM-XXXXXXX') when the container is
    // published: GA4, Conversion Linker and the Google Ads conversion tags then
    // run from GTM, under the Consent Mode states set below.
    var GTM_ID = '';

    /* ---------- storage ---------- */
    function read() {
        try {
            var c = JSON.parse(localStorage.getItem(KEY) || 'null');
            if (!c || c.v !== VERSION || !c.ts || Date.now() - c.ts > MAX_AGE_MS) return null;
            return c;
        } catch (e) { return null; }
    }
    function write(analytics, marketing) {
        var c = { v: VERSION, ts: Date.now(), zorunlu: true, analitik: !!analytics, pazarlama: !!marketing };
        try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {}
        return c;
    }

    /* ---------- Google Consent Mode v2 ----------
     * Everything is "denied" until the visitor decides. This only queues a
     * command in the page's own dataLayer; nothing is sent anywhere, and no
     * Google script is loaded before an explicit consent (basic consent mode).
     */
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    gtag('consent', 'default', {
        ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
        analytics_storage: 'denied', functionality_storage: 'granted', security_storage: 'granted',
        wait_for_update: 500
    });
    function consentUpdate(c) {
        var m = c.pazarlama ? 'granted' : 'denied';
        gtag('consent', 'update', {
            ad_storage: m, ad_user_data: m, ad_personalization: m,
            analytics_storage: c.analitik ? 'granted' : 'denied'
        });
    }

    /* ---------- talep kaynağı (lead attribution) ----------
     * Which channel a lead form came from. Read by assets/js/lead-form.js through
     * window.LVKaynak.get() at the moment the visitor sends a form; never sent
     * anywhere on its own.
     *   No "pazarlama" consent (rejected or no choice yet): NOTHING is stored on
     *     the device and no click id (gclid, fbclid...) or referrer is passed on.
     *     Only the campaign tags in the address of the page the form is on.
     *   With "pazarlama" consent: the first source of the visit, incl. the click
     *     id, is kept in this tab's sessionStorage (lv_kaynak) and removed as soon
     *     as the consent is withdrawn.
     */
    var KAYNAK_KEY = 'lv_kaynak';
    var UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
    var CLICK = ['gclid', 'gbraid', 'wbraid', 'fbclid'];
    var kaynakNow = (function () {
        var k = { internal: false };
        try {
            var q = new URLSearchParams(location.search);
            UTM.concat(CLICK).forEach(function (n) { k[n] = (q.get(n) || '').slice(0, 200); });
            var ref = '';
            try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
            if (ref === location.hostname) { k.internal = true; ref = ''; }
            k.ref = ref;
            k.tagged = !!(k.gclid || k.gbraid || k.wbraid || k.fbclid || k.utm_source);
            var src = k.utm_source.toLowerCase(), med = k.utm_medium.toLowerCase();
            if (k.gclid || k.gbraid || k.wbraid || (src === 'google' && /cpc|ppc|paid/.test(med))) k.kaynak = 'Google Ads';
            else if (k.fbclid || /^(facebook|instagram|fb|ig|meta)$/.test(src)) k.kaynak = 'Meta (Instagram/Facebook)';
            else if (src) k.kaynak = k.utm_source + (k.utm_medium ? ' / ' + k.utm_medium : '');
            else if (/(^|\.)google\./.test(ref)) k.kaynak = 'Google arama (organik)';
            else if (/(^|\.)(instagram|facebook|fb)\.com$/.test(ref)) k.kaynak = 'Instagram/Facebook (organik)';
            else if (ref) k.kaynak = 'Başka site: ' + ref;
            else k.kaynak = 'Doğrudan / bilinmiyor';
            k.landing = location.pathname;
        } catch (e) {}
        return k;
    })();
    function kaynakStored() {
        try { return JSON.parse(sessionStorage.getItem(KAYNAK_KEY) || 'null'); } catch (e) { return null; }
    }
    function kaynakConsent(granted) {
        try {
            if (!granted) return sessionStorage.removeItem(KAYNAK_KEY);
            var old = kaynakStored();
            if (old && !kaynakNow.tagged && !kaynakNow.ref) return;   // keep the first source of this visit
            if (!old && kaynakNow.internal && !kaynakNow.tagged) return;   // first page is not known any more
            var k = { kaynak: kaynakNow.kaynak, ref: kaynakNow.ref, landing: kaynakNow.landing };
            UTM.concat(CLICK).forEach(function (n) { k[n] = kaynakNow[n]; });
            sessionStorage.setItem(KAYNAK_KEY, JSON.stringify(k));
        } catch (e) {}
    }
    window.LVKaynak = {
        get: function () {
            var c = read();
            if (c && c.pazarlama) {
                var st = kaynakStored();
                if (st) return st;
            }
            if (kaynakNow.internal && !kaynakNow.tagged) return { kaynak: 'Bilinmiyor (çerez izni yok)' };
            var m = { kaynak: kaynakNow.kaynak, landing: kaynakNow.landing };
            if (/^Başka site/.test(m.kaynak)) m.kaynak = 'Başka site';
            // campaign tags only: plain words and numbers, nothing that could identify a person
            UTM.forEach(function (n) {
                var v = (kaynakNow[n] || '').slice(0, 80);
                m[n] = /^[0-9A-Za-zÇĞİÖŞÜçğıöşü+ _.\-]*$/.test(v) ? v : '';
            });
            if (/[@<>]/.test(m.kaynak)) m.kaynak = 'Diğer';
            return m;
        }
    };

    /* ---------- tools that need consent ---------- */
    var pixelLoaded = false;
    function loadMetaPixel() {
        if (pixelLoaded) return;
        pixelLoaded = true;
        /* Meta Pixel base code - only ever executed after "pazarlama" consent */
        !function (f, b, e, v, n, t, s) {
            if (f.fbq) return; n = f.fbq = function () {
                n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
            };
            if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0';
            n.queue = []; t = b.createElement(e); t.async = !0;
            t.src = v; s = b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t, s);
        }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
        window.fbq('init', META_PIXEL_ID);
        window.fbq('track', 'PageView');
    }
    function clearCookies(test) {
        var host = location.hostname, parts = host.split('.');
        var domains = ['', host];
        for (var i = 1; i < parts.length - 1; i++) domains.push('.' + parts.slice(i).join('.'));
        document.cookie.split(';').forEach(function (pair) {
            var name = pair.split('=')[0].trim();
            if (!test(name)) return;
            domains.forEach(function (d) {
                document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + (d ? '; domain=' + d : '');
            });
        });
    }
    function removeMarketingCookies() {
        clearCookies(function (n) { return n === '_fbp' || n === '_fbc' || n.indexOf('_gcl_') === 0; });
    }
    function removeAnalyticsCookies() {
        clearCookies(function (n) { return n === '_ga' || n.indexOf('_ga_') === 0; });
    }

    var gaLoaded = false;      // legacy path: GA4 straight from gtag.js
    function loadGoogleAnalytics() {
        if (gaLoaded) return;
        gaLoaded = true;
        /* Google tag (gtag.js) - only ever executed after "analitik" consent */
        window.gtag = gtag;
        var s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
        document.head.appendChild(s);
        gtag('js', new Date());
        gtag('config', GA_ID);
    }
    var gtmLoaded = false;     // GTM path: GA4 + Google Ads tags from the container
    function loadGTM() {
        if (gtmLoaded || !GTM_ID) return;
        gtmLoaded = true;
        window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
        var s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.googletagmanager.com/gtm.js?id=' + GTM_ID;
        document.head.appendChild(s);
    }

    function applyConsent(c, wasMarketing, wasAnalytics) {
        consentUpdate(c);
        if (c.pazarlama) loadMetaPixel(); else removeMarketingCookies();
        kaynakConsent(c.pazarlama);
        if (!c.analitik) removeAnalyticsCookies();
        if (GTM_ID) {
            if (c.analitik || c.pazarlama) loadGTM();
        } else if (c.analitik) {
            loadGoogleAnalytics();
        }
        // consent withdrawn while a tool is already running on this page:
        // a reload is the only way to actually stop it
        var googleRunning = gaLoaded || gtmLoaded;
        if ((!c.pazarlama && wasMarketing && (pixelLoaded || gtmLoaded)) || (!c.analitik && wasAnalytics && googleRunning)) location.reload();
    }

    /* ---------- conversion events ----------
     * Fired only when a tool is already running, i.e. after the visitor consented.
     * No personal data is sent: just the event name and non-personal details
     * (form name, unit type, file name).
     *   generate_lead     lead form sent (assets/js/lead-form.js -> "lv:lead")
     *   phone_click       tel: link
     *   whatsapp_click    wa.me / WhatsApp link
     *   email_click       mailto: link
     *   catalog_download  link to a .pdf (the catalogue)
     */
    function track(name, params, fbEvent) {
        params = params || {};
        try {
            if (gtmLoaded) {
                var ev = { event: name };
                for (var k in params) if (Object.prototype.hasOwnProperty.call(params, k)) ev[k] = params[k];
                window.dataLayer.push(ev);
            } else if (gaLoaded) {
                gtag('event', name, params);
            }
            if (fbEvent && pixelLoaded && typeof window.fbq === 'function') window.fbq('track', fbEvent);
        } catch (e) {}
    }
    function setupEvents() {
        document.addEventListener('click', function (e) {
            var a = e.target.closest && e.target.closest('a[href]');
            if (!a) return;
            var raw = a.getAttribute('href') || '', h = raw.toLowerCase();
            if (h.indexOf('wa.me/') > -1 || h.indexOf('api.whatsapp.com') > -1 || h.indexOf('whatsapp:') === 0) track('whatsapp_click', {}, 'Contact');
            else if (h.indexOf('tel:') === 0) track('phone_click', {}, 'Contact');
            else if (h.indexOf('mailto:') === 0) track('email_click', {}, 'Contact');
            else if (/\.pdf(\?|#|$)/.test(h)) track('catalog_download', { file_name: raw.split('/').pop().split(/[?#]/)[0] });
        }, true);
        document.addEventListener('lv:lead', function (e) {
            var d = (e && e.detail) || {};
            track('generate_lead', { form_name: d.form_name || 'iletisim', interested_unit: d.interested_unit || 'belirsiz' }, 'Lead');
        });
    }

    /* ---------- UI ---------- */
    var CSS = '\
#lv-cerez{position:fixed;left:50%;bottom:20px;z-index:2147483000;display:none;width:calc(100% - 24px);max-width:460px;\
transform:translate(-50%,14px);opacity:0;transition:opacity .35s ease,transform .45s cubic-bezier(.16,1,.3,1);\
font-family:Manrope,system-ui,sans-serif}\
#lv-cerez.lv-open{display:block}#lv-cerez.lv-in{opacity:1;transform:translate(-50%,0)}\
#lv-cerez .lv-box{background:#fcf9f1;color:#1c1c17;max-height:calc(100vh - 40px);overflow:auto;padding:18px 20px 16px;\
border:1px solid rgba(142,121,102,.35);box-shadow:0 12px 40px rgba(4,22,39,.18);outline:none}\
#lv-cerez h2{font-family:inherit;font-size:10.5px;letter-spacing:.2em;font-weight:700;color:#8E7966;text-transform:uppercase;margin:0 0 8px;outline:none}\
#lv-cerez p{font-size:12.5px;line-height:1.55;color:#44474c;margin:0 0 8px}\
#lv-cerez a{color:#041627;text-decoration:underline;text-underline-offset:3px}\
#lv-cerez a:hover{color:#8E7966}\
#lv-cerez .lv-actions{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:stretch;margin-top:12px}\
#lv-cerez button{font-family:inherit;font-size:10.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;\
padding:11px 10px;cursor:pointer;border:1px solid #041627;transition:opacity .2s ease,border-color .2s ease}\
#lv-cerez .lv-solid{background:#041627;color:#fcf9f1}#lv-cerez .lv-solid:hover{opacity:.88}\
#lv-cerez .lv-ghost{background:transparent;color:#041627;border-color:rgba(4,22,39,.25);padding-left:14px;padding-right:14px}\
#lv-cerez .lv-ghost:hover{border-color:#041627}\
#lv-cerez button:focus-visible,#lv-cerez a:focus-visible,#lv-cerez input:focus-visible+.lv-sw{outline:2px solid #8E7966;outline-offset:2px}\
#lv-cerez .lv-cat{border-top:1px solid rgba(4,22,39,.12);padding:10px 0;display:flex;gap:14px;align-items:flex-start;justify-content:space-between}\
#lv-cerez .lv-cat h3{font-family:inherit;font-size:12.5px;font-weight:700;color:#041627;margin:0 0 2px}\
#lv-cerez .lv-cat p{font-size:12px;margin:0}\
#lv-cerez .lv-always{font-size:10px;font-weight:700;letter-spacing:.1em;color:#8E7966;text-transform:uppercase;white-space:nowrap;padding-top:2px}\
#lv-cerez .lv-toggle{position:relative;flex:none;width:40px;height:22px;cursor:pointer}\
#lv-cerez .lv-toggle input{position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer}\
#lv-cerez .lv-sw{position:absolute;inset:0;border-radius:22px;background:#c9c6be;transition:background-color .2s ease}\
#lv-cerez .lv-sw:after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .2s ease}\
#lv-cerez input:checked+.lv-sw{background:#041627}#lv-cerez input:checked+.lv-sw:after{transform:translateX(18px)}\
#lv-cerez [hidden]{display:none!important}\
@media (max-width:520px){#lv-cerez{bottom:10px}#lv-cerez .lv-box{padding:14px 14px 12px}\
#lv-cerez p{font-size:12px;line-height:1.5}#lv-cerez .lv-actions{margin-top:10px;gap:6px}\
#lv-cerez button{padding:10px 6px;letter-spacing:.08em}#lv-cerez .lv-ghost{padding-left:10px;padding-right:10px}}';

    var HTML = '\
<div class="lv-box" role="dialog" aria-modal="false" aria-labelledby="lv-cerez-title" tabindex="-1">\
  <div data-layer="1">\
    <h2 id="lv-cerez-title">Çerez Tercihleri</h2>\
    <p>Sitemizin çalışması için zorunlu teknolojileri kullanıyoruz. Açık rızanızı verirseniz site kullanımını ölçmek için analitik çerezler (Google Analytics) ve reklam ölçümü için pazarlama çerezleri (Google Ads, Meta Pixel) de kullanılır; verileriniz yurt dışına (Google LLC, Meta Platforms, Inc.) aktarılır. <a href="/cerez-politikasi.html">Çerez Politikası</a> · <a href="/kvkk.html">KVKK Aydınlatma Metni</a></p>\
    <div class="lv-actions">\
      <button type="button" class="lv-solid" data-act="reject">Reddet</button>\
      <button type="button" class="lv-solid" data-act="accept">Kabul Et</button>\
      <button type="button" class="lv-ghost" data-act="manage">Tercihler</button>\
    </div>\
  </div>\
  <div data-layer="2" hidden>\
    <h2>Çerez Tercihleri</h2>\
    <p>Açık rızaya tabi kategoriler varsayılan olarak kapalıdır. Tercihinizi sayfa altındaki “Çerez Ayarları”ndan dilediğiniz zaman değiştirebilirsiniz.</p>\
    <div class="lv-cat">\
      <div><h3>Zorunlu</h3><p>Sitenin çalışması, güvenliği ve çerez tercihinizin hatırlanması için gereklidir. Kişiyi takip etmez, kapatılamaz.</p></div>\
      <span class="lv-always">Her zaman açık</span>\
    </div>\
    <div class="lv-cat">\
      <div><h3 id="lv-cat-ana">Analitik / Performans</h3><p>Google Analytics (Google LLC): sitenin nasıl kullanıldığını (ziyaret edilen sayfalar, ziyaret süresi, cihaz türü) anonim istatistiklerle ölçmek ve siteyi iyileştirmek için kullanılır. Verileriniz yurt dışına (başta ABD) aktarılır. Açık rızanıza tabidir.</p></div>\
      <label class="lv-toggle"><input type="checkbox" id="lv-ana" aria-labelledby="lv-cat-ana"><span class="lv-sw"></span></label>\
    </div>\
    <div class="lv-cat">\
      <div><h3 id="lv-cat-paz">Pazarlama / Hedefleme</h3><p>Google Ads (Google LLC) ve Meta Pixel (Meta Platforms, Inc.): reklamlarımızın etkinliğini ve dönüşümleri (form, arama, WhatsApp, katalog indirme) ölçmek, Google, Facebook ve Instagram\'da size uygun reklamlar göstermek için kullanılır. Form gönderirseniz hangi reklamdan geldiğiniz talebinizle birlikte kaydedilir. Verileriniz yurt dışına (başta ABD) aktarılır. Açık rızanıza tabidir.</p></div>\
      <label class="lv-toggle"><input type="checkbox" id="lv-paz" aria-labelledby="lv-cat-paz"><span class="lv-sw"></span></label>\
    </div>\
    <div class="lv-actions">\
      <button type="button" class="lv-solid" data-act="reject">Reddet</button>\
      <button type="button" class="lv-solid" data-act="accept">Kabul Et</button>\
      <button type="button" class="lv-ghost" data-act="save">Kaydet</button>\
    </div>\
  </div>\
</div>';

    var root, lastFocus;
    function build() {
        if (root) return;
        var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
        root = document.createElement('div'); root.id = 'lv-cerez'; root.innerHTML = HTML;
        document.body.appendChild(root);
        root.addEventListener('click', function (e) {
            var b = e.target.closest('button[data-act]'); if (!b) return;
            var act = b.getAttribute('data-act');
            if (act === 'manage') return layer(2);
            if (act === 'accept') return decide(true, true);
            if (act === 'reject') return decide(false, false);
            if (act === 'save') return decide(root.querySelector('#lv-ana').checked, root.querySelector('#lv-paz').checked);
        });
        // non-modal notice: the page behind stays fully usable; Esc closes it only when a choice already exists
        root.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && read()) close();
        });
    }
    function layer(n) {
        [].forEach.call(root.querySelectorAll('[data-layer]'), function (el) { el.hidden = el.getAttribute('data-layer') !== String(n); });
        root.querySelector('.lv-box').scrollTop = 0;
    }
    function open(startLayer, byUser) {
        build();
        var c = read();
        root.querySelector('#lv-ana').checked = !!(c && c.analitik);    // off unless previously accepted
        root.querySelector('#lv-paz').checked = !!(c && c.pazarlama);
        lastFocus = byUser ? document.activeElement : null;
        layer(startLayer || 1);
        root.classList.add('lv-open');
        setTimeout(function () {
            root.classList.add('lv-in');
            if (byUser) root.querySelector('.lv-box').focus();   // opened from "Çerez Ayarları": move focus to it
        }, 20);
    }
    function close() {
        root.classList.remove('lv-in');
        setTimeout(function () { root.classList.remove('lv-open'); }, 350);
        if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    function decide(analytics, marketing) {
        var before = read();
        var c = write(analytics, marketing);
        close();
        applyConsent(c, !!(before && before.pazarlama), !!(before && before.analitik));
    }

    /* ---------- boot ---------- */
    function boot() {
        setupEvents();
        document.addEventListener('click', function (e) {
            var t = e.target.closest('[data-cerez-ayarlari]'); if (!t) return;
            e.preventDefault(); open(read() ? 2 : 1, true);
        });
        var c = read();
        if (c) applyConsent(c, false, false); else { kaynakConsent(false); open(1); }
    }
    window.LVCerez = { open: function () { open(read() ? 2 : 1, true); }, get: read };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
