(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* inertial scrolling (Lenis); touch devices keep native scroll */
  if (!calm && window.Lenis) new Lenis({ autoRaf: true, lerp: 0.065, wheelMultiplier: 0.85, anchors: { duration: 1.4, offset: -80 } });

  /* mobile menu */
  const burger = $('.burger'), menu = $('#menu');
  const setMenu = open => { menu.classList.toggle('open', open); burger.setAttribute('aria-expanded', open); };
  burger.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  menu.addEventListener('click', () => setMenu(false));
  $$('a[href="#"]').forEach(a => a.addEventListener('click', e => e.preventDefault()));

  /* scale design-size stages to their containers */
  const stages = $$('.stage').map(el => {
    const box = el.parentElement;
    el.style.setProperty('--w', el.dataset.w + 'px');
    el.style.setProperty('--h', el.dataset.h + 'px');
    return { el, box };
  });
  function fit() {
    stages.forEach(({ el, box }) => {
      const w = +el.dataset.w, h = +el.dataset.h;
      const cs = getComputedStyle(box);
      const bw = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (!bw) return;
      /* on narrow screens crop the empty sides of wide panels so UI stays readable */
      const crop = el.dataset.small && bw < 620 ? +el.dataset.small : 0;
      const s = bw / (crop || w);
      el.style.setProperty('--s', s);
      el.style.marginLeft = crop ? (-(w - crop) / 2) * s + 'px' : '';
      el.style.marginBottom = h * (s - 1) + 'px';
      el.style.marginRight = w * (s - 1) + 'px';
      if (box.matches('.panel')) box.style.height = h * s + 'px';
    });
  }
  fit();
  addEventListener('resize', fit);

  /* stats: only the last five steps roll in, digit by digit */
  const STEPS = 5, DURATION = 2200, STAGGER = 450;
  if (!calm) {
    const rolls = $$('[data-count]').map(el => {
      const end = +el.dataset.count;
      const values = Array.from({ length: STEPS + 1 }, (_, k) => String(end - STEPS + k));
      el.setAttribute('aria-label', end);
      el.textContent = '';
      const cols = [...values[STEPS]].map((last, pos) => {
        /* distinct digits this column passes through, and the step at which each change happens */
        const digits = [values[0][pos]], at = [];
        values.forEach((v, k) => {
          if (k && v[pos] !== values[k - 1][pos]) { digits.push(v[pos]); at.push(k); }
        });
        const col = document.createElement('span');
        col.className = 'roll';
        col.setAttribute('aria-hidden', 'true');
        col.innerHTML = `<b>${last}</b><span>${digits.map(d => `<i>${d}</i>`).join('')}</span>`;
        el.append(col);
        return { strip: col.lastChild, at };
      });
      const draw = p => cols.forEach(({ strip, at }) => {
        const offset = at.reduce((sum, k) => sum + Math.min(1, Math.max(0, p - (k - 1))), 0);
        strip.style.transform = `translateY(${-offset * 1.1}em)`;
      });
      draw(0);
      return { box: el.closest('.num'), draw };
    });
    const roll = ({ draw }) => {
      let start;
      const tick = t => {
        start ??= t;
        const k = Math.min(1, (t - start) / DURATION);
        draw(STEPS * (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2));
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    /* 1, 2, 3 start with a short delay and count together */
    const co = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      co.disconnect();
      rolls.forEach((item, k) => setTimeout(roll, 500 + k * STAGGER, item));
    }, { threshold: 0.6 });
    co.observe(rolls[0].box);
  }

  /* looping blocks: run only while visible */
  const loops = {
    hero(el) {
      const slides = $$('.slide', el);
      let i = 0;
      return { every: 3200, step() {
        slides[i].classList.replace('on', 'out');
        const prev = slides[i];
        setTimeout(() => prev.classList.remove('out'), 600);
        i = (i + 1) % slides.length;
        slides[i].classList.add('on');
      } };
    },
    bank(el) {
      const card = $('.dcard', el), fill = $('.bar i', card), label = $('.task-meta b:last-child', card);
      const total = parseFloat(label.textContent);
      let raf, waiting;
      const draw = k => {
        fill.style.transform = `scaleX(${k})`;
        label.textContent = Math.round(total * k) + '%';
      };
      /* height follows the scroll: up near the middle of the screen, back down past it;
         on desktop the card also drifts after the mouse, like the hero layers */
      let lift = 0, tx = 0, ty = 0, x = 0, y = 0, raf2 = 0;
      const frame = () => {
        const box = el.getBoundingClientRect();
        const centre = box.top + box.height * 0.35;
        const near = Math.max(0, Math.min(1, (1 - Math.abs(centre - innerHeight / 2) / (innerHeight / 2)) / 0.75));
        const target = near * near * (3 - 2 * near);
        lift += (target - lift) * 0.08;
        x += (tx - x) * 0.07;
        y += (ty - y) * 0.07;
        const settled = Math.abs(target - lift) + Math.abs(tx - x) + Math.abs(ty - y) < 0.003;
        if (settled) [lift, x, y] = [target, tx, ty];
        card.style.setProperty('--lift', lift.toFixed(3));
        card.style.setProperty('--mx', (x * 7 * lift).toFixed(2) + 'px');
        card.style.setProperty('--my', (y * 5 * lift).toFixed(2) + 'px');
        raf2 = settled ? 0 : requestAnimationFrame(frame);
      };
      const wake = () => (raf2 ||= requestAnimationFrame(frame));
      addEventListener('scroll', wake, { passive: true });
      addEventListener('resize', wake);
      if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
        addEventListener('mousemove', e => {
          if (!el.classList.contains('play')) return;
          tx = (e.clientX / innerWidth) * 2 - 1;
          ty = (e.clientY / innerHeight) * 2 - 1;
          wake();
        }, { passive: true });
        document.documentElement.addEventListener('mouseleave', () => { tx = ty = 0; wake(); });
      }
      wake();
      /* the bar refills on every step */
      const run = () => {
        cancelAnimationFrame(raf);
        clearTimeout(waiting);
        draw(0);
        waiting = setTimeout(() => {
          let start;
          const tick = t => {
            start ??= t;
            const k = Math.min(1, (t - start) / 1800);
            draw(1 - Math.pow(1 - k, 3));
            if (k < 1) raf = requestAnimationFrame(tick);
          };
          raf = requestAnimationFrame(tick);
        }, 500);
      };
      run();
      return { every: 5200, step: run };
    },
    /* the pill leaves upwards, the next one arrives from below */
    pills(el) {
      const pills = $$('.hpill', el);
      let i = 0;
      return { every: 2800, step() {
        const prev = pills[i];
        prev.classList.replace('on', 'out');
        setTimeout(() => prev.classList.remove('out'), 700);
        i = (i + 1) % pills.length;
        pills[i].classList.add('on');
      } };
    },
    sheets: el => focusCycle($$('.sheet', el)),
    deadlines: el => focusCycle($$('.orphan', el), 1100),
    history(el) {
      const cycle = focusCycle($$('.source', el), 1300);
      const label = $('[data-type]', el), full = label.dataset.type;
      let timer;
      return { every: cycle.every, step() {
        if (cycle.step() !== 0) return;
        let c = 0;
        clearInterval(timer);
        timer = setInterval(() => {
          label.textContent = full.slice(0, ++c);
          if (c >= full.length) clearInterval(timer);
        }, 60);
      } };
    },
    clients(el) {
      const rows = $$('.crow', el), toast = $('.toast', el);
      let i = 0;
      const show = () => {
        rows.forEach((r, k) => r.classList.toggle('lift', k === i));
        toast.classList.remove('on');
        setTimeout(() => {
          toast.style.top = rows[i].offsetTop + rows[i].offsetHeight - 14 + 'px';
          toast.classList.add('on');
        }, 650);
      };
      rows[1].classList.add('lift');
      i = 1;
      show();
      return { every: 3000, step() { i = (i + 1) % rows.length; show(); } };
    },
    tasks(el) {
      const rows = $$('.trow', el), floats = $$('.float', el);
      const pending = rows.filter(r => r.dataset.done === '0');
      const original = pending.map(r => r.innerHTML);
      const doneN = $('[data-done-count]', el), waitN = $('[data-wait-count]', el), bar = $('.split .done', el);
      let i = 0;
      floats.forEach((f, k) => setTimeout(() => f.classList.add('show'), 600 + k * 700));
      const counts = n => {
        doneN.textContent = 75 + n;
        waitN.textContent = 210 - n;
        bar.style.width = ((75 + n) / 307) * 100 + '%';
      };
      return { every: 2600, step() {
        if (i === pending.length) {
          pending.forEach((r, k) => (r.innerHTML = original[k]));
          counts((i = 0));
          return;
        }
        const r = pending[i++];
        const tick = rows[0].querySelector('.st').innerHTML;
        $('.st', r).innerHTML = tick;
        for (const [cls, key] of [['dt', 'date'], ['rf', 'ref'], ['rs', 'res']]) {
          const cell = $('.' + cls, r);
          cell.textContent = r.dataset[key];
          cell.classList.remove('muted');
        }
        r.classList.add('flash');
        setTimeout(() => r.classList.remove('flash'), 900);
        counts(i);
      } };
    },
  };
  function focusCycle(items, every = 1600) {
    let i = -1;
    return { every, step() {
      i = (i + 1) % items.length;
      items.forEach((it, k) => it.classList.toggle('focus', k === i));
      return i;
    } };
  }

  if (!calm) {
    $$('[data-loop]').forEach(el => {
      let loop, timer;
      new IntersectionObserver(([e]) => {
        el.classList.toggle('play', e.isIntersecting);
        clearInterval(timer);
        if (!e.isIntersecting) return;
        loop ??= loops[el.dataset.loop](el);
        timer = setInterval(() => !document.hidden && loop.step(), loop.every);
      }, { threshold: 0.35 }).observe(el.closest('.hero-front, .art, .panel') || el);
    });
  } else {
    $$('.crow')[1].classList.add('lift');
  }

  /* mouse parallax in the hero */
  const hero = $('.hero');
  const layers = $$('.px', hero);
  const tilted = $('.hero-card', hero);
  if (!calm && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const frame = () => {
      x += (tx - x) * 0.07;
      y += (ty - y) * 0.07;
      layers.forEach(l => {
        const d = +l.dataset.depth;
        l.style.transform = `translate3d(${(x * d).toFixed(2)}px, ${(y * d * 0.6).toFixed(2)}px, 0)`;
      });
      /* the task card also turns in perspective to face the cursor */
      tilted.style.setProperty('--ry', (x * 16).toFixed(2) + 'deg');
      tilted.style.setProperty('--rx', (y * -13).toFixed(2) + 'deg');
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(frame) : 0;
    };
    const aim = (nx, ny) => { tx = nx; ty = ny; raf ||= requestAnimationFrame(frame); };
    addEventListener('mousemove', e => {
      if (scrollY > hero.offsetTop + hero.offsetHeight) return;
      aim((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', () => aim(0, 0));
  }

  /* section headings fill with colour letter by letter while scrolling */
  if (!calm) {
    const heads = $$('main h2').map(h => {
      h.setAttribute('aria-label', h.innerText.replace(/\s+/g, ' ').trim());
      const letters = [];
      const split = node => [...node.childNodes].forEach(child => {
        if (child.nodeType === 1) return split(child);
        const parts = child.textContent.split(/(\s+)/).filter(Boolean).map(part => {
          if (!part.trim()) return document.createTextNode(part);
          const word = document.createElement('span');
          word.className = 'word';
          word.setAttribute('aria-hidden', 'true');
          for (const ch of part) {
            const letter = document.createElement('span');
            letter.className = 'ch';
            letter.textContent = ch;
            word.append(letter);
            letters.push(letter);
          }
          return word;
        });
        child.replaceWith(...parts);
      });
      split(h);
      h.classList.add('fill');
      return { h, letters, filled: 0 };
    });
    let queued = 0;
    const paint = () => {
      queued = 0;
      heads.forEach(item => {
        /* starts when the heading enters from below, full once it is just above the middle */
        /* a heading near the page end can't get that high, so it finishes where the page stops */
        const top = item.h.getBoundingClientRect().top, from = innerHeight * 0.92;
        const left = document.documentElement.scrollHeight - innerHeight - scrollY;
        const to = Math.max(innerHeight * 0.42, top - left + 2);
        const p = (from - top) / Math.max(1, from - to);
        const n = Math.round(Math.max(0, Math.min(1, p)) * item.letters.length);
        if (n === item.filled) return;
        item.letters.forEach((l, k) => l.classList.toggle('on', k < n));
        item.filled = n;
      });
    };
    const queue = () => (queued ||= requestAnimationFrame(paint));
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    paint();
  }
})();
