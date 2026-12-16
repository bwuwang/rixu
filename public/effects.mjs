// Only committed changes should trigger a celebration. A linked task can complete a goal.
export function completion(previous, next) {
  const oldGoals = new Map(previous.goals.map(goal => [goal.id, goal.progress]));
  const achieved = next.goals.find(({ id, progress }) => progress.achieved && oldGoals.get(id)?.achieved === false);
  if (achieved) return { big: true, message: `计划达成 · ${achieved.title}` };
  const open = new Set(previous.tasks.filter(task => !task.done).map(task => task.id));
  const task = next.tasks.find(task => task.done && open.has(task.id));
  if (task) {
    if (task.date === next.day && !next.tasks.some(item => item.date === next.day && !item.done)) {
      return { big: true, message: "今日任务全部完成" };
    }
    return { taskId: task.id };
  }
  if (next.goals.some(({ id, progress }) => progress.done > oldGoals.get(id)?.done)) return {};
  return null;
}

const colors = {
  coast: ["#15aafa", "#ffd149", "#ff795e", "#3474ff", "#39e5d5", "#f5fdff"],
  pulse: ["#d5ff56", "#d5ff56", "#b095ff", "#fdffb6", "#fcffef"],
  paper: ["#db4832", "#ed9c27", "#ffc548", "#528379", "#38302a", "#f59a8c"],
  classic: ["#20ae87", "#eeaa4d", "#92d9c8", "#ca8dce", "#fef9dd"],
};

export function partyColors(name){
  const scene=Object.hasOwn(colors,name)?name:"coast";
  return {scene,colors:colors[scene]};
}

const random = (a, b) => a + Math.random() * (b - a);
const clamp = n => Math.max(0, Math.min(1, n));
const tau = Math.PI * 2;

