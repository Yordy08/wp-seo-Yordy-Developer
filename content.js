(function () {
  if (window.__wp_seo_autofill_loaded) return;
  window.__wp_seo_autofill_loaded = true;

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  function getPostTitle() {
    const titleEl = document.querySelector('#title') || document.querySelector('input[name="post_title"]');
    return titleEl && titleEl.value !== undefined ? titleEl.value.trim() : '';
  }

  function getPostContentText() {
    const iframe = document.querySelector('#content_ifr');
    if (iframe && iframe.contentDocument) {
      return iframe.contentDocument.body?.innerText.trim() || '';
    }
    const ta = document.querySelector('#content') || document.querySelector('textarea[name="content"]');
    if (ta) return ta.value.trim();
    const visual = document.querySelector('.wp-editor-area');
    return visual && visual.value !== undefined ? visual.value.trim() : '';
  }

  function detectSiteName() {
    const og = document.querySelector('meta[property="og:site_name"]');
    if (og && og.content) return og.content.trim();
    const dt = document.title || '';
    const parts = dt.split(/[\|\-–—]/).map(p => p.trim()).filter(Boolean);
    if (parts.length > 1) return parts[parts.length - 1];
    let site = window.location.hostname.replace('www.', '');
    site = site.replace(/wordpress/ig, '').replace(/^[\|\-–—]\s*/, '').trim();
    return site;
  }

  function slugify(text) {
    return text.toString().toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  }

  function generateFocusKeyword(title) {
    if (!title) return '';
    const stopwords = new Set(['de','la','el','los','las','y','o','en','del','con','por','para','al','a','un','una','que','se']);
    const words = title
      .replace(/[^a-zA-Z0-9\sáéíóúÁÉÍÓÚñÑ-]/g, ' ')
      .split(/\s+/)
      .map(w => w.toLowerCase().trim())
      .filter(Boolean)
      .filter(w => !stopwords.has(w));
    return words.slice(0, 4).join(' ');
  }

  function generateMetaDescription(content) {
    if (!content) return '';
    let cleaned = content.replace(/\s+/g, ' ').trim();
    if (cleaned.length > 110) cleaned = cleaned.slice(0, 110);
    while (cleaned.length < 110) cleaned += ' ';
    return cleaned;
  }

  function generateShortSlug(title) {
    if (!title) return '';
    const words = title.toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter(Boolean);
    return slugify(words.slice(0, 3).join(' '));
  }

  function generateSeoTitle(title, siteName) {
    if (!title) return siteName.slice(0, 50).padEnd(50, ' ');

    title = title.replace(/[\|\-–—]\s*wordpress/ig, '').replace(/wordpress/ig, '').trim();
    siteName = siteName.replace(/wordpress/ig, '').replace(/^[\|\-–—]\s*/, '').trim();

    let seoTitle = `${title} ${siteName}`.trim();

    if (seoTitle.length > 50) {
      seoTitle = seoTitle.slice(0, 50);
    } else if (seoTitle.length < 50) {
      seoTitle = seoTitle.padEnd(50, ' ');
    }

    return seoTitle;
  }

  // Forzamos escritura en inputs, especialmente la frase clave
  function forceFieldValue(selectors, value) {
    if (!value) return false;
    let success = false;
    selectors.forEach(sel => {
      const el = document.querySelector(sel);
      if (el) {
        el.focus();
        el.value = value;

        // Disparamos TODOS los eventos posibles
        ["input","keyup","change","blur","focusout"].forEach(ev => {
          el.dispatchEvent(new Event(ev, { bubbles: true }));
        });

        el.blur();
        success = true;
      }
    });

    // reintento por si Yoast no lo captura al primer intento
    if (!success) {
      setTimeout(() => forceFieldValue(selectors, value), 500);
    }
    return success;
  }

  async function autofillSeo() {
    await sleep(200);
    let title = getPostTitle();
    const content = getPostContentText();
    if (!title && !content) {
      showNote('No se detectó título ni contenido.');
      return;
    }

    const siteName = detectSiteName();
    const focus = generateFocusKeyword(title);
    let seoTitle = generateSeoTitle(title, siteName);
    let slug = generateShortSlug(title || siteName);
    let metadesc = generateMetaDescription(content);

    seoTitle = seoTitle + " ..";
    metadesc = metadesc + " ..";

    const focusSelectors = [
  '#yoast_wpseo_focuskw_text_input',
  '#yoast_focus_keyword',
  'input[name="yoast_focus_keyword"]',
  '#focus-keyword-input',
  'input[name="focusKeyword"]',
  'input[name="yoast-seo-keyword-input"]',
  '#focus-keyword-input-metabox' // <- agregado
];
    const titleSelectors = ['#yoast_wpseo_title', 'input[name="yoast_title"]'];
    const metaDescSelectors = ['#yoast_wpseo_metadesc', 'textarea[name="yoast_meta_description"]', '#rank_math_description'];
    const slugSelectors = ['#post_name', 'input[name="post_name"]'];

    const results = {};
    results.focus = forceFieldValue(focusSelectors, focus);
    results.seoTitle = forceFieldValue(titleSelectors, seoTitle);
    results.metaDesc = forceFieldValue(metaDescSelectors, metadesc);
    results.slug = forceFieldValue(slugSelectors, slug);

    injectSEOFields(focus, seoTitle, metadesc);

    const summary = [
      results.focus ? 'Frase clave ✅' : 'Frase clave ❌',
      results.seoTitle ? 'Título SEO ✅' : 'Título SEO ❌',
      results.metaDesc ? 'Meta description ✅' : 'Meta description ❌',
      results.slug ? 'Slug ✅' : 'Slug ❌'
    ].join('  ');
    showNote(summary);
  }

  function createSEOField(label, value) {
    const container = document.createElement("div");
    container.style.marginBottom = "8px";

    const labelEl = document.createElement("strong");
    labelEl.textContent = label + " : ";
    container.appendChild(labelEl);

    const span = document.createElement("span");
    span.textContent = value || '';
    container.appendChild(span);

    return container;
  }

  function injectSEOFields(focus, seoTitle, metadesc) {
    let wrapper = document.querySelector("#seo-preview-wrapper");
    if (!wrapper) {
      const target = document.querySelector("#titlewrap") || document.querySelector("h1");
      if (!target) return;

      wrapper = document.createElement("div");
      wrapper.id = "seo-preview-wrapper";
      wrapper.style.border = "1px solid #0073aa";
      wrapper.style.padding = "10px";
      wrapper.style.marginTop = "15px";
      wrapper.style.borderRadius = "6px";
      wrapper.style.background = "#f9f9f9";

      target.parentNode.insertBefore(wrapper, target.nextSibling);
    }

    wrapper.innerHTML = "";
    wrapper.appendChild(createSEOField("Frase clave objetivo", focus));
    wrapper.appendChild(createSEOField("Título SEO", seoTitle));
    wrapper.appendChild(createSEOField("Meta descripción", metadesc));
  }

  function injectButton() {
    if (document.querySelector('.wp-seo-autofill-btn')) return;

    const btn = document.createElement('button');
    btn.className = 'wp-seo-autofill-btn';
    btn.innerText = 'Autofill SEO';
    btn.addEventListener('click', () => {
      btn.disabled = true;
      btn.innerText = 'Procesando...';
      autofillSeo().finally(() => { btn.disabled = false; btn.innerText = 'Rellenar SEO'; });
    });

    const note = document.createElement('div');
    note.className = 'wp-seo-autofill-note';
    note.id = 'wp-seo-autofill-note';

    document.body.appendChild(btn);
    document.body.appendChild(note);
  }

  function showNote(text) {
    const note = document.querySelector('#wp-seo-autofill-note');
    if (!note) return;
    note.innerText = text;
    note.style.display = 'block';
    clearTimeout(window.__wp_seo_autofill_note_timeout);
    window.__wp_seo_autofill_note_timeout = setTimeout(() => {
      note.style.display = 'none';
    }, 4000);
  }

  let tries = 0;
  const interval = setInterval(() => {
    tries++;
    if (/\/wp-admin\//.test(location.pathname)) {
      injectButton();
    }
    if (tries > 10) clearInterval(interval);
  }, 700);

})();
