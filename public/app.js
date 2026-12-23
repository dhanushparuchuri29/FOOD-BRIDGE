(async () => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem('fb-' + k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem('fb-' + k, JSON.stringify(v)); return true; } catch { return false; } };
  const rupees = (n) => '₹' + n.toLocaleString('en-IN');
  const src = (img, w) => /^data:image\//.test(img) ? img : `https://images.unsplash.com/photo-${encodeURIComponent(img)}?auto=format&fit=crop&q=65&w=${w}`;
  const morph = (fn) => {
    if (!document.startViewTransition || calm || document.hidden) return fn();
    const v = document.startViewTransition(fn);
    [v.ready, v.finished].forEach((p) => p.catch(() => {})); // a newer transition may replace this one
  };

  // ---------- Data ----------
  // Everything shared lives on the server. Only the cart, area and student switch stay in this browser.
  const api = async (url, body) => {
    let res, data;
    try {
      res = await fetch('/api/' + url, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      data = await res.json();
    } catch { throw new Error('Can’t reach the FoodBridge server. Check that it is running.'); }
    if (!res.ok) throw new Error(data.error || 'Something went wrong. Try again.');
    return data;
  };
  let S = { me: null, listings: [], composters: [] }, offline = '';
  try { S = await api('state'); } catch (e) { offline = e.message; }
  let cart = load('cart', {});
  let area = AREAS[load('area', '')] ? load('area') : (S.me?.area || 'MG Road');
  const away = (p) => { const [ax, ay] = AREAS[area]; return Math.max(.3, Math.hypot(p.x - ax, p.y - ay)); };
  const all = () => S.listings.map((l) => ({ ...l, km: away(l) })).filter((l) => l.ends > Date.now());
  const composters = () => S.composters.map((c) => ({ ...c, km: away(c) })).sort((a, b) => b.own - a.own || a.km - b.km);
  const find = (id) => all().find((l) => l.id === id);
  const count = () => Object.values(cart).reduce((a, b) => a + b, 0);
  // Food that sold out or expired leaves the cart.
  const tidyCart = () => {
    if (offline) return;
    Object.entries(cart).forEach(([id, q]) => { const l = find(id); if (!l || l.left < 1) delete cart[id]; else cart[id] = Math.min(q, l.left); });
    save('cart', cart);
  };
  tidyCart();
  const redraw = []; // parts of the page to update when the server has news
  const reload = async () => {
    const old = JSON.stringify(S);
    S = await api('state'); offline = '';
    if (JSON.stringify(S) !== old) { tidyCart(); refresh(); redraw.forEach((f) => f()); }
  };
  setInterval(() => { if (!document.hidden) reload().catch(() => {}); }, 6000);

  // ---------- Shared pieces ----------
  const timer = (l) => `<span class="time" data-ends="${l.ends}" data-total="${l.total}"><i></i><b></b></span>`;
  const cost = (l) => l.type === 'sell' ? `<b>${rupees(l.pay)}</b> <s>${rupees(l.price)}</s>` : `<b>${{ free: 'Free', feed: 'Free, animals only', compost: 'For composting' }[l.type]}</b>`;
  const stepper = (l) => {
    if (l.left < 1) return '<span class="gone">All taken</span>';
    if (l.own) return '<span class="gone">Your listing</span>';
    const q = cart[l.id] || 0;
    return q ? `<span class="step"><button data-dec="${l.id}" aria-label="Remove one ${esc(l.name)}">−</button><b>${q}</b><button data-add="${l.id}" aria-label="Add one ${esc(l.name)}"${q >= l.left ? ' disabled' : ''}>+</button></span>`
      : `<button class="add" data-add="${l.id}" aria-label="Add ${esc(l.name)}">Add</button>`;
  };
  const when = (t) => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const dot = (l) => l.type === 'compost' ? '' : `<i class="veg${l.veg ? '' : ' non'}" role="img" aria-label="${l.veg ? 'Veg' : 'Non-veg'}"></i>`;
  const card = (l, named) => `<article class="card"${named ? ` style="view-transition-name:c-${l.id}"` : ''}>
    <button class="pic" data-open="${l.id}" aria-label="See ${esc(l.name)}"><img src="${src(l.img, 500)}" alt="" loading="lazy">${timer(l)}${l.rescue ? '<em>Rescue now</em>' : ''}</button>
    <div class="info"><h3>${dot(l)}${esc(l.name)}</h3>
    <p>${esc(l.by)}, ${l.km.toFixed(1)} km. ${l.type === 'compost' ? `${l.kg} kg, one pick-up` : `${l.left} left`}</p>${l.toName ? `<p>Meant for ${esc(l.toName)}</p>` : ''}
    <div class="buy"><span class="cost">${cost(l)}</span><span data-act="${l.id}">${stepper(l)}</span></div></div></article>`;

  const tick = () => {
    const now = Date.now();
    $$('[data-ends]').forEach((el) => {
      const ms = Math.max(0, el.dataset.ends - now), m = Math.floor(ms / 60e3);
      $('b', el).textContent = m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m left` : `${m}m ${String(Math.floor(ms / 1e3) % 60).padStart(2, '0')}s left`;
      $('i', el).style.transform = `scaleX(${Math.min(1, ms / el.dataset.total)})`;
      el.classList.toggle('soon', m < 60);
    });
  };
  setInterval(tick, 1000);

  let toastTimer;
  const toast = (t) => { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 2600); };

  const refresh = () => {
    const n = count();
    $$('.cart-n').forEach((el) => { el.textContent = n; el.hidden = !n; });
    $$('[data-act]').forEach((el) => { const l = find(el.dataset.act); if (l) el.innerHTML = stepper(l); });
    drawCart();
  };
  const setQty = (id, d) => {
    const l = find(id);
    const q = Math.min((cart[id] || 0) + d, l ? l.left : 0);
    if (q > 0) cart[id] = q; else delete cart[id];
    save('cart', cart); refresh();
  };
  const fly = (id, from) => {
    const l = find(id), target = $('#open-cart').getBoundingClientRect();
    if (calm || !l) return;
    const pic = document.createElement('img');
    pic.src = src(l.img, 500); pic.className = 'fly'; pic.alt = '';
    const r = from.getBoundingClientRect(), x = r.left + r.width / 2 - 30, y = r.top - 20;
    pic.style.left = x + 'px'; pic.style.top = y + 'px';
    ($('dialog[open]') || document.body).append(pic);
    const dx = target.left + 10 - x, dy = target.top - 5 - y;
    pic.animate([{ transform: 'none' }, { transform: `translate(${dx * .5}px,${Math.min(dy, 0) * .6 - 70}px) scale(.8) rotate(120deg)`, offset: .5 }, { transform: `translate(${dx}px,${dy}px) scale(.25) rotate(300deg)`, opacity: .6 }], { duration: 650, easing: 'cubic-bezier(.4,0,.5,1)' })
      .onfinish = () => { pic.remove(); $('#open-cart').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.14)' }, { transform: 'scale(1)' }], 260); };
  };

  // ---------- Food detail ----------
  const detail = $('#detail');
  const openFood = (id) => {
    const l = find(id); if (!l) return;
    detail.innerHTML = `<button class="x" data-close aria-label="Close">×</button><img src="${src(l.img, 1000)}" alt=""><div class="d-body">
      <h2>${dot(l)}${esc(l.name)}</h2><p>${esc(l.about)}</p>
      ${timer(l)}
      <dl><div><dt>From</dt><dd>${esc(l.by)}</dd></div><div><dt>Distance</dt><dd>${l.km.toFixed(1)} km from ${area}</dd></div>${l.storage ? `<div><dt>Stored</dt><dd>${STORAGE[l.storage].label}</dd></div><div><dt>Cooked</dt><dd>${when(l.cooked)}</dd></div>` : ''}${l.type === 'compost' ? `<div><dt>Waste</dt><dd>${esc(l.waste)}, ${l.kg} kg</dd></div>` : `<div><dt>Left</dt><dd>${l.left} of ${l.qty}</dd></div>`}</dl>
      <div class="buy"><span class="cost">${cost(l)}</span><span data-act="${l.id}">${stepper(l)}</span></div>
      ${l.type === 'feed' ? '<p class="small">Only registered shelters can collect animal feed.</p>' : ''}${l.type === 'compost' ? '<p class="small">Not safe to eat or feed to animals. Only registered composters can collect it.</p>' : ''}</div>`;
    detail.showModal(); tick();
  };

  // ---------- Cart ----------
  const drawer = $('#cart');
  const choice = { how: 'Delivery', pay: 'UPI' };
  function drawCart() {
    const rows = Object.entries(cart).map(([id, q]) => ({ l: find(id), q })).filter((r) => r.l);
    const total = rows.reduce((a, r) => a + r.l.pay * r.q, 0), menu = rows.reduce((a, r) => a + r.l.price * r.q, 0);
    const radio = (name, opts) => opts.map((o) => `<label><input type="radio" name="${name}" value="${o}"${choice[name] === o ? ' checked' : ''}><span>${o}</span></label>`).join('');
    $('#cart-body').innerHTML = !rows.length ? '<div class="empty"><p>Your cart is empty.</p><a class="btn" href="index.html#food">Browse food</a></div>' : `
      <ul class="lines">${rows.map(({ l }) => `<li><img src="${src(l.img, 160)}" alt=""><div><b>${esc(l.name)}</b><span>${l.pay ? rupees(l.pay) : 'Free'}</span></div><span data-act="${l.id}">${stepper(l)}</span></li>`).join('')}</ul>
      <fieldset class="seg"><legend>How you’ll get it</legend>${radio('how', ['Delivery', 'Pick up'])}</fieldset>
      ${total ? `<fieldset class="seg"><legend>Payment</legend>${radio('pay', ['UPI', 'Cash'])}</fieldset>` : ''}
      ${rows.some((r) => r.l.type === 'feed') ? '<p class="small">Your cart has animal feed. Only registered shelters can collect it.</p>' : ''}
      ${rows.some((r) => r.l.type === 'compost') ? '<p class="small">Your cart has food waste for composting. It is not safe to eat. Only registered composters can collect it.</p>' : ''}
      <dl class="sum"><div><dt>Menu price</dt><dd>${rupees(menu)}</dd></div><div><dt>You save</dt><dd>${rupees(menu - total)}</dd></div><div class="tot"><dt>To pay</dt><dd>${rupees(total)}</dd></div></dl>
      ${S.me ? '<button class="btn full" id="place">Place order</button>' : '<a class="btn full" href="login.html?next=index.html">Log in to order</a>'}<p class="small">${total ? 'You pay the kitchen when you get the food.' : 'There is nothing to pay.'}</p>`;
  }
  $('#open-cart').addEventListener('click', () => { drawCart(); drawer.showModal(); });
  drawer.addEventListener('change', (e) => { if (e.target.name in choice) choice[e.target.name] = e.target.value; });

  const placeOrder = async () => {
    const button = $('#place'); button.disabled = true;
    try {
      await api('orders', { how: choice.how, pay: choice.pay, items: Object.entries(cart).map(([id, q]) => ({ id, q })) });
      cart = {}; save('cart', cart); location.href = 'orders.html';
    } catch (e) { toast(e.message); button.disabled = false; reload().catch(() => {}); }
  };

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-add],[data-dec],[data-open],[data-close],#place');
    if (e.target.tagName === 'DIALOG') return e.target.close();
    if (!t) return;
    if (t.dataset.add) { const a = !cart[t.dataset.add]; if (a) fly(t.dataset.add, t); setQty(t.dataset.add, 1); }
    else if (t.dataset.dec) setQty(t.dataset.dec, -1);
    else if (t.dataset.open) openFood(t.dataset.open);
    else if (t.id === 'place') placeOrder();
    else t.closest('dialog').close();
  });

  // ---------- Header ----------
  // The hero runs underneath the glass bar, so the page needs the bar's real height.
  const measure = () => document.documentElement.style.setProperty('--top', $('.top').offsetHeight + 'px');
  measure(); addEventListener('resize', measure); document.fonts?.ready.then(measure);
  const account = $('.links a[href="login.html"]');
  if (S.me) account.lastChild.textContent = 'Account';
  if (offline) toast(offline);
  const areaSel = $('#area');
  areaSel.innerHTML = Object.keys(AREAS).map((a) => `<option${a === area ? ' selected' : ''}>${a}</option>`).join('');
  areaSel.addEventListener('change', () => { area = areaSel.value; save('area', area); refresh(); if (drawHome) morph(drawHome); });

  // ---------- Home ----------
  let drawHome;
  if ($('#grid')) {
    const params = new URLSearchParams(location.search);
    const state = { q: params.get('q') || '', cat: '', type: '', veg: false, km: 10, sort: 'soon', student: load('student', false) };
    const search = $('#q'); search.value = state.q;
    $('#student').checked = state.student;
    $('#cats').innerHTML = CATS.map(([n, i]) => `<button data-cat="${esc(n)}" aria-pressed="false"><img src="${src(i, 240)}" alt="">${esc(n)}</button>`).join('');

    drawHome = () => {
      const words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      const sorts = { soon: (a, b) => a.ends - b.ends, near: (a, b) => a.km - b.km, cheap: (a, b) => a.pay - b.pay };
      const list = all().filter((l) => (state.type === 'compost' || l.type !== 'compost') && l.km <= state.km && (!state.cat || l.cat === state.cat) && (!state.type || l.type === state.type) && (!state.veg || (l.veg && l.type !== 'feed' && l.type !== 'compost'))
        && words.every((w) => `${l.name} ${l.by} ${l.cat} ${l.about}`.toLowerCase().includes(w)))
        .sort((a, b) => (!!b.rescue - !!a.rescue) || (state.student ? (b.type === 'sell') - (a.type === 'sell') : 0) || sorts[state.sort](a, b));
      $('#grid').innerHTML = list.map((l) => card(l, true)).join('') || '<div class="empty"><p>Nothing matches. Try a wider distance or clear the filters.</p><button class="btn" id="clear">Clear filters</button></div>';
      $('#found').textContent = `${list.length} ${list.length === 1 ? 'listing' : 'listings'} near ${area}`;
      $$('[data-cat]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.cat === state.cat));
      $$('[data-type]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.type === state.type));
      $('#veg').setAttribute('aria-pressed', state.veg);
      tick();
    };
    const go = (patch) => { Object.assign(state, patch); morph(drawHome); };
    let wait;
    search.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => { state.q = search.value.trim(); drawHome(); }, 120); });
    $('#search').addEventListener('submit', (e) => { e.preventDefault(); go({ q: search.value.trim() }); $('#food').scrollIntoView(); });
    $('#cats').addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (b) go({ cat: state.cat === b.dataset.cat ? '' : b.dataset.cat }); });
    $$('[data-type]').forEach((b) => b.addEventListener('click', () => go({ type: state.type === b.dataset.type ? '' : b.dataset.type })));
    $('#veg').addEventListener('click', () => go({ veg: !state.veg }));
    $('#km').addEventListener('change', (e) => go({ km: +e.target.value }));
    $('#sort').addEventListener('change', (e) => go({ sort: e.target.value }));
    $('#student').addEventListener('change', (e) => { save('student', e.target.checked); go({ student: e.target.checked }); });
    $('#grid').addEventListener('click', (e) => { if (e.target.id === 'clear') { search.value = ''; $('#km').value = 10; go({ q: '', cat: '', type: '', veg: false, km: 10 }); } });
    drawHome(); redraw.push(() => morph(drawHome));
    setInterval(() => { const live = new Set(all().map((l) => l.id)); if ($$('#grid [data-open]').some((b) => !live.has(b.dataset.open))) morph(drawHome); }, 5000);
    if (state.q) $('#food').scrollIntoView();

    // Hero: slides through every meal that is available right now. Sold-out and expired food drops off, new food joins.
    const meals = () => all().filter((l) => ['sell', 'free'].includes(l.type) && l.left > 0).sort((a, b) => (!!b.rescue - !!a.rescue) || a.ends - b.ends);
    const HOT = ['Biryani', 'South Indian', 'Thali', 'Curries', 'Snacks'];
    const copy = $('#copy'), tabs = $('#tabs'), media = $('#media'), stageEl = $('.stage');
    let dishes = [], now = 0, many = 1, holdUntil = 0;
    const hold = () => { holdUntil = Date.now() + 12000; }; // pause for a while after someone interacts
    const line = () => {
      const b = $(`[data-tab="${now}"]`, tabs); if (!b) return;
      $('i', tabs).style.transform = `translateX(${b.offsetLeft}px) scaleX(${b.offsetWidth})`;
      tabs.scrollTo({ left: b.offsetLeft - (tabs.clientWidth - b.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
    };
    const photo = (i) => { const m = media.children[(i + dishes.length) % dishes.length]; if (!m.src) m.src = m.dataset.src; };
    const show = (i, back) => {
      const n = dishes.length, old = media.children[now];
      now = (i + n) % n; many = 1;
      const l = dishes[now], next = media.children[now];
      photo(now); photo(now + 1); // load one ahead, not all at once
      $$('img', media).forEach((m) => m.classList.remove('was'));
      if (old !== next) {
        // Place the new photo on the side it slides in from, then let it move.
        next.classList.toggle('left', !!back); void next.offsetWidth;
        old.classList.remove('on'); old.classList.add('was'); old.classList.toggle('left', !back);
      }
      next.classList.add('on');
      $$('button', tabs).forEach((b, k) => b.setAttribute('aria-pressed', k === now));
      $('#steam').style.opacity = HOT.includes(l.cat) ? 1 : 0;
      copy.classList.remove('in');
      copy.innerHTML = `<h1>Surplus food near you, free or a quarter of the menu price</h1><h2>${esc(l.name)}</h2><p class="about">${esc(l.about)}</p>
        <p class="big">${l.type === 'sell' ? `${rupees(l.pay)} <s>${rupees(l.price)}</s>` : 'Free'}</p>${timer(l)}
        <div class="row"><span class="many"><button type="button" data-many="-1" aria-label="Fewer">−</button><output>1</output><button type="button" data-many="1" aria-label="More">+</button></span><button class="btn" type="button" id="serve">Add to order</button></div>`;
      void copy.offsetWidth; copy.classList.add('in');
      line(); tick();
    };
    const setUp = () => {
      const keep = dishes[now]?.id;
      dishes = meals();
      stageEl.hidden = !dishes.length;
      if (!dishes.length) return;
      media.innerHTML = dishes.map((l) => `<img data-src="${src(l.img, 1600)}" alt="">`).join('');
      tabs.innerHTML = dishes.map((l, i) => `<button type="button" data-tab="${i}">${esc(l.name)}</button>`).join('') + '<i></i>';
      now = Math.max(0, dishes.findIndex((l) => l.id === keep));
      show(now);
    };
    tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { hold(); show(+b.dataset.tab, +b.dataset.tab < now); } });
    tabs.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); hold(); show(now + d, d < 0); $(`[data-tab="${now}"]`, tabs).focus({ preventScroll: true }); } });
    copy.addEventListener('click', (e) => {
      const m = e.target.closest('[data-many]'); if (!m && e.target.id !== 'serve') return;
      hold();
      const l = find(dishes[now].id), room = l ? l.left - (cart[l.id] || 0) : 0;
      if (m) { many = Math.max(1, Math.min(many + +m.dataset.many, Math.max(1, room))); $('output', copy).textContent = many; return; }
      if (room < 1) return toast('You already have all that’s left.');
      const n = Math.min(many, room);
      fly(l.id, e.target); setQty(l.id, n); toast(`${n} × ${l.name} added`); many = 1; $('output', copy).textContent = 1;
    });
    let x0 = 0;
    stageEl.addEventListener('touchstart', (e) => { x0 = e.target.closest('#tabs') ? null : e.touches[0].clientX; }, { passive: true });
    stageEl.addEventListener('touchend', (e) => { if (x0 === null) return; const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 60) { hold(); show(now + (d < 0 ? 1 : -1), d > 0); } });
    setUp();
    addEventListener('resize', line); document.fonts?.ready.then(line);
    setInterval(() => {
      const ids = (a) => a.map((l) => l.id).join();
      if (ids(meals()) !== ids(dishes)) return setUp();
      const busy = Date.now() < holdUntil || document.hidden || scrollY > 200 || $('dialog[open]') || copy.matches(':hover, :focus-within') || tabs.matches(':hover, :focus-within');
      if (!calm && !busy && dishes.length > 1) show(now + 1);
    }, 4500);

    // Steam: soft sprites drifting up from the dish.
    const steam = $('#steam'), g = steam.getContext('2d');
    if (!calm && dishes.length) {
      const puff = document.createElement('canvas'); puff.width = puff.height = 128;
      const pg = puff.getContext('2d'), rg = pg.createRadialGradient(64, 64, 0, 64, 64, 64);
      rg.addColorStop(0, 'rgba(239,227,207,.16)'); rg.addColorStop(1, 'rgba(239,227,207,0)'); pg.fillStyle = rg; pg.fillRect(0, 0, 128, 128);
      const bits = Array.from({ length: 26 }, (_, i) => ({ t: i / 26, x: Math.random(), s: .6 + Math.random() * .8, w: Math.random() * 6 }));
      let last = 0;
      const drift = (t) => {
        requestAnimationFrame(drift);
        if (scrollY > innerHeight) return;
        const dt = Math.min(50, t - last) / 1000; last = t;
        if (steam.width !== steam.clientWidth || steam.height !== steam.clientHeight) { steam.width = steam.clientWidth; steam.height = steam.clientHeight; }
        const W = steam.width, H = steam.height, wide = innerWidth > 860, top = wide ? H : 520;
        g.clearRect(0, 0, W, H);
        bits.forEach((b) => {
          b.t += dt * .11 * b.s; if (b.t > 1) { b.t = 0; b.x = Math.random(); }
          const size = (90 + b.t * 260) * b.s, x = W * (wide ? .52 + b.x * .32 : .25 + b.x * .5) + Math.sin(b.t * 5 + b.w) * 38;
          g.globalAlpha = Math.sin(b.t * Math.PI);
          g.drawImage(puff, x - size / 2, top * (.62 - b.t * .62) - size / 2, size, size * 1.25);
        });
      };
      requestAnimationFrame(drift);
    }
  }

  // ---------- Orders ----------
  if ($('#orders')) {
    const box = $('#orders');
    const steps = (o) => ['Order confirmed', 'Food packed', o.how === 'Delivery' ? 'On the way' : 'Ready to collect', o.how === 'Delivery' ? 'Delivered' : 'Collected'];
    const nextStep = (o) => ['Mark as packed', o.how === 'Delivery' ? 'Send it out' : 'Ready to collect', 'Hand over'][o.status];
    const sum = (o, k) => o.items.reduce((a, i) => a + i[k] * i.q, 0);
    const lines = (o) => `<ul>${o.items.map((i) => `<li>${i.type === 'compost' ? `${i.kg} kg` : `${i.q} ×`} ${esc(i.name)} <span>${i.pay ? rupees(i.pay * i.q) : 'Free'}</span></li>`).join('')}</ul>
      <footer>${sum(o, 'pay') ? `${rupees(sum(o, 'pay'))} by ${o.pay === 'UPI' ? 'UPI' : 'cash'}, paid at handover` : 'Nothing to pay'}<time>${when(o.created)}</time></footer>`;
    const bike = '<svg viewBox="0 0 48 36" aria-hidden="true"><path d="M6 24h22l5-15h6M33 9l8 17M8 24V12h14v12" fill="none" stroke="#efe3cf" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><path d="M7 7h16v14H7z" fill="#d9a25a" stroke="#efe3cf" stroke-width="2"/><circle cx="12" cy="28" r="5.5" fill="#0c0b0b" stroke="#efe3cf" stroke-width="3"/><circle cx="40" cy="28" r="5.5" fill="#0c0b0b" stroke="#efe3cf" stroke-width="3"/></svg>';
    const track = (o) => `<div class="road"><img src="${src(o.items[0].img, 160)}" alt=""><div><i></i>${bike}</div><b>You</b></div><ol>${steps(o).map((t, i) => `<li${i <= o.status ? ' class="on"' : ''}>${t}</li>`).join('')}</ol>`;
    const mineCard = (o) => `<article class="order" style="--p:${Math.max(0, o.status) / 3}"><header><h2>${o.status < 0 ? 'Cancelled' : steps(o)[o.status]}</h2><span>${esc(o.kitchen)}, order ${o.id}</span></header>
      ${o.status < 0 ? '' : track(o)}
      ${o.status >= 0 && o.status < 3 ? `<p class="code">Handover code <b>${o.code}</b></p><p class="small">Give this code only when you have the food. ${o.how === 'Delivery' ? `Delivering to ${esc(o.contact)}.` : `Collect from ${esc(o.contact)}.`} Kitchen phone: ${esc(o.phone)}</p>` : ''}
      ${lines(o)}${o.status === 0 ? `<button class="btn line" data-cancel="${o.id}">Cancel order</button>` : ''}</article>`;
    const kitchenCard = (o) => `<article class="order"><header><h2>${o.status < 0 ? 'Cancelled' : steps(o)[o.status]}</h2><span>Order ${o.id}, ${o.how.toLowerCase()}</span></header>
      <p>For <b>${esc(o.customer)}</b>, ${esc(o.phone)}${o.contact ? `. Deliver to ${esc(o.contact)}` : ''}</p>${lines(o)}
      ${o.status >= 0 && o.status < 3 ? `<form class="row" data-next="${o.id}" data-from="${o.status}">${o.status === 2 ? `<input class="pin" name="code" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off" aria-label="Customer’s 4-digit code" placeholder="4-digit code">` : ''}<button class="btn">${nextStep(o)}</button><button class="btn line" type="button" data-cancel="${o.id}">Cancel order</button></form>` : ''}</article>`;
    const empty = (t, href, label) => `<div class="empty"><p>${t}</p><a class="btn" href="${href}">${label}</a></div>`;
    let shown = '';
    const draw = async () => {
      if (!S.me) { box.innerHTML = offline ? `<div class="empty"><p>${offline}</p></div>` : empty('Log in to see your orders.', 'login.html?next=orders.html', 'Log in'); return; }
      const { orders } = await api('orders'), key = JSON.stringify(orders);
      if (key === shown) return;
      shown = key;
      if (S.me.role === 'kitchen') {
        const open = orders.filter((o) => o.status >= 0 && o.status < 3), closed = orders.filter((o) => o.status < 0 || o.status > 2);
        box.innerHTML = orders.length ? `<div class="totals"><div><b>${open.length}</b>to prepare</div><div><b>${closed.filter((o) => o.status === 3).length}</b>handed over</div></div>${[...open, ...closed].map(kitchenCard).join('')}` : empty('No orders yet. They will appear here by themselves.', 'kitchen.html', 'Share food');
        return;
      }
      const got = orders.filter((o) => o.status === 3).flatMap((o) => o.items), kg = got.reduce((a, i) => a + (i.type === 'compost' ? i.kg : 0), 0);
      box.innerHTML = orders.length ? `<div class="totals">${kg ? `<div><b>${kg} kg</b>sent to compost</div>` : `<div><b>${got.reduce((a, i) => a + i.q, 0)}</b>portions rescued</div><div><b>${rupees(got.reduce((a, i) => a + (i.price - i.pay) * i.q, 0))}</b>saved</div>`}</div>${orders.map(mineCard).join('')}` : empty('You have no orders yet.', 'index.html#food', 'Browse food');
    };
    box.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target; $('.btn', f).disabled = true;
      try { await api(`orders/${f.dataset.next}/next`, { from: +f.dataset.from, code: f.code?.value }); } catch (err) { toast(err.message); $('.btn', f).disabled = false; return; }
      await draw();
    });
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-cancel]'); if (!b || !confirm('Cancel this order?')) return;
      try { await api(`orders/${b.dataset.cancel}/cancel`, {}); } catch (err) { toast(err.message); }
      shown = ''; await draw();
    });
    const safeDraw = () => draw().catch((e) => { if (!shown) box.innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`; });
    await safeDraw();
    // Do not redraw while a kitchen is typing a code.
    setInterval(() => { if (!document.hidden && !box.contains(document.activeElement)) safeDraw(); }, 4000);
  }

  // ---------- Kitchen ----------
  const post = $('#post');
  if (post) {
    if (S.me?.role !== 'kitchen') { $('#gate').hidden = false; $('#gate a').href = 'login.html?next=' + encodeURIComponent('kitchen.html' + location.search); }
    const HEAP = METHODS.Biogas, pics = PICS;
    const local = (t) => new Date(t - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
    $('#storage').innerHTML = Object.entries(STORAGE).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
    $('#cooked').value = local(Date.now() - 30 * 60e3);
    const cookedAt = () => new Date($('#cooked').value).getTime();
    const safeEnd = () => cookedAt() + STORAGE[$('#storage').value].hours * 3600e3;
    let img = pics[0], picked = false, ownPic = false;
    $('#pics').innerHTML = pics.map((p, i) => `<label><input type="radio" name="pic" value="${p}"${i ? '' : ' checked'}><img src="${src(p, 160)}" alt="Food photo ${i + 1}"></label>`).join('');
    $('#cat').innerHTML = CATS.filter((c) => c[0] !== 'Animal feed').map((c) => `<option>${esc(c[0])}</option>`).join('');
    $('#waste').innerHTML = WASTE.map((w) => `<option>${esc(w)}</option>`).join('');
    const ask = new URLSearchParams(location.search);
    if (ask.get('state') === 'compost') { $('#state').value = 'compost'; $('#hours').value = 24; }
    // Only composters that accept this kind of waste are offered.
    let wanted = ask.get('to') || '';
    const wantedSite = composters().find((c) => c.id === wanted);
    if (wantedSite) $('#waste').value = wantedSite.accepts[0];
    const drawTo = () => {
      const ok = composters().filter((c) => c.listed && c.accepts.includes($('#waste').value));
      if (!ok.some((c) => c.id === wanted)) wanted = '';
      $('#to').innerHTML = '<option value="">Any registered composter</option>' + ok.map((c) => `<option value="${esc(c.id)}"${c.id === wanted ? ' selected' : ''}>${esc(c.name)}, ${c.km.toFixed(1)} km</option>`).join('');
    };
    const isCompost = () => $('[name=type]:checked').value === 'compost';
    drawTo();
    $('#to').addEventListener('change', () => { wanted = $('#to').value; });
    $('#waste').addEventListener('change', drawTo);
    areaSel.addEventListener('change', () => { drawTo(); preview(); });
    // The routing suggestion: simple, visible rules. The server checks the safety rules again.
    const suggest = () => {
      const hours = Math.min(+$('#hours').value || 0, (safeEnd() - Date.now()) / 3600e3), qty = +$('#qty').value || 0;
      if ($('#state').value === 'compost') return ['compost', 'Nobody should eat this, so it goes to a registered composter.'];
      if ($('#state').value === 'animal') return ['feed', 'People can’t eat this, so it should go to a shelter.'];
      if (!(hours >= .5)) return ['compost', `Past its safe time: ${STORAGE[$('#storage').value].hours} hours for this storage. Set the condition to spoiled and compost it.`];
      if (hours < 2) return ['free', 'Less than 2 safe hours left. Free food moves fastest.'];
      if (qty >= 40) return ['free', 'This is a large batch, a good fit for an NGO.'];
      return ['sell', 'It’s fresh, with time to sell at a quarter of the menu price.'];
    };
    const draft = () => {
      const type = $('[name=type]:checked').value, people = ['sell', 'free'].includes(type);
      const asked = Date.now() + Math.max(.5, +$('#hours').value || 1) * 3600e3, ends = people ? Math.min(asked, safeEnd() || asked) : asked;
      const compost = type === 'compost', site = compost && composters().find((c) => c.id === $('#to').value), price = type === 'sell' || type === 'free' ? +$('#price').value || 0 : 0;
      return { id: '0', name: $('#name').value.trim() || (compost ? 'Your food waste' : 'Your food'), by: S.me?.org || 'Your kitchen', type, toName: site ? site.name : '', price, pay: type === 'sell' ? Math.round(price / 4) : 0, qty: +$('#qty').value || 1, left: compost ? 1 : +$('#qty').value || 1, kg: +$('#kg').value || 1, total: ends - Date.now(), ends, veg: $('#isveg').checked, img, km: .3 };
    };
    const preview = () => {
      const [type, why] = suggest();
      if (!picked) $(`[name=type][value=${type}]`).checked = true;
      $('#why').textContent = why;
      if (!ownPic) { img = isCompost() ? HEAP : pics[0]; $(`[name=pic][value="${img}"]`).checked = true; }
      $('[for=hours]').textContent = isCompost() ? 'Collect within (hours)' : 'Good for (hours)';
      const type2 = $('[name=type]:checked').value;
      $$('[data-for]').forEach((el) => {
        el.hidden = { compost: type2 !== 'compost', food: type2 === 'compost', people: !['sell', 'free'].includes(type2) }[el.dataset.for];
        $$('input, select', el).forEach((i) => { i.disabled = el.hidden; }); // hidden fields must not block the form
      });
      // Unsafe food can never be routed to people or animals.
      const state = $('#state').value;
      $$('[name=type]').forEach((t) => { t.disabled = (state === 'compost' && t.value !== 'compost') || (state === 'animal' && ['free', 'sell'].includes(t.value)); });
      if ($('[name=type]:checked').disabled) { picked = false; return preview(); }
      const l = draft();
      $('#preview').innerHTML = card(l);
      $$('#preview button').forEach((b) => { b.disabled = true; });
      tick();
    };
    const drawMine = () => {
      const live = all().filter((l) => l.own);
      $('#mine').innerHTML = live.map((l) => `<li><img src="${src(l.img, 160)}" alt=""><div><b>${esc(l.name)}</b><span>${l.type === 'compost' ? `${l.kg} kg for ${esc(l.toName || 'any composter')}${l.left ? '' : ', collected'}` : `${l.left} of ${l.qty} left. ${l.type === 'sell' ? rupees(l.pay) : l.type === 'free' ? 'Free' : 'Animal feed'}`}</span>${timer(l)}</div>
        <button class="btn line" data-rescue="${l.id}"${l.rescue ? ' disabled' : ''}>${l.rescue ? 'Rescue sent' : 'Rescue now'}</button><button class="btn line" data-del="${l.id}">Remove</button></li>`).join('') || '<li class="none">Food you post will show here.</li>';
      $('#n-live').textContent = live.length;
      $('#n-qty').textContent = live.reduce((a, l) => a + (l.type === 'compost' ? 0 : l.left), 0);
      tick();
    };
    post.addEventListener('input', (e) => {
      if (e.target.name === 'type') picked = true;
      if (e.target.name === 'pic') { img = e.target.value; ownPic = true; }
      if (e.target.id !== 'upload') preview();
    });
    $('#upload').addEventListener('change', (e) => {
      const f = e.target.files[0]; if (!f) return;
      const u = URL.createObjectURL(f), im = new Image();
      im.onload = () => {
        const k = Math.min(1, 700 / im.width), c = document.createElement('canvas');
        c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        img = c.toDataURL('image/jpeg', .7); ownPic = true; URL.revokeObjectURL(u);
        $$('[name=pic]').forEach((r) => { r.checked = false; }); preview();
      };
      im.onerror = () => toast('That file is not a photo we can read.');
      im.src = u;
    });
    post.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = (id) => $('#' + id).value, button = $('.btn[type=submit]', post); button.disabled = true;
      try {
        const type = $('[name=type]:checked').value;
        const { ends } = await api('listings', { condition: v('state'), type, name: v('name'), about: v('about'), cat: v('cat'), qty: v('qty'), price: v('price'), hours: v('hours'), veg: $('#isveg').checked, storage: v('storage'), cooked: cookedAt(), handled: $('#handled').checked, waste: v('waste'), kg: v('kg'), to: v('to'), img });
        await reload(); drawMine();
        $('#name').value = ''; $('#about').value = ''; $('#handled').checked = false; preview();
        toast(type === 'compost' ? 'Posted. It’s live on the Decompose page.' : `Posted. It’s live until ${when(ends)}.`);
      } catch (err) { toast(err.message); }
      button.disabled = false;
    });
    $('#mine').addEventListener('click', async (e) => {
      const r = e.target.closest('[data-rescue],[data-del]'); if (!r) return;
      try {
        await api(`listings/${r.dataset.del || r.dataset.rescue}/${r.dataset.del ? 'remove' : 'rescue'}`, {});
        await reload(); drawMine(); toast(r.dataset.del ? 'Removed.' : 'Moved to the top of the list.');
      } catch (err) { toast(err.message); }
    });
    redraw.push(drawMine);
    preview(); drawMine();
  }

  // ---------- Accounts ----------
  const home = { kitchen: 'kitchen.html', composter: 'compost.html' };
  const next = () => { const n = new URLSearchParams(location.search).get('next') || ''; return /^[a-z]+\.html([?#][\w=&%.-]*)?$/.test(n) ? n : ''; };
  const form = $('form[data-form]'), roles = $$('[name=role]');
  const status = (t) => { $('.status').textContent = t; };
  if (roles.length) {
    const hit = roles.find((r) => r.value === new URLSearchParams(location.search).get('role'));
    if (hit) hit.checked = true;
    $('#site-area').innerHTML = Object.keys(AREAS).map((a) => `<option${a === area ? ' selected' : ''}>${a}</option>`).join('');
    $('#method').innerHTML = Object.keys(METHODS).map((m) => `<option>${m}</option>`).join('');
    $('#accepts').insertAdjacentHTML('beforeend', WASTE.map((w, i) => `<label class="switch"><input type="checkbox" name="accepts" value="${esc(w)}"${i === 1 ? ' checked' : ''}>${esc(w)}</label>`).join(''));
    const show = () => {
      const role = roles.find((r) => r.checked).value;
      $('#org-field').hidden = role === 'customer'; $('#org').required = role !== 'customer';
      $('#org-label').textContent = { shelter: 'Shelter name', composter: 'Site name' }[role] || 'Kitchen name';
      $('#site').hidden = role !== 'composter'; $('#site').disabled = role !== 'composter';
    };
    roles.forEach((r) => r.addEventListener('change', show)); show();
  }
  if (form) form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = (id) => $('#' + id).value, button = $('.btn[type=submit]', form); button.disabled = true; status('');
    try {
      const { role } = roles.length
        ? await api('register', { role: roles.find((r) => r.checked).value, name: v('fullname'), org: v('org'), email: v('email'), password: v('password'), phone: v('phone'), address: v('address'), area: v('site-area'), method: v('method'), capacity: v('capacity'), accepts: $$('[name=accepts]:checked').map((c) => c.value) })
        : await api('login', { email: v('email'), password: v('password') });
      location.href = next() || home[role] || 'index.html';
    } catch (err) { status(err.message); button.disabled = false; }
  });
  // Someone already logged in sees their account instead of the form.
  if (form && S.me) {
    form.innerHTML = `<h1>Hello, ${esc(S.me.name)}</h1><dl><div><dt>Account type</dt><dd>${{ kitchen: 'Kitchen', customer: 'Customer', shelter: 'Animal shelter', composter: 'Composter' }[S.me.role]}</dd></div>${S.me.org ? `<div><dt>Name shown to others</dt><dd>${esc(S.me.org)}</dd></div>` : ''}<div><dt>Email</dt><dd>${esc(S.me.email)}</dd></div><div><dt>Address</dt><dd>${esc(S.me.address)}, ${esc(S.me.area)}</dd></div></dl>
      <div class="submit"><a class="btn" href="orders.html">See orders</a><button class="btn line" type="button" id="logout">Log out</button></div>`;
    $('#logout').addEventListener('click', async () => { try { await api('logout', {}); cart = {}; save('cart', cart); location.href = 'index.html'; } catch (err) { toast(err.message); } });
  }

  // ---------- Leaderboard ----------
  if ($('#ranks')) {
    const draw = async () => {
      const { rows } = await api('leaderboard'), top = rows[0]?.meals || 1;
      $('#ranks').innerHTML = rows.map((r, i) => `<li><strong>${i + 1}</strong><b>${esc(r.name)}</b><span>${r.meals} ${r.meals === 1 ? 'meal' : 'meals'}, ${r.meals * 2} points</span><div class="bar"><i style="width:${r.meals / top * 100}%"></i></div></li>`).join('') || '<li class="empty"><p>No meals handed over yet this month. The first kitchen to do it takes the top spot.</p></li>';
    };
    draw().catch((e) => { $('#ranks').innerHTML = `<li class="empty"><p>${esc(e.message)}</p></li>`; });
  }

  // ---------- Decompose ----------
  if ($('#sites')) {
    let kind = '';
    $('#kinds').innerHTML = WASTE.map((w) => `<button type="button" data-kind="${esc(w)}" aria-pressed="false">${esc(w)}</button>`).join('');
    const draw = () => {
      const list = composters().filter((c) => (c.listed || c.own) && (!kind || c.accepts.includes(kind)));
      $('#sites').innerHTML = list.map((c) => `<article class="site"><img src="${src(c.img, 600)}" alt="" loading="lazy"><div><h3>${esc(c.name)}</h3><p>${esc(c.method)}, ${c.km.toFixed(1)} km from ${area}</p>
        <dl><div><dt>Accepts</dt><dd>${c.accepts.map(esc).join(', ')}</dd></div><div><dt>Takes up to</dt><dd>${c.kg.toLocaleString('en-IN')} kg a day</dd></div></dl>
        <div class="row">${c.own ? `<button class="btn line" type="button" data-list="${c.listed ? '' : 1}">${c.listed ? 'Hide my site' : 'List my site again'}</button>` : `<a class="btn" href="kitchen.html?state=compost&amp;to=${encodeURIComponent(c.id)}">Send food waste</a>`}</div></div></article>`).join('') || '<div class="empty"><p>No registered site takes this yet.</p><a class="btn" href="register.html?role=composter">Register a site</a></div>';
      $('#site-n').textContent = `${list.length} ${list.length === 1 ? 'site' : 'sites'}`;
      $$('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.kind === kind));
      const waste = all().filter((l) => l.type === 'compost' && (!kind || l.waste === kind)).sort((a, b) => (!!b.rescue - !!a.rescue) || a.ends - b.ends);
      $('#waste-grid').innerHTML = waste.map((l) => card(l)).join('') || '<div class="empty"><p>No food waste is waiting for this right now.</p></div>';
      tick();
    };
    $('#kinds').addEventListener('click', (e) => { const b = e.target.closest('[data-kind]'); if (b) { kind = kind === b.dataset.kind ? '' : b.dataset.kind; draw(); } });
    $('#sites').addEventListener('click', async (e) => { const b = e.target.closest('[data-list]'); if (b) try { await api('site', { listed: !!b.dataset.list }); await reload(); draw(); toast(b.dataset.list ? 'Your site is listed.' : 'Your site is hidden from the list.'); } catch (err) { toast(err.message); } });
    redraw.push(draw);
    areaSel.addEventListener('change', draw);
    draw();
  }

  refresh(); tick();
})();
