(function () {
  'use strict';

  // 1. Meniscus SDF Displacement & Specular Catchlight Map Generator (Refraction + Dispersion)
  (function initOpticalRefraction() {
    const pillMap = document.getElementById('mgPillMap');
    const pillSpec = document.getElementById('mgPillSpec');
    const dropMap = document.getElementById('mgDropMap');
    const dropSpec = document.getElementById('mgDropSpec');
    const cardMap = document.getElementById('mgCardMap');
    const cardSpec = document.getElementById('mgCardSpec');

    const isChromium = Boolean(window.chrome) && !/Firefox/i.test(navigator.userAgent);
    if (!pillMap || !cardMap || !isChromium) return;
    if (!window.CSS || !CSS.supports('backdrop-filter', 'url(#mg-refract-pill)')) return;

    function buildMaps(w, h, radius, bezel) {
      const dispCanvas = document.createElement('canvas');
      dispCanvas.width = w;
      dispCanvas.height = h;
      const dCtx = dispCanvas.getContext('2d');
      const dImg = dCtx.createImageData(w, h);
      const dd = dImg.data;

      const specCanvas = document.createElement('canvas');
      specCanvas.width = w;
      specCanvas.height = h;
      const sCtx = specCanvas.getContext('2d');
      const sImg = sCtx.createImageData(w, h);
      const sd = sImg.data;

      const halfW = w * 0.5;
      const halfH = h * 0.5;
      const r = Math.min(radius, halfW, halfH);
      const bx = halfW - r;
      const by = halfH - r;

      for (let y = 0; y < h; y++) {
        const py = y + 0.5 - halfH;
        const ay = Math.abs(py) - by;
        for (let x = 0; x < w; x++) {
          const px = x + 0.5 - halfW;
          const ax = Math.abs(px) - bx;

          const qx = Math.max(ax, 0);
          const qy = Math.max(ay, 0);
          const outside = Math.hypot(qx, qy);
          const inside = Math.min(Math.max(ax, ay), 0);
          const sdf = outside + inside - r;

          let dx = 0;
          let dy = 0;
          let spec = 0;

          if (sdf <= 0 && sdf > -bezel) {
            let nx = 0;
            let ny = 0;
            if (outside > 0) {
              nx = (px >= 0 ? 1 : -1) * (qx / outside);
              ny = (py >= 0 ? 1 : -1) * (qy / outside);
            } else if (ax > ay) {
              nx = px >= 0 ? 1 : -1;
            } else {
              ny = py >= 0 ? 1 : -1;
            }

            const t = 1 - Math.abs(sdf) / bezel;
            const slope = Math.pow(Math.sin(t * Math.PI * 0.5), 1.35);
            dx = nx * slope;
            dy = ny * slope;

            const lightDot = Math.max(0, -(nx * 0.55 + ny * 0.84));
            const bottomCaustic = Math.max(0, ny) * 0.35;
            spec = Math.min(1, (lightDot * 0.72 + bottomCaustic) * Math.pow(t, 1.8));
          }

          const idx = (y * w + x) * 4;
          dd[idx] = Math.round(128 + dx * 124);
          dd[idx + 1] = Math.round(128 + dy * 124);
          dd[idx + 2] = 128;
          dd[idx + 3] = 255;

          const sv = Math.round(spec * 255);
          sd[idx] = sv;
          sd[idx + 1] = sv;
          sd[idx + 2] = sv;
          sd[idx + 3] = Math.round(spec * 170);
        }
      }

      dCtx.putImageData(dImg, 0, 0);
      sCtx.putImageData(sImg, 0, 0);
      return {
        dispUrl: dispCanvas.toDataURL('image/png'),
        specUrl: specCanvas.toDataURL('image/png')
      };
    }

    try {
      const pill = buildMaps(256, 64, 32, 15);
      pillMap.setAttribute('href', pill.dispUrl);
      if (pillSpec) pillSpec.setAttribute('href', pill.specUrl);

      if (dropMap) {
        const drop = buildMaps(256, 64, 32, 16);
        dropMap.setAttribute('href', drop.dispUrl);
        if (dropSpec) dropSpec.setAttribute('href', drop.specUrl);
      }

      const card = buildMaps(160, 160, 18, 16);
      cardMap.setAttribute('href', card.dispUrl);
      if (cardSpec) cardSpec.setAttribute('href', card.specUrl);

      document.documentElement.classList.add('mg-svg-refract');
    } catch (_) {
      // Fallback cleanly to standard backdrop-filter
    }
  })();

  // 2. Browser-First Light / Dark Theme Toggle
  const root = document.documentElement;
  const toggleBtn = document.getElementById('themeToggle');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', function () {
      const current = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      const next = current === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { sessionStorage.setItem('mg-theme-override', next); } catch (_) {}
    });
  }

  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = function (e) {
      if ((root.getAttribute('data-default-mode') || 'auto') === 'auto') {
        try { sessionStorage.removeItem('mg-theme-override'); } catch (_) {}
        root.setAttribute('data-theme', e.matches ? 'dark' : 'light');
      }
    };
    if (mq.addEventListener) mq.addEventListener('change', onSystemChange);
  }

  // 3. Mobile Drawer
  const menuBtn = document.getElementById('mobileMenuBtn');
  const drawer = document.getElementById('mobileDrawer');
  function closeMobileDrawer() {
    if (!menuBtn || !drawer) return;
    drawer.classList.remove('is-open');
    menuBtn.setAttribute('aria-expanded', 'false');
    drawer.setAttribute('aria-hidden', 'true');
  }
  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', function () {
      const open = drawer.classList.toggle('is-open');
      menuBtn.setAttribute('aria-expanded', String(open));
      drawer.setAttribute('aria-hidden', String(!open));
    });

    drawer.querySelectorAll('[data-mobile-close]').forEach(function (link) {
      link.addEventListener('click', closeMobileDrawer);
    });
  }

  // 4. Viscous Dual-Edge Liquid Meniscus Physics for Navbar Bubble
  const navWrap = document.getElementById('navLinksWrap');
  const navLens = document.getElementById('navLiquidLens');
  let setActiveNav = function () {};
  if (navWrap && navLens) {
    const links = Array.from(navWrap.querySelectorAll('.nav-link'));
    let activeLink = navWrap.querySelector('.nav-link.is-active');

    const spring = {
      left: 0,
      vLeft: 0,
      right: 0,
      vRight: 0,
      targetLeft: 0,
      targetRight: 0,
      rafId: null,
      lastTime: 0,
      initialized: false
    };

    const STIFFNESS_LEAD = 0.038;
    const STIFFNESS_TRAIL = 0.020;
    const DAMPING = 0.78;

    function tickSpring(now) {
      const dt = spring.lastTime
        ? Math.min(2.0, Math.max(0.2, (now - spring.lastTime) / 16.667))
        : 1;
      spring.lastTime = now;

      const movingRight = spring.targetLeft >= spring.left;
      const kLeft = movingRight ? STIFFNESS_TRAIL : STIFFNESS_LEAD;
      const kRight = movingRight ? STIFFNESS_LEAD : STIFFNESS_TRAIL;

      const aLeft = (spring.targetLeft - spring.left) * kLeft;
      const aRight = (spring.targetRight - spring.right) * kRight;
      const damp = Math.pow(DAMPING, dt);
      spring.vLeft = (spring.vLeft + aLeft * dt) * damp;
      spring.vRight = (spring.vRight + aRight * dt) * damp;
      spring.left += spring.vLeft * dt;
      spring.right += spring.vRight * dt;

      const curW = Math.max(24, spring.right - spring.left);
      const vMid = (spring.vLeft + spring.vRight) * 0.5;
      const speed = Math.abs(vMid);
      const scaleY = 1 - Math.min(0.16, speed * 0.016);

      const leadR = Math.min(28, 22 + speed * 0.80);
      const trailR = Math.max(10, 22 - speed * 1.30);
      const leftR = vMid >= 0 ? trailR : leadR;
      const rightR = vMid >= 0 ? leadR : trailR;

      const sheenX = Math.max(26, Math.min(74, 50 + vMid * 2.4));
      navLens.style.setProperty('--drop-sheen-x', sheenX.toFixed(1) + '%');
      navLens.style.width = curW.toFixed(2) + 'px';
      navLens.style.transform = `translate3d(${spring.left.toFixed(2)}px, 0, 0) scaleY(${scaleY.toFixed(4)})`;
      navLens.style.borderRadius = `${leftR.toFixed(1)}px ${rightR.toFixed(1)}px ${rightR.toFixed(1)}px ${leftR.toFixed(1)}px`;

      const settled =
        Math.abs(spring.targetLeft - spring.left) < 0.08 &&
        Math.abs(spring.targetRight - spring.right) < 0.08 &&
        Math.abs(spring.vLeft) < 0.02 &&
        Math.abs(spring.vRight) < 0.02;

      if (settled) {
        spring.left = spring.targetLeft;
        spring.right = spring.targetRight;
        spring.vLeft = 0;
        spring.vRight = 0;
        spring.lastTime = 0;
        navLens.style.setProperty('--drop-sheen-x', '50%');
        navLens.style.width = (spring.right - spring.left).toFixed(2) + 'px';
        navLens.style.transform = `translate3d(${spring.left.toFixed(2)}px, 0, 0) scaleY(1)`;
        navLens.style.borderRadius = '999px';
        spring.rafId = null;
      } else {
        spring.rafId = requestAnimationFrame(tickSpring);
      }
    }

    function targetLens(el, immediate) {
      if (!el) {
        navLens.classList.remove('is-visible');
        return;
      }
      spring.targetLeft = el.offsetLeft;
      spring.targetRight = el.offsetLeft + el.offsetWidth;

      if (immediate || !spring.initialized) {
        spring.left = spring.targetLeft;
        spring.right = spring.targetRight;
        spring.vLeft = 0;
        spring.vRight = 0;
        spring.lastTime = 0;
        spring.initialized = true;
        navLens.style.setProperty('--drop-sheen-x', '50%');
        navLens.style.width = (spring.right - spring.left).toFixed(2) + 'px';
        navLens.style.transform = `translate3d(${spring.left.toFixed(2)}px, 0, 0) scaleY(1)`;
        navLens.style.borderRadius = '999px';
        navLens.classList.add('is-visible');
        return;
      }

      navLens.classList.add('is-visible');
      if (!spring.rafId) {
        spring.lastTime = 0;
        spring.rafId = requestAnimationFrame(tickSpring);
      }
    }

    setActiveNav = function (el, immediate) {
      links.forEach(function (lnk) {
        lnk.classList.toggle('is-active', lnk === el);
      });
      activeLink = el || null;
      targetLens(activeLink, immediate);
    };

    if (activeLink) {
      requestAnimationFrame(function () {
        targetLens(activeLink, true);
      });
    }

    links.forEach(function (link) {
      link.addEventListener('mouseenter', function () {
        targetLens(link, false);
      });
      link.addEventListener('focus', function () {
        targetLens(link, false);
      });
    });

    navWrap.addEventListener('mouseleave', function () {
      targetLens(activeLink, false);
    });

    window.addEventListener('resize', function () {
      if (activeLink) targetLens(activeLink, true);
    });
  }

  // 5. Cursor-Tracking Specular Highlight on Glass Surfaces (Persistent Chrome)
  function attachSpecular(el) {
    if (!el || el.dataset.specularBound) return;
    el.dataset.specularBound = '1';
    el.addEventListener('pointermove', function (e) {
      const rect = el.getBoundingClientRect();
      const px = (((e.clientX - rect.left) / Math.max(1, rect.width)) * 100).toFixed(1);
      const py = (((e.clientY - rect.top) / Math.max(1, rect.height)) * 100).toFixed(1);
      el.style.setProperty('--mx', px + '%');
      el.style.setProperty('--my', py + '%');
    }, { passive: true });
  }
  document.querySelectorAll('.glass-nav, .profile-sidebar, .pdf-modal-window, .img-modal-box, .mobile-drawer-inner').forEach(attachSpecular);

  // 6. Left Sidebar Email Copy & QR Popover Touch Support
  const toastEl = document.getElementById('sidebarCopyToast');
  let toastTimer = null;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-shown');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('is-shown');
    }, 2000);
  }

  function copyWithFallback(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () {
        return legacyCopy(text);
      });
    }
    return legacyCopy(text);
  }

  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) resolve(); else reject();
      } catch (err) {
        reject(err);
      }
    });
  }

  document.querySelectorAll('[data-copy-email]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      const email = btn.getAttribute('data-copy-email') || '';
      copyWithFallback(email).then(function () {
        showToast('Copied: ' + email);
        if (btn.classList.contains('copy-mini-btn')) {
          const orig = btn.textContent;
          btn.textContent = 'Copied';
          setTimeout(function () { btn.textContent = orig; }, 1400);
        }
      }).catch(function () {
        showToast(email);
      });
    });
  });

  const popoverTriggers = Array.from(document.querySelectorAll('.contact-trigger.has-popover'));
  function closeAllPopovers() {
    popoverTriggers.forEach(function (t) {
      t.classList.remove('is-open');
      const b = t.querySelector('[data-popover-toggle]');
      if (b) b.setAttribute('aria-expanded', 'false');
    });
  }

  document.querySelectorAll('[data-popover-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      const parent = btn.closest('.contact-trigger');
      if (!parent) return;
      const willOpen = !parent.classList.contains('is-open');
      closeAllPopovers();
      if (willOpen) {
        parent.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });

  document.addEventListener('click', function (e) {
    if (!e.target.closest('.contact-trigger.has-popover')) {
      closeAllPopovers();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeAllPopovers();
  });

  // 7-9. Dynamic Content-Column Interactions (Re-initialized after PJAX swaps)
  const imgModal = document.getElementById('pubImgModal');
  const imgEl = document.getElementById('pubImgEl');
  const imgTitle = document.getElementById('pubImgTitle');

  function closeImgModal() {
    if (!imgModal) return;
    imgModal.classList.remove('is-open');
    imgModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  if (imgModal && imgEl) {
    imgModal.querySelectorAll('[data-img-close]').forEach(function (el) {
      el.addEventListener('click', closeImgModal);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && imgModal.classList.contains('is-open')) {
        closeImgModal();
      }
    });
  }

  function initContentColumn(scope) {
    const container = scope || document.getElementById('contentColumn') || document;

    container.querySelectorAll('.glass-panel').forEach(attachSpecular);

    // Publication Abstract / BibTeX Drawers
    container.querySelectorAll('[data-toggle-target]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-toggle-target');
        const target = document.getElementById(id);
        if (!target) return;
        const willShow = target.hasAttribute('hidden');
        if (willShow) {
          target.removeAttribute('hidden');
          btn.classList.add('is-active');
        } else {
          target.setAttribute('hidden', '');
          btn.classList.remove('is-active');
        }
      });
    });

    // Copy Buttons (BibTeX)
    container.querySelectorAll('[data-copy-text]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const text = btn.getAttribute('data-copy-text') || '';
        const orig = btn.textContent;
        copyWithFallback(text).then(function () {
          btn.textContent = 'Copied';
          setTimeout(function () { btn.textContent = orig; }, 1500);
        }).catch(function () {
          btn.textContent = 'Failed';
          setTimeout(function () { btn.textContent = orig; }, 1500);
        });
      });
    });

    // Publication & Project Figure Lightbox Triggers
    if (imgModal && imgEl) {
      container.querySelectorAll('[data-zoom-img]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          imgEl.src = btn.getAttribute('data-zoom-img');
          imgEl.alt = btn.getAttribute('data-zoom-title') || '';
          if (imgTitle) imgTitle.textContent = btn.getAttribute('data-zoom-title') || '';
          imgModal.classList.add('is-open');
          imgModal.setAttribute('aria-hidden', 'false');
          document.body.style.overflow = 'hidden';
        });
      });
    }
  }

  initContentColumn(document.getElementById('contentColumn') || document);

  // 9b. Zero-Flash Smooth PJAX Navigation + Hover Prefetch
  (function initSmoothPjax() {
    const contentCol = document.getElementById('contentColumn');
    if (!contentCol || !window.fetch || !window.DOMParser || !window.history || !history.pushState) return;

    const prefetchCache = new Map();
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let navSeq = 0;

    function normPath(pathname) {
      return String(pathname || '/').replace(/\/index\.html$/, '/') || '/';
    }

    function isEligibleLink(a) {
      if (!a || !a.href) return false;
      if (a.hasAttribute('download') || a.hasAttribute('data-no-pjax')) return false;
      const target = a.getAttribute('target');
      if (target && target !== '_self') return false;
      let url;
      try { url = new URL(a.href, window.location.href); } catch (_) { return false; }
      if (url.origin !== window.location.origin) return false;
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
      if (/\.(pdf|zip|png|jpe?g|gif|webp|svg|css|js|xml|json)$/i.test(url.pathname)) return false;
      if (normPath(url.pathname) === normPath(window.location.pathname) && url.search === window.location.search) {
        return false;
      }
      return true;
    }

    function fetchHtml(href) {
      const key = href.split('#')[0];
      if (prefetchCache.has(key)) return prefetchCache.get(key);
      if (prefetchCache.size >= 16) {
        const firstKey = prefetchCache.keys().next().value;
        prefetchCache.delete(firstKey);
      }
      const p = fetch(key, { credentials: 'same-origin' })
        .then(function (res) {
          const ct = res.headers.get('content-type') || '';
          if (!res.ok || (ct && !ct.includes('text/html'))) {
            throw new Error('Non-HTML response');
          }
          return res.text();
        })
        .catch(function (err) {
          prefetchCache.delete(key);
          throw err;
        });
      prefetchCache.set(key, p);
      return p;
    }

    function syncNavByPath(pathname) {
      const targetPath = normPath(pathname);
      if (navWrap) {
        const navLinks = Array.from(navWrap.querySelectorAll('.nav-link'));
        const matched = navLinks.find(function (lnk) {
          try { return normPath(new URL(lnk.href, window.location.href).pathname) === targetPath; } catch (_) { return false; }
        }) || null;
        setActiveNav(matched, false);
      }
      if (drawer) {
        drawer.querySelectorAll('.mobile-nav-link').forEach(function (lnk) {
          let match = false;
          try { match = normPath(new URL(lnk.href, window.location.href).pathname) === targetPath; } catch (_) {}
          lnk.classList.toggle('is-active', match);
        });
      }
    }

    function sleep(ms) {
      return new Promise(function (resolve) { setTimeout(resolve, ms); });
    }

    async function navigateTo(targetUrl, push) {
      const seq = ++navSeq;
      closeMobileDrawer();
      closeAllPopovers();
      closeImgModal();

      syncNavByPath(targetUrl.pathname);

      if (!reducedMotion) {
        contentCol.classList.remove('is-entering');
        contentCol.classList.add('is-leaving');
      }

      try {
        const results = await Promise.all([
          fetchHtml(targetUrl.href),
          reducedMotion ? Promise.resolve() : sleep(140)
        ]);
        if (seq !== navSeq) return;

        const doc = new DOMParser().parseFromString(results[0], 'text/html');
        const nextCol = doc.getElementById('contentColumn');
        if (!nextCol) {
          window.location.href = targetUrl.href;
          return;
        }

        if (!reducedMotion) {
          contentCol.classList.add('is-entering');
          contentCol.classList.remove('is-leaving');
        }

        contentCol.innerHTML = nextCol.innerHTML;
        document.title = doc.title || document.title;
        if (doc.body && doc.body.className) {
          document.body.className = doc.body.className;
        }

        if (push) {
          history.pushState({ pjax: true }, '', targetUrl.href);
        }

        if (targetUrl.hash) {
          const anchor = document.getElementById(decodeURIComponent(targetUrl.hash.slice(1)));
          if (anchor) anchor.scrollIntoView({ behavior: 'auto' });
          else window.scrollTo({ top: 0, behavior: 'auto' });
        } else {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }

        initContentColumn(contentCol);

        if (!reducedMotion) {
          contentCol.getBoundingClientRect();
          requestAnimationFrame(function () {
            if (seq !== navSeq) return;
            contentCol.classList.remove('is-entering');
          });
        }
      } catch (_) {
        if (seq === navSeq) {
          window.location.href = targetUrl.href;
        }
      }
    }

    document.addEventListener('pointerenter', function (e) {
      if (!e.target || !e.target.closest) return;
      const a = e.target.closest('a');
      if (isEligibleLink(a)) fetchHtml(a.href).catch(function () {});
    }, true);

    document.addEventListener('focusin', function (e) {
      if (!e.target || !e.target.closest) return;
      const a = e.target.closest('a');
      if (isEligibleLink(a)) fetchHtml(a.href).catch(function () {});
    }, true);

    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (!e.target || !e.target.closest) return;
      const a = e.target.closest('a');
      if (!isEligibleLink(a)) return;
      e.preventDefault();
      navigateTo(new URL(a.href, window.location.href), true);
    });

    window.addEventListener('popstate', function () {
      navigateTo(new URL(window.location.href), false);
    });
  })();

  // 10. Browser-Compiled Customizable CV PDF Builder
  const payloadEl = document.getElementById('cvExportPayload');
  const pdfModal = document.getElementById('cvPdfModal');
  const openModalBtn = document.getElementById('openPdfModalBtn');
  const treeEl = document.getElementById('pdfSectionsTree');
  const livePreviewEl = document.getElementById('cvLivePreview');
  const printDocEl = document.getElementById('cvPrintDocument');
  const compileBtn = document.getElementById('compilePrintPdfBtn');
  const optBio = document.getElementById('optIncludeBio');
  const optLogos = document.getElementById('optIncludeLogos');
  const optCompact = document.getElementById('optCompact');
  const presetAcademicBtn = document.getElementById('presetAcademicBtn');
  const presetAllBtn = document.getElementById('presetAllBtn');

  if (payloadEl && pdfModal && treeEl && livePreviewEl) {
    const cvData = JSON.parse(payloadEl.textContent || '{}');

    const sectionDefs = [
      { key: 'education', label: 'Education', defaultEnabled: true, itemLabel: (x) => `${x.degree} — ${x.school}` },
      { key: 'honors', label: 'Honors', defaultEnabled: true, itemLabel: (x) => x.textRaw },
      { key: 'publications', label: 'Publications', defaultEnabled: true, itemLabel: (x) => x.title },
      { key: 'internships', label: 'Intern & Collaboration', defaultEnabled: true, itemLabel: (x) => [x.organization, x.role].filter(Boolean).join(' — ') },
      { key: 'services', label: 'Services', defaultEnabled: true, itemLabel: (x) => [x.role, x.venue || x.textRaw].filter(Boolean).join(', ') },
      { key: 'teaching', label: 'Teaching', defaultEnabled: true, itemLabel: (x) => `${x.role}${x.course ? ', ' + x.course : ''}` },
      { key: 'prizes', label: 'Prizes & Awards', defaultEnabled: true, itemLabel: (x) => x.textRaw },
      { key: 'projects', label: 'Projects', defaultEnabled: false, itemLabel: (x) => x.title }
    ];

    const state = { sections: {}, items: {} };

    sectionDefs.forEach(function (sec) {
      const arr = cvData[sec.key] || [];
      state.sections[sec.key] = sec.defaultEnabled && arr.length > 0;
      arr.forEach(function (item) {
        state.items[item.id] = sec.defaultEnabled;
      });
    });

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function formatPdfLinks(linksObj) {
      if (!linksObj || typeof linksObj !== 'object') return '';
      const parts = [];
      Object.keys(linksObj).forEach(function (label) {
        const href = linksObj[label];
        if (href && String(href).trim() !== '') {
          parts.push(`[<a href="${escapeHtml(String(href).trim())}">${escapeHtml(label)}</a>]`);
        }
      });
      return parts.length ? ` <span class="cv-doc-links">${parts.join(' ')}</span>` : '';
    }

    function wrapPdfUrl(htmlText, url) {
      if (!url || String(url).trim() === '') return htmlText;
      return `<a href="${escapeHtml(String(url).trim())}">${htmlText}</a>`;
    }

    function buildControlsTree() {
      treeEl.innerHTML = '';
      sectionDefs.forEach(function (sec) {
        const arr = cvData[sec.key] || [];
        if (!arr.length) return;

        const block = document.createElement('div');
        block.className = 'pdf-sec-block';

        const head = document.createElement('div');
        head.className = 'pdf-sec-head';

        const secLabel = document.createElement('label');
        secLabel.className = 'check-row';
        const secCb = document.createElement('input');
        secCb.type = 'checkbox';
        secCb.checked = !!state.sections[sec.key];
        secCb.dataset.secKey = sec.key;

        const secSpan = document.createElement('span');
        secSpan.textContent = `${sec.label} (${arr.length})`;
        secLabel.appendChild(secCb);
        secLabel.appendChild(secSpan);

        const expandBtn = document.createElement('button');
        expandBtn.type = 'button';
        expandBtn.className = 'pdf-sec-toggle';
        expandBtn.textContent = 'Items ▾';

        head.appendChild(secLabel);
        head.appendChild(expandBtn);
        block.appendChild(head);

        const itemsBox = document.createElement('div');
        itemsBox.className = 'pdf-sec-items';
        itemsBox.hidden = true;

        arr.forEach(function (item) {
          const itemLabel = document.createElement('label');
          itemLabel.className = 'check-row';
          const itemCb = document.createElement('input');
          itemCb.type = 'checkbox';
          itemCb.checked = !!state.items[item.id];
          itemCb.dataset.itemId = item.id;
          itemCb.dataset.parentSec = sec.key;

          const txt = document.createElement('span');
          const rawLabel = sec.itemLabel(item) || '';
          txt.textContent = rawLabel.length > 62 ? rawLabel.slice(0, 62) + '…' : rawLabel;

          itemLabel.appendChild(itemCb);
          itemLabel.appendChild(txt);
          itemsBox.appendChild(itemLabel);

          itemCb.addEventListener('change', function () {
            state.items[item.id] = itemCb.checked;
            const anyChecked = arr.some(function (it) { return state.items[it.id]; });
            state.sections[sec.key] = anyChecked;
            secCb.checked = anyChecked;
            renderCompiledCV();
          });
        });

        secCb.addEventListener('change', function () {
          state.sections[sec.key] = secCb.checked;
          arr.forEach(function (it) { state.items[it.id] = secCb.checked; });
          itemsBox.querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
            cb.checked = secCb.checked;
          });
          renderCompiledCV();
        });

        expandBtn.addEventListener('click', function () {
          itemsBox.hidden = !itemsBox.hidden;
          expandBtn.textContent = itemsBox.hidden ? 'Items ▾' : 'Hide ▴';
        });

        block.appendChild(itemsBox);
        treeEl.appendChild(block);
      });
    }

    function compileCvHtml() {
      const h = cvData.header || {};
      const includeBio = optBio ? optBio.checked : true;
      const includeLogos = optLogos ? optLogos.checked : true;

      const contactParts = [];
      if (h.email) contactParts.push(`<a href="mailto:${escapeHtml(h.email)}">${escapeHtml(h.email)}</a>`);
      if (h.website) contactParts.push(`<a href="${escapeHtml(h.website)}">${escapeHtml(h.website.replace(/^https?:\/\//, ''))}</a>`);
      if (h.location) contactParts.push(escapeHtml(h.location));

      let html = '';
      html += `<div class="cv-doc-header">`;
      html += `<h1 class="cv-doc-name">${escapeHtml(h.name)}${h.name_zh ? ' (' + escapeHtml(h.name_zh) + ')' : ''}</h1>`;
      if (h.role || h.affiliation) {
        html += `<div class="cv-doc-sub">${escapeHtml(h.role)}${h.role && h.affiliation ? ' · ' : ''}${escapeHtml(h.affiliation)}</div>`;
      }
      if (contactParts.length) {
        html += `<div class="cv-doc-contact">${contactParts.join(' &nbsp;|&nbsp; ')}</div>`;
      }
      html += `</div>`;

      if (includeBio && h.bio) {
        html += `<p class="cv-doc-bio">${escapeHtml(h.bio)}</p>`;
      }

      const selEdu = (cvData.education || []).filter((x) => state.sections.education && state.items[x.id]);
      if (selEdu.length) {
        html += `<div class="cv-doc-sec"><h2 class="cv-doc-sec-title">Education</h2>`;
        selEdu.forEach(function (ed) {
          html += `<div class="cv-doc-edu-row">`;
          if (includeLogos && ed.logo) {
            html += `<img src="${escapeHtml(ed.logo)}" alt="" class="cv-doc-edu-logo">`;
          }
          html += `<div class="cv-doc-edu-main">`;
          html += `<div class="cv-doc-line"><strong>${escapeHtml(ed.school)}</strong><span class="cv-doc-date">${escapeHtml(ed.period)}</span></div>`;
          html += `<div class="cv-doc-meta"><em>${escapeHtml(ed.degree)}</em>${ed.dept ? ', ' + escapeHtml(ed.dept) : ''}</div>`;
          if (ed.supervisorHtml) html += `<div class="cv-doc-meta">Supervisor: ${ed.supervisorHtml}</div>`;
          if (ed.detailsHtml) html += `<div class="cv-doc-meta">${ed.detailsHtml}</div>`;
          html += `</div></div>`;
        });
        html += `</div>`;
      }

      const selHon = (cvData.honors || []).filter((x) => state.sections.honors && state.items[x.id]);
      if (selHon.length) {
        html += `<div class="cv-doc-sec"><h2 class="cv-doc-sec-title">Honors</h2><ul class="cv-doc-list">`;
        selHon.forEach(function (it) {
          html += `<li><div class="cv-doc-list-row"><span>${it.textHtml}</span><span class="cv-doc-date">${escapeHtml(it.date)}</span></div></li>`;
        });
        html += `</ul></div>`;
      }

      const selPub = (cvData.publications || []).filter((x) => state.sections.publications && state.items[x.id]);
      if (selPub.length) {
        html += `<div class="cv-doc-sec"><h2 class="cv-doc-sec-title">Publications</h2><ul class="cv-doc-list">`;
        selPub.forEach(function (p) {
          const venueStr = [p.venue, p.status ? `(${p.status})` : ''].filter(Boolean).join(' ');
          const titleHtml = wrapPdfUrl(`<strong>${escapeHtml(p.title)}</strong>`, p.url);
          const linksHtml = formatPdfLinks(p.links);
          html += `<li><div class="cv-doc-list-row"><span>${titleHtml}. ${p.authorsHtml}. <em>${escapeHtml(venueStr)}</em>${linksHtml}</span><span class="cv-doc-date">${escapeHtml(p.year)}</span></div></li>`;
        });
        html += `</ul></div>`;
      }

      const selInt = (cvData.internships || []).filter((x) => state.sections.internships && state.items[x.id]);
      if (selInt.length) {
        html += `<div class="cv-doc-sec"><h2 class="cv-doc-sec-title">Intern &amp; Collaboration</h2>`;
        selInt.forEach(function (it) {
          html += `<div class="cv-doc-edu-row">`;
          if (includeLogos && it.logo) {
            html += `<img src="${escapeHtml(it.logo)}" alt="" class="cv-doc-edu-logo">`;
          }
          html += `<div class="cv-doc-edu-main">`;
          const orgHtml = wrapPdfUrl(`<strong>${escapeHtml(it.organization)}</strong>`, it.url);
          const linksHtml = formatPdfLinks(it.links);
          html += `<div class="cv-doc-line"><span>${orgHtml}${linksHtml}</span><span class="cv-doc-date">${escapeHtml(it.period)}</span></div>`;
          if (it.role || it.dept) {
            html += `<div class="cv-doc-meta"><em>${escapeHtml(it.role)}</em>${it.role && it.dept ? ', ' : ''}${escapeHtml(it.dept)}</div>`;
          }
          if (it.descriptionHtml) {
            html += `<div class="cv-doc-meta">${it.descriptionHtml}</div>`;
          }
          html += `</div></div>`;
        });
        html += `</div>`;
      }

      const selSrv = (cvData.services || []).filter((x) => state.sections.services && state.items[x.id]);
      if (selSrv.length) {
        html += `<div class="cv-doc-sec"><h2 class="cv-doc-sec-title">Services</h2><ul class="cv-doc-list">`;
        selSrv.forEach(function (s) {
          const srvLabel = (s.role || s.venue)
            ? `<strong>${escapeHtml(s.role)}</strong>${s.role && s.venue ? ', ' : ''}${escapeHtml(s.venue)}`
            : (s.textHtml || '');
          const srvHead = wrapPdfUrl(srvLabel, s.url);
          const linksHtml = formatPdfLinks(s.links);
          html += `<li><div class="cv-doc-list-row"><span>${srvHead}${linksHtml}</span><span class="cv-doc-date">${escapeHtml(s.period)}</span></div>${s.descriptionHtml ? `<div class="cv-doc-meta">${s.descriptionHtml}</div>` : ''}</li>`;
        });
        html += `</ul></div>`;
      }

      const selTch = (cvData.teaching || []).filter((x) => state.sections.teaching && state.items[x.id]);
      if (selTch.length) {
        html += `<div class="cv-doc-sec"><h2 class="cv-doc-sec-title">Teaching</h2><ul class="cv-doc-list">`;
        selTch.forEach(function (t) {
          const tchLabel = `<strong>${escapeHtml(t.role)}</strong>${t.course ? ', ' + escapeHtml(t.course) : ''}${t.institution ? ' — ' + escapeHtml(t.institution) : ''}`;
          const tchHead = wrapPdfUrl(tchLabel, t.url);
          const linksHtml = formatPdfLinks(t.links);
          html += `<li><div class="cv-doc-list-row"><span>${tchHead}${linksHtml}</span><span class="cv-doc-date">${escapeHtml(t.period)}</span></div>${t.descriptionHtml ? `<div class="cv-doc-meta">${t.descriptionHtml}</div>` : ''}</li>`;
        });
        html += `</ul></div>`;
      }

      const selPrz = (cvData.prizes || []).filter((x) => state.sections.prizes && state.items[x.id]);
      if (selPrz.length) {
        html += `<div class="cv-doc-sec"><h2 class="cv-doc-sec-title">Prizes &amp; Awards</h2><ul class="cv-doc-list">`;
        selPrz.forEach(function (it) {
          html += `<li><div class="cv-doc-list-row"><span>${it.textHtml}</span><span class="cv-doc-date">${escapeHtml(it.date)}</span></div></li>`;
        });
        html += `</ul></div>`;
      }

      const selPrj = (cvData.projects || []).filter((x) => state.sections.projects && state.items[x.id]);
      if (selPrj.length) {
        html += `<div class="cv-doc-sec"><h2 class="cv-doc-sec-title">Projects</h2><ul class="cv-doc-list">`;
        selPrj.forEach(function (pr) {
          const titleHtml = wrapPdfUrl(`<strong>${escapeHtml(pr.title)}</strong>`, pr.url);
          const linksHtml = formatPdfLinks(pr.links);
          html += `<li><div class="cv-doc-list-row"><span>${titleHtml}${linksHtml}</span><span class="cv-doc-date">${escapeHtml(pr.period)}</span></div>${pr.overviewHtml ? `<div class="cv-doc-meta">${pr.overviewHtml}</div>` : ''}</li>`;
        });
        html += `</ul></div>`;
      }

      return html;
    }

    function renderCompiledCV() {
      const compact = optCompact && optCompact.checked;
      livePreviewEl.classList.toggle('is-compact', !!compact);
      const html = compileCvHtml();
      livePreviewEl.innerHTML = html;
      if (printDocEl) {
        printDocEl.innerHTML = `<div class="a4-sheet${compact ? ' is-compact' : ''}">${html}</div>`;
      }
    }

    function openPdfModal() {
      buildControlsTree();
      renderCompiledCV();
      pdfModal.classList.add('is-open');
      pdfModal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    }

    function closePdfModal() {
      pdfModal.classList.remove('is-open');
      pdfModal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }

    if (openModalBtn) openModalBtn.addEventListener('click', openPdfModal);
    pdfModal.querySelectorAll('[data-modal-close]').forEach(function (el) {
      el.addEventListener('click', closePdfModal);
    });

    [optBio, optLogos, optCompact].forEach(function (el) {
      if (el) el.addEventListener('change', renderCompiledCV);
    });

    if (presetAcademicBtn) {
      presetAcademicBtn.addEventListener('click', function () {
        if (optCompact) optCompact.checked = true;
        sectionDefs.forEach(function (sec) {
          const arr = cvData[sec.key] || [];
          const keep = ['education', 'honors', 'publications', 'internships', 'services', 'teaching'].includes(sec.key);
          state.sections[sec.key] = keep && arr.length > 0;
          arr.forEach(function (it, idx) {
            if (sec.key === 'prizes') {
              state.sections.prizes = arr.length > 0;
              state.items[it.id] = idx < 4;
            } else {
              state.items[it.id] = keep;
            }
          });
        });
        buildControlsTree();
        renderCompiledCV();
      });
    }

    if (presetAllBtn) {
      presetAllBtn.addEventListener('click', function () {
        if (optCompact) optCompact.checked = false;
        sectionDefs.forEach(function (sec) {
          const arr = cvData[sec.key] || [];
          state.sections[sec.key] = arr.length > 0;
          arr.forEach(function (it) { state.items[it.id] = true; });
        });
        buildControlsTree();
        renderCompiledCV();
      });
    }

    if (compileBtn) {
      compileBtn.addEventListener('click', function () {
        renderCompiledCV();
        const prevTitle = document.title;
        const nameSlug = (cvData.header && cvData.header.name ? cvData.header.name : 'CV').replace(/\s+/g, '_');
        document.title = `${nameSlug}_CV`;
        window.print();
        setTimeout(function () { document.title = prevTitle; }, 400);
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && pdfModal.classList.contains('is-open')) {
        closePdfModal();
      }
    });

    renderCompiledCV();
  }
})();