export function createEffects(reduced) {
  let canvas, ctx, loop;
  let flakes = [];
  function clear() {
    cancelAnimationFrame(loop);
    canvas?.remove();
    canvas = ctx = null;
    flakes = [];
  }
  function paint(now) {
    if (reduced() || document.hidden || !flakes.length) return clear();
    const width = canvas.clientWidth, height = canvas.clientHeight;
    ctx.clearRect(0, 0, width, height);
    flakes = flakes.filter(p => {
      const t = (now - p.start) / 1000;
      if (t < 0) return true;
      if (t > p.life) return false;
      const flight = (1 - Math.exp(-p.drag * t)) / p.drag;
      const x = p.x + p.dx * flight + p.drift * t * Math.sin(p.spin + 5 * t);
      const y = p.y + p.dy * flight + p.gravity * t * t;
      if (y > height + 20 && t > .2) return false;
      const phase = p.spin + t * p.speed;
      const size = p.size * Math.min(1, (p.life - t) * 5);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(phase);
      ctx.globalAlpha = clamp(6 * (p.life - t));
      ctx.fillStyle = ctx.strokeStyle = p.color;
      if (p.kind === 0) {
        // A tumbling piece of foil.
        ctx.scale(.18 + .82 * Math.abs(Math.sin(phase)), 1);
        ctx.fillRect(-size * .42, -size * .78, size * .84, size * 1.56);
      } else if (p.kind === 1) {
        ctx.beginPath();
        for (let j = 0; j < 8; j++) {
          const r = j % 2 ? size * .28 : size;
          ctx.lineTo(r * Math.cos(j * tau / 8), r * Math.sin(j * tau / 8));
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 2) {
        ctx.lineWidth = Math.max(1, size * .28);
        ctx.beginPath();
        ctx.moveTo(0, -size * 2);
        ctx.bezierCurveTo(-size * 2, -size, size * 2, size, 0, size * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, size * .48, 0, tau);
        ctx.fill();
      }
      ctx.restore();
      return true;
    });
    loop = requestAnimationFrame(paint);
  }
  function celebrate(scene, origin, big = false) {
    if (reduced() || document.hidden) return;
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "party";
      canvas.setAttribute("aria-hidden", "true");
      const dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = innerWidth * dpr;
      canvas.height = innerHeight * dpr;
      ctx = canvas.getContext("2d");
      if (!ctx) return clear();
      ctx.scale(dpr, dpr);
      document.body.append(canvas);
      loop = requestAnimationFrame(paint);
    }
    const palette = colors[scene];
    const w = innerWidth, height = innerHeight;
    const start = performance.now();
    const count = big ? (w < 650 ? 124 : 194) : 25;
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const angle = big ? random(.14, .99) : random(-1.75, 1.75);
      const speed = big ? random(.93, 1.75) : random(.5, 1.2);
      flakes.push({
        x: big ? (side === 1 ? 0 : w) : origin?.x ?? w / 2,
        y: big ? height * .82 : origin?.y ?? height / 2,
        dx: Math.sin(angle) * speed * (big ? side * w * .95 : 310),
        dy: -Math.cos(angle) * speed * (big ? height * 1.53 : 355),
        spin: random(0, tau), speed: random(-9, 9), drift: random(7, 36),
        drag: big ? 1.9 : 3.8, gravity: big ? height * .36 : 203,
        life: big ? random(1.45, 2.35) : random(.45, .92),
        size: random(big ? 5 : 2.7, big ? 10.5 : 6.8),
        kind: scene === "pulse" ? Number(Math.random() < .4) : i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : i % 4 === 0 ? 3 : 0,
        color: palette[Math.floor(Math.random() * palette.length)],
        start: start + Math.random() * (big ? 275 : 70) + (big && i > count * .67 ? 280 : 0),
      });
    }
    flakes = flakes.slice(-260);
  }
  window.addEventListener("resize", clear);
  document.addEventListener("visibilitychange", () => { if (document.hidden) clear(); });
  const ease = "cubic-bezier(.18,.8,.25,1)";
  function animate(node, frames, duration, delay = 0, easing = ease) {
    if (!reduced()) node?.animate?.(frames, { duration, delay, easing, fill: "backwards" });
  }
  function slideMarker(target, from) {
    if (!target || !from?.width || reduced()) return;
    const to = target.getBoundingClientRect();
    const dx = from.left + (from.width - to.width) / 2 - to.left;
    if (!to.width || Math.abs(dx) < 1) return;
    target.animate([
      { transform: `translateX(${dx}px) scaleX(${from.width / to.width})` },
      { transform: `translateX(${dx * .38}px) scaleX(1.18)`, offset: .49 },
      { transform: "none" }
    ], { duration: 370, easing: "cubic-bezier(.19,.82,.26,1.08)", pseudoElement:"::before" });
    animate(target.querySelector(".icon"), { transform:["scale(.75)", "scale(1.16)", "none"] }, 320, 60);
  }
  function transition(app, entering) {
    if (reduced()) return () => {};
    const active = [".dock [aria-current]", ".segments [aria-pressed=true]", ".presets [aria-pressed=true]"];
    const before = active.map(selector => app.querySelector(selector)?.getBoundingClientRect());
    const bars = entering ? [] : [...app.querySelectorAll(".progress-bar")].map(bar => +bar.ariaValueNow);
    const arc = app.querySelector(".instrument[data-state=idle] [data-arc]");
    const offset = arc?.style.strokeDashoffset;
    const days = new Map([...app.querySelectorAll(".day-dot[data-date]")].map(d => [d.dataset.id + d.dataset.date, d.className]));
    return () => {
      active.forEach((selector, i) => {
        if (!entering || !i) slideMarker(app.querySelector(selector), before[i]);
      });
      app.querySelectorAll(".progress-bar").forEach((bar, i) => {
        const from = bars[i] || 0;
        const to = +bar.ariaValueNow;
        if (from !== to) animate(bar.firstElementChild, { width:[from + "%", to + "%"] }, 510, entering ? 100 : 0);
      });
      const ring = app.querySelector(".instrument[data-state=idle] [data-arc]");
      if (ring && offset && offset !== ring.style.strokeDashoffset) {
        animate(ring, { strokeDashoffset:[offset, ring.style.strokeDashoffset] }, 360);
        const angle = n => 135 - 2.7 * n;
        animate(app.querySelector(".dial-knob"), { transform:[offset, ring.style.strokeDashoffset].map(n => `rotate(${angle(n)}deg)`) }, 360);
      }
      app.querySelectorAll(".day-dot[data-date]").forEach((d, i) => {
        const prev = days.get(d.dataset.id + d.dataset.date);
        if (prev !== d.className) animate(d, { opacity: [.45, 1, 1], transform:["scale(.72)", "scale(1.08)", "none"] }, 350, prev ? 0 : i % 7 * 25);
      });
    };
  }
  function reveal(page) {
    if (reduced()) return;
    animate(page.querySelector(".sky-title"), { opacity: [0, 1], transform: ["translateY(12px)", "none"] }, 520);
    animate(page.querySelector(".coast-week"), { opacity: [0, 1], transform: ["translateY(18px) scale(.98)", "none"] }, 600, 42);
    animate(page.querySelector(".dial-face"), { opacity: [0, 1], transform: ["rotate(-58deg) scale(.86)", "none"] }, 820);
    animate(page.querySelector(".paper-pad"), { opacity: [0, 1], transform: ["translateY(-14px) rotate(-4deg)", "rotate(1.4deg)"] }, 620, 80);
    [...page.querySelectorAll(".entry-row")].slice(0, 9).forEach((row, i) => {
      animate(row, { opacity: [0, 1], transform: ["translateY(10px)", "none"] }, 380, 50 + i * 42);
    });
  }
  function tick(view, text) {
    view.toggleAttribute("data-long",text.length>5);
    if (view.textContent === text) return;
    if (!view.matches(".digits, .focus-clock, .hero-clock .timer") || reduced()) {
      view.textContent = text;
      return;
    }
    const prev = view.textContent;
    view.replaceChildren(...[...text].map((value, i) => {
      const span = document.createElement("span");
      span.textContent = value;
      if (prev[i] !== value) animate(span, { opacity: [.3, 1], transform: ["translateY(-12%)", "none"] }, 230);
      return span;
    }));
  }
  function sweep(page, focus) {
    const arc = page.querySelector("[data-arc]");
    if (!arc || !focus) return;
    const left = focus ? Math.max(0, focus.paused ? focus.remaining : focus.endsAt - Date.now()) : 0;
    const fraction = 1 - clamp(left / (focus.durationMs || left || 1));
    arc.style.strokeDashoffset = String(100 * fraction);
    if (!focus || focus.paused || !left || reduced()) return;
    arc.animate([{ strokeDashoffset: String(100 * fraction) }, { strokeDashoffset: "100" }],
      { duration: left, fill: "forwards", easing: "linear" });
  }

  function turn(direction, offset, paper) {
    const panel = document.querySelector("[data-swipe]");
    if (!panel || reduced()) return;
    if (paper) panel.classList.add("turning");
    panel.style.transformOrigin = direction > 0 ? "left center" : "right center";
    animate(panel, paper ? {
      opacity: [.4, 1],
      transform: [`perspective(900px) rotateY(${direction * 52}deg)`, "none"],
    } : { opacity: [.35, 1], transform: [`translateX(${direction * 55}px)`, "none"] }, paper ? 515 : 350);
    const marker = document.querySelector(".week-halo");
    if (marker && offset) {
      const dx = offset - marker.getBoundingClientRect().left;
      animate(marker, { transform: [`translateX(${dx}px)`, `translateX(${dx * .48}px) scaleX(1.22) scaleY(.88)`, "scaleX(.95) scaleY(1.04)", "none"],
        offset: [0, .3, .8, 1] }, 420, 0, "cubic-bezier(.24,.75,.25,1)");
    }
  }

  // Keep background motion and progress continuous when the app replaces the page.
  function snapshot(app) {
    if (reduced()) return () => {};
    const rows = "[data-entry], [data-row-key]";
    const key = row => row.dataset.entry || row.dataset.rowKey;
    const positions = new Map([...app.querySelectorAll(rows)].map(row => [key(row), row.getBoundingClientRect().top]));
    const level = app.querySelector(".tide-fill")?.style.transform;
    const total = app.querySelector("[data-total]")?.dataset.total;
    const oldDate = app.querySelector(".sky-title time, .paper-date time")?.dateTime;
    const prevTool = app.querySelector(".starter-tool[aria-pressed=true]")?.dataset.id;
    const playing = app.querySelector(".instrument")?.dataset.state;
    const times = [...app.querySelectorAll("[data-ambient]")].map(node =>
      node.getAnimations().map(animation => animation.currentTime));
    const bar = app.querySelector("[data-count]");
    const previous = bar?.dataset.count;
    const task = app.querySelector("[data-next]")?.dataset.next;
    return () => {
      const tide = app.querySelector(".tide-fill");
      if (tide && level && tide.style.transform !== level) {
        animate(tide, { transform: [level,tide.style.transform] }, 730, 0, "cubic-bezier(.2,.82,.29,1.16)");
      }
      const balance = app.querySelector("[data-total]");
      if (balance && total !== balance.dataset.total) {
        animate(balance, { opacity:[.45,1], transform:["translateY(8px)", "none"] }, 380);
      }
      const tool = app.querySelector(".starter-tool[aria-pressed=true]");
      if (tool && tool.dataset.id !== prevTool) {
        animate(app.querySelector(".flight"), {
          transform:["none","translate(26px,-8px) rotate(-6deg)","none"]
        }, 640);
      }
      if (oldDate === app.querySelector(".sky-title time, .paper-date time")?.dateTime) {
        let count = 0;
        for (const row of app.querySelectorAll(rows)) {
          if (!positions.has(key(row))) {
            animate(row, { transform:["translateY(12px)", "none"], opacity:[0,1] }, 340, Math.min(count++ * 35, 175));
            continue;
          }
          const delta = positions.get(key(row)) - row.getBoundingClientRect().top;
          if (!delta || Math.abs(delta) > innerHeight) continue;
          animate(row, { transform: [`translateY(${delta}px)`, "none"], opacity: [1, delta < 0 ? .5 : 1, 1] }, 400, playing ? 90 : 0);
        }
      }
      if (playing && playing !== "running" && app.querySelector('[data-state="running"]')) {
        animate(app.querySelector(".dial-face"), {
          transform: ["scale(.96)", "scale(1.025)", "scale(1)"], opacity: [.6, 1, 1],
        }, 610);
      }
      app.querySelectorAll("[data-ambient]").forEach((node, i) => {
        node.getAnimations().forEach((animation, j) => {
          if (times[i]?.[j] != null) animation.currentTime = times[i][j];
        });
      });
      const progress = app.querySelector("[data-count]");
      const current = progress?.dataset.count;
      if (previous && current && previous !== current) {
        animate(app.querySelector(".paper-seal"), { transform:["scale(1.7) rotate(-20deg)", "scale(.92) rotate(-13deg)", "rotate(-12deg)"], opacity:[0,1,1] }, 490, 120);
        animate(progress, { transform: ["scale(1)", "scale(1.07)", "scale(1)"] }, 390);
        animate(app.querySelector(".queue-bar .filled:last-child"), { transform: ["scaleX(.1)", "none"] }, 380);
      }
      const next = app.querySelector("[data-next]");
      if (next && task && task !== next.dataset.next) {
        animate(next, { opacity: [.4, 1], transform: ["translateY(9px)", "none"] }, 370);
      }
    };
  }
  function switchScene(update) {
    clear();
    if (reduced() || !document.startViewTransition) return update();
    const transition = document.startViewTransition(update);
    transition.ready.catch(() => {});
    return transition.updateCallbackDone;
  }
  return { animate, slideMarker, transition, reveal, celebrate, tick, sweep, turn, snapshot, switchScene, clear, reduced };
}
