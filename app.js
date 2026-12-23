{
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
  let clock = load('clock', 0);
  if (Date.now() - clock > 30 * 60e3) { clock = Date.now(); save('clock', clock); }
  let mine = load('mine', []);
  let cart = load('cart', {});
  let orders = load('orders', []);
  let area = AREAS[load('area', '')] ? load('area') : 'MG Road';
  const all = () => {
    const used = {};
    orders.forEach((o) => o.items.forEach((i) => { used[i.id] = (used[i.id] || 0) + i.q; }));
    const [ax, ay] = AREAS[area];
    return [...mine, ...LISTINGS.map((l) => ({ ...l, ends: clock + l.mins * 60e3 }))]
      .map((l) => ({ ...l, left: l.qty - (used[l.id] || 0), km: Math.max(.3, Math.hypot(l.x - ax, l.y - ay)), pay: l.type === 'sell' ? Math.round(l.price / 4) : 0 }))
      .filter((l) => l.ends > Date.now());
  };
  let sites = load('sites', []);
  const composters = () => { const [ax, ay] = AREAS[area]; return [...sites.map((c) => ({ ...c, own: 1 })), ...COMPOSTERS].map((c) => ({ ...c, km: Math.max(.3, Math.hypot(c.x - ax, c.y - ay)) })).sort((a, b) => (b.own || 0) - (a.own || 0) || a.km - b.km); };
  const find = (id) => all().find((l) => l.id === id);
  const count = () => Object.values(cart).reduce((a, b) => a + b, 0);

  // ---------- Shared pieces ----------
  const timer = (l) => `<span class="time" data-ends="${l.ends}" data-total="${l.mins * 60e3}"><i></i><b></b></span>`;
  const cost = (l) => l.type === 'sell' ? `<b>${rupees(l.pay)}</b> <s>${rupees(l.price)}</s>` : `<b>${{ free: 'Free', feed: 'Free, animals only', compost: 'For composting' }[l.type]}</b>`;
  const stepper = (l) => {
    if (l.left < 1) return '<span class="gone">All taken</span>';
    const q = cart[l.id] || 0;
    return q ? `<span class="step"><button data-dec="${l.id}" aria-label="Remove one ${esc(l.name)}">−</button><b>${q}</b><button data-add="${l.id}" aria-label="Add one ${esc(l.name)}"${q >= l.left ? ' disabled' : ''}>+</button></span>`
      : `<button class="add" data-add="${l.id}" aria-label="Add ${esc(l.name)}">Add</button>`;
  };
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
      <dl><div><dt>From</dt><dd>${esc(l.by)}</dd></div><div><dt>Distance</dt><dd>${l.km.toFixed(1)} km from ${area}</dd></div>${l.type === 'compost' ? `<div><dt>Waste</dt><dd>${esc(l.waste)}, ${l.kg} kg</dd></div>` : `<div><dt>Left</dt><dd>${l.left} of ${l.qty}</dd></div>`}</dl>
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
      <button class="btn full" id="place">Place order</button><p class="small">Demo order. No money is taken.</p>`;
  }
  $('#open-cart').addEventListener('click', () => { drawCart(); drawer.showModal(); });
  drawer.addEventListener('change', (e) => { if (e.target.name in choice) choice[e.target.name] = e.target.value; });

  const placeOrder = () => {
    const items = Object.entries(cart).map(([id, q]) => ({ l: find(id), q })).filter((r) => r.l && r.l.left > 0)
      .map(({ l, q }) => ({ id: l.id, name: l.name, by: l.by, img: l.img, q: Math.min(q, l.left), type: l.type, kg: l.kg, pay: l.pay, price: l.price }));
    if (!items.length) return toast('That food has just gone. Try another listing.');
    orders.unshift({ id: Date.now(), area, how: choice.how, pay: choice.pay, items });
    if (!save('orders', orders)) { orders.shift(); return toast('Your browser is blocking storage, so the order was not saved.'); }
    cart = {}; save('cart', cart); location.href = 'orders.html';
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
    drawHome();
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
    const steps = (o) => ['Order confirmed', 'Food packed', o.how === 'Delivery' ? 'On the way' : 'Ready to collect', o.how === 'Delivery' ? 'Delivered' : 'Collected'];
    const LONG = 40e3; // the demo journey takes 40 seconds
    const progress = (o) => Math.min(1, (Date.now() - o.id) / LONG);
    const stage = (p) => p >= 1 ? 3 : p > .4 ? 2 : p > .15 ? 1 : 0;
    const sum = (o, k) => o.items.reduce((a, i) => a + i[k] * i.q, 0);
    const composted = orders.reduce((a, o) => a + o.items.reduce((x, i) => x + (i.type === 'compost' ? i.kg * i.q : 0), 0), 0);
    if (!orders.length) $('#orders').innerHTML = '<div class="empty"><p>You have no orders yet.</p><a class="btn" href="index.html#food">Browse food</a></div>';
    else $('#orders').innerHTML = `<div class="totals"><div><b data-count="${orders.reduce((a, o) => a + o.items.reduce((x, i) => x + (i.type === 'compost' ? 0 : i.q), 0), 0)}">0</b>portions rescued</div>${composted ? `<div><b data-count="${composted}" data-post=" kg">0 kg</b>sent to compost</div>` : ''}<div><b data-count="${orders.reduce((a, o) => a + sum(o, 'price') - sum(o, 'pay'), 0)}" data-pre="₹">₹0</b>saved</div></div>` + orders.map((o) => `
      <article class="order" data-order="${o.id}"><header><h2></h2><span>${o.how}, ${esc(o.area)}</span></header>
      <div class="road"><img src="${src(o.items[0].img, 160)}" alt=""><div><i></i><svg viewBox="0 0 48 36" aria-hidden="true"><path d="M6 24h22l5-15h6M33 9l8 17M8 24V12h14v12" fill="none" stroke="#efe3cf" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><path d="M7 7h16v14H7z" fill="#d9a25a" stroke="#efe3cf" stroke-width="2"/><circle cx="12" cy="28" r="5.5" fill="#0c0b0b" stroke="#efe3cf" stroke-width="3"/><circle cx="40" cy="28" r="5.5" fill="#0c0b0b" stroke="#efe3cf" stroke-width="3"/></svg></div><b>You</b></div>
      <ol>${steps(o).map((s) => `<li>${s}</li>`).join('')}</ol>
      <ul>${o.items.map((i) => `<li>${i.q} × ${esc(i.name)} <span>${i.pay ? rupees(i.pay * i.q) : 'Free'}</span></li>`).join('')}</ul>
      <footer>${sum(o, 'pay') ? `${rupees(sum(o, 'pay'))} by ${o.pay === 'UPI' ? 'UPI' : 'cash'}` : 'Nothing to pay'}<time>${new Date(o.id).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</time></footer></article>`).join('');
    const move = () => {
      let busy = false;
      orders.forEach((o) => {
        const el = $(`[data-order="${o.id}"]`), p = progress(o), s = stage(p);
        if (p < 1) busy = true;
        $('h2', el).textContent = steps(o)[s];
        el.classList.toggle('done', p >= 1);
        el.style.setProperty('--p', p);
        $$('ol li', el).forEach((li, i) => li.classList.toggle('on', i <= s));
      });
      if (busy) setTimeout(move, 500);
    };
    if (orders.length) move();
  }

  // ---------- Kitchen ----------
  const post = $('#post');
  if (post) {
    const HEAP = '1587733761376-3f26fc81d17f';
    const pics = [...LISTINGS.slice(0, 14).map((l) => l.img), HEAP];
    let img = pics[0], picked = false, ownPic = false;
    $('#pics').innerHTML = pics.map((p, i) => `<label><input type="radio" name="pic" value="${p}"${i ? '' : ' checked'}><img src="${src(p, 160)}" alt="Food photo ${i + 1}"></label>`).join('');
    $('#cat').innerHTML = CATS.map((c) => `<option>${esc(c[0])}</option>`).join('');
    $('#waste').innerHTML = WASTE.map((w) => `<option>${esc(w)}</option>`).join('');
    const ask = new URLSearchParams(location.search);
    if (ask.get('state') === 'compost') { $('#state').value = 'compost'; $('#hours').value = 24; }
    // Only composters that accept this kind of waste are offered.
    let wanted = ask.get('to') || '';
    const wantedSite = composters().find((c) => c.id === wanted);
    if (wantedSite) $('#waste').value = wantedSite.accepts[0];
    const drawTo = () => {
      const ok = composters().filter((c) => c.accepts.includes($('#waste').value));
      if (!ok.some((c) => c.id === wanted)) wanted = '';
      $('#to').innerHTML = '<option value="">Any registered composter</option>' + ok.map((c) => `<option value="${esc(c.id)}"${c.id === wanted ? ' selected' : ''}>${esc(c.name)}, ${c.km.toFixed(1)} km</option>`).join('');
    };
    const isCompost = () => $('[name=type]:checked').value === 'compost';
    drawTo();
    $('#to').addEventListener('change', () => { wanted = $('#to').value; });
    $('#waste').addEventListener('change', drawTo);
    areaSel.addEventListener('change', () => { drawTo(); preview(); });
    // The rescue engine: simple, visible rules.
    const suggest = () => {
      const hours = +$('#hours').value || 0, qty = +$('#qty').value || 0;
      if ($('#state').value === 'compost') return ['compost', 'Nobody should eat this, so it goes to a registered composter.'];
      if ($('#state').value === 'animal') return ['feed', 'People can’t eat this, so it should go to a shelter.'];
      if (hours < 2) return ['free', 'Less than 2 hours left. Free food moves fastest.'];
      if (qty >= 40) return ['free', 'This is a large batch, a good fit for an NGO.'];
      return ['sell', 'It’s fresh, with time to sell at a quarter of the menu price.'];
    };
    const draft = () => {
      const hours = Math.max(.5, +$('#hours').value || 1), type = $('[name=type]:checked').value, price = Math.max(0, +$('#price').value || 0), [x, y] = AREAS[area];
      const compost = type === 'compost', site = compost && composters().find((c) => c.id === $('#to').value);
      if (compost) return { id: 'u' + Date.now(), name: $('#name').value.trim() || 'Your food waste', by: $('#kitchen').value.trim() || 'Your kitchen', cat: 'Food waste', type, waste: $('#waste').value, toName: site ? site.name : '', price: 0, qty: 1, kg: Math.max(1, +$('#kg').value || 1), mins: hours * 60, ends: Date.now() + hours * 3600e3, veg: 1, x: x + .4, y: y + .3, img, about: $('#about').value.trim() || 'Sorted food waste, ready to collect.' };
      return { id: 'u' + Date.now(), name: $('#name').value.trim() || 'Your food', by: $('#kitchen').value.trim() || 'Your kitchen', cat: type === 'feed' ? 'Animal feed' : $('#cat').value, type, price: type === 'feed' ? 0 : price, qty: Math.max(1, +$('#qty').value || 1), mins: hours * 60, ends: Date.now() + hours * 3600e3, veg: $('#isveg').checked ? 1 : 0, x: x + .4, y: y + .3, img, about: $('#about').value.trim() || 'Posted from your kitchen.' };
    };
    const preview = () => {
      const [type, why] = suggest();
      if (!picked) $(`[name=type][value=${type}]`).checked = true;
      $('#why').textContent = why;
      if (!ownPic) { img = isCompost() ? HEAP : pics[0]; $(`[name=pic][value="${img}"]`).checked = true; }
      $('[for=hours]').textContent = isCompost() ? 'Collect within (hours)' : 'Good for (hours)';
      $$('[data-for]').forEach((el) => { el.hidden = (el.dataset.for === 'compost') !== isCompost(); });
      // Unsafe food can never be routed to people or animals.
      const state = $('#state').value;
      $$('[name=type]').forEach((t) => { t.disabled = (state === 'compost' && t.value !== 'compost') || (state === 'animal' && ['free', 'sell'].includes(t.value)); });
      if ($('[name=type]:checked').disabled) { picked = false; return preview(); }
      const l = draft();
      $('#preview').innerHTML = card({ ...l, left: l.qty, km: .5, pay: l.type === 'sell' ? Math.round(l.price / 4) : 0 });
      $$('#preview button').forEach((b) => { b.disabled = true; });
      tick();
    };
    const drawMine = () => {
      const live = all().filter((l) => l.id[0] === 'u');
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
    post.addEventListener('submit', (e) => {
      e.preventDefault();
      mine.unshift(draft());
      if (!save('mine', mine)) { mine.shift(); return toast('Could not save. Your browser storage is full or blocked.'); }
      drawMine(); toast(mine[0].type === 'compost' ? 'Posted. It’s live on the Decompose page now.' : 'Posted. It’s live on the home page now.');
    });
    $('#mine').addEventListener('click', (e) => {
      const r = e.target.closest('[data-rescue],[data-del]'); if (!r) return;
      if (r.dataset.del) mine = mine.filter((l) => l.id !== r.dataset.del);
      else { mine = mine.map((l) => l.id === r.dataset.rescue ? { ...l, rescue: true } : l); toast('Moved to the top of the list.'); }
      save('mine', mine); drawMine();
    });
    preview(); drawMine();
  }

  // ---------- Accounts ----------
  const roles = $$('[name=role]');
  if (roles.length) {
    const hit = roles.find((r) => r.value === new URLSearchParams(location.search).get('role'));
    if (hit) hit.checked = true;
    const show = () => {
      const role = roles.find((r) => r.checked).value;
      $('#org-field').hidden = role === 'consumer'; $('#org').required = role !== 'consumer';
      $('#org-label').textContent = { shelter: 'Shelter name', compost: 'Site name' }[role] || 'Business name';
      $('#site').hidden = role !== 'compost'; $('#site').disabled = role !== 'compost';
    };
    roles.forEach((r) => r.addEventListener('change', show)); show();
    $('#locate').addEventListener('click', () => {
      const out = $('#located');
      if (!navigator.geolocation) { out.textContent = 'Location is not available here.'; return; }
      out.textContent = 'Finding you…';
      navigator.geolocation.getCurrentPosition(({ coords: c }) => { $('#lat').value = c.latitude.toFixed(4); $('#lng').value = c.longitude.toFixed(4); out.textContent = 'Location added.'; },
        () => { out.textContent = 'We could not get your location. Enter it below.'; }, { timeout: 10000 });
    });
  }
  if ($('#site')) {
    $('#site-area').innerHTML = Object.keys(AREAS).map((a) => `<option${a === area ? ' selected' : ''}>${a}</option>`).join('');
    $('#accepts').insertAdjacentHTML('beforeend', WASTE.map((w, i) => `<label class="switch"><input type="checkbox" name="accepts" value="${esc(w)}"${i === 1 ? ' checked' : ''}>${esc(w)}</label>`).join(''));
  }
  // Only the public listing is kept (name, area, method, waste, capacity). Never the password, email, phone or address.
  const listSite = () => {
    const accepts = $$('[name=accepts]:checked').map((c) => c.value);
    if (!accepts.length) { $('.status').textContent = 'Choose at least one kind of waste you accept.'; return; }
    const method = $('#method').value, [x, y] = AREAS[$('#site-area').value];
    const site = { id: 'r' + Date.now(), name: $('#org').value.trim(), method, accepts, kg: Math.max(1, +$('#capacity').value || 1), x: x + .3, y: y - .2, img: (COMPOSTERS.find((c) => c.method === method) || COMPOSTERS[0]).img };
    if (!site.name) { $('.status').textContent = 'Enter your site name.'; return; }
    sites.unshift(site);
    if (!save('sites', sites)) { sites.shift(); $('.status').textContent = 'Your browser is blocking storage, so the site could not be listed.'; return; }
    location.href = 'compost.html?listed=1';
  };

  // ---------- Decompose ----------
  if ($('#sites')) {
    let kind = '';
    $('#kinds').innerHTML = WASTE.map((w) => `<button type="button" data-kind="${esc(w)}" aria-pressed="false">${esc(w)}</button>`).join('');
    const draw = () => {
      const list = composters().filter((c) => !kind || c.accepts.includes(kind));
      $('#sites').innerHTML = list.map((c) => `<article class="site"><img src="${src(c.img, 600)}" alt="" loading="lazy"><div><h3>${esc(c.name)}</h3><p>${esc(c.method)}, ${c.km.toFixed(1)} km from ${area}</p>
        <dl><div><dt>Accepts</dt><dd>${c.accepts.map(esc).join(', ')}</dd></div><div><dt>Takes up to</dt><dd>${c.kg.toLocaleString('en-IN')} kg a day</dd></div></dl>
        <div class="row"><a class="btn" href="kitchen.html?state=compost&amp;to=${encodeURIComponent(c.id)}">Send food waste</a>${c.own ? `<button class="btn line" type="button" data-unlist="${esc(c.id)}">Remove my listing</button>` : ''}</div></div></article>`).join('') || '<div class="empty"><p>No registered site takes this yet.</p><a class="btn" href="register.html?role=compost">Register a site</a></div>';
      $('#site-n').textContent = `${list.length} ${list.length === 1 ? 'site' : 'sites'}`;
      $$('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.kind === kind));
      const waste = all().filter((l) => l.type === 'compost' && (!kind || l.waste === kind)).sort((a, b) => (!!b.rescue - !!a.rescue) || a.ends - b.ends);
      $('#waste-grid').innerHTML = waste.map((l) => card(l)).join('') || '<div class="empty"><p>No food waste is waiting for this right now.</p></div>';
      tick();
    };
    $('#kinds').addEventListener('click', (e) => { const b = e.target.closest('[data-kind]'); if (b) { kind = kind === b.dataset.kind ? '' : b.dataset.kind; draw(); } });
    $('#sites').addEventListener('click', (e) => { const b = e.target.closest('[data-unlist]'); if (b) { sites = sites.filter((c) => c.id !== b.dataset.unlist); save('sites', sites); draw(); toast('Your listing is removed.'); } });
    areaSel.addEventListener('change', draw);
    draw();
    if (new URLSearchParams(location.search).get('listed')) { toast('Your site is listed.'); history.replaceState(null, '', 'compost.html'); }
  }

  // CONNECT YOUR BACKEND HERE. Until then nothing typed into these forms is sent or stored.
  const form = $('form[data-form]');
  if (form) form.addEventListener('submit', (e) => { e.preventDefault(); if ($('[name=role]:checked')?.value === 'compost') return listSite(); $('.status').textContent = 'Accounts are not connected yet, so nothing was sent.'; });

  // Numbers count up.
  $$('[data-count]').forEach((el) => {
    const end = +el.dataset.count, pre = el.dataset.pre || '', post = el.dataset.post || '', put = (n) => { el.textContent = pre + n.toLocaleString('en-IN') + post; };
    if (calm || document.hidden) return put(end);
    const t0 = performance.now(), run = (t) => { const k = Math.min(1, Math.max(0, t - t0) / 900); put(Math.round(end * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(run); };
    requestAnimationFrame(run);
  });
  refresh(); tick();
}
