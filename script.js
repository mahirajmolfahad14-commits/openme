(() => {
  "use strict";

  const canvas = document.getElementById("art");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  const replay = document.getElementById("replay");
  const headline = document.getElementById("message");
  const kicker = document.getElementById("kicker");
  const sub = document.getElementById("submessage");
  const eyebrow = document.getElementById("eyebrow");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Render at a deliberately modest internal resolution: fewer pixels, less work.
  const SCALE = 0.58;
  const CELL = 4;
  const COUNT_LIMIT = 1550;
  const INTRO = 1.1;
  const BLOOM_END = 4.4;
  const MORPH_START = 7.2;
  const MORPH_END = 12.0;
  const GOLD = ["#f5d59b", "#e9b96f", "#d99b50", "#c9823e", "#ffe2ad"];
  let width = 1, height = 1, dpr = 1, particles = [];
  let flowerPoints = [], textPoints = [], heartPoints = [];
  let start = performance.now(), lastFrame = 0, raf = 0, finished = false;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    width = Math.max(1, Math.floor(rect.width * SCALE));
    height = Math.max(1, Math.floor(rect.height * SCALE));
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    buildTargets();
    buildParticles();
  }

  function sampleMask(draw, step = CELL) {
    const off = document.createElement("canvas");
    off.width = width; off.height = height;
    const c = off.getContext("2d", { willReadFrequently: true });
    draw(c);
    const data = c.getImageData(0, 0, width, height).data;
    const pts = [];
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        if (data[(y * width + x) * 4 + 3] > 80) pts.push({ x: x + rand(-.7,.7), y: y + rand(-.7,.7) });
      }
    }
    return pts;
  }

  function flowerShape(c) {
    const cx = width * .5, cy = height * .48;
    const unit = Math.min(width, height) * .245;
    // Stem and leaves
    c.lineCap = "round"; c.lineJoin = "round";
    c.strokeStyle = "#c18b4d"; c.lineWidth = Math.max(2, unit * .055);
    c.beginPath(); c.moveTo(cx, cy + unit * .42); c.bezierCurveTo(cx + unit*.05, cy+unit*.85, cx-unit*.06, cy+unit*1.2, cx+unit*.02, cy+unit*1.65); c.stroke();
    c.fillStyle = "#8e8950";
    for (const sign of [-1,1]) {
      c.beginPath(); c.moveTo(cx, cy+unit*(.93+sign*.13)); c.quadraticCurveTo(cx+sign*unit*.75, cy+unit*.75, cx+sign*unit*.9, cy+unit*1.18); c.quadraticCurveTo(cx+sign*unit*.35, cy+unit*1.25, cx, cy+unit*(.93+sign*.13)); c.fill();
    }
    // Six soft petals with a warm centre.
    for (let i=0;i<8;i++) {
      const a = i * Math.PI/4;
      c.save(); c.translate(cx,cy); c.rotate(a);
      const g = c.createLinearGradient(0,-unit*.1,0,-unit*1.05);
      g.addColorStop(0,"#f4d9a8"); g.addColorStop(.55, i%2 ? "#dfa75f" : "#edc27e"); g.addColorStop(1,"#a96736");
      c.fillStyle = g;
      c.beginPath(); c.ellipse(0,-unit*.57,unit*.26,unit*.59,0,0,Math.PI*2); c.fill();
      c.restore();
    }
    const rg = c.createRadialGradient(cx-unit*.04,cy-unit*.06,1,cx,cy,unit*.23);
    rg.addColorStop(0,"#ffe7b5"); rg.addColorStop(.55,"#d99548"); rg.addColorStop(1,"#8d512b");
    c.fillStyle=rg; c.beginPath(); c.arc(cx,cy,unit*.22,0,Math.PI*2); c.fill();
    // Tiny golden pollen points.
    c.fillStyle="#ffe4a9";
    for(let i=0;i<32;i++){const a=i*2.399,r=unit*(.04+.15*((i%7)/7));c.fillRect(cx+Math.cos(a)*r,cy+Math.sin(a)*r,2.2,2.2);}
  }

  function textShape(c) {
    const maxW = width * .88;
    const fontSize = Math.min(width * .115, height * .14, 34);
    c.textAlign = "center"; c.textBaseline = "middle";
    c.font = `600 ${fontSize}px Georgia, serif`;
    c.fillStyle = "#fff";
    c.shadowColor = "#fff"; c.shadowBlur = 1;
    c.fillText("I LOVE YOU", width/2, height*.43, maxW);
    c.fillText("DARLING", width/2, height*.57, maxW);
    c.shadowBlur = 0;
  }

  function heartShape(c) {
    const size = Math.min(width,height)*.042;
    const positions = [[.19,.49],[.81,.49],[.28,.72],[.72,.72],[.5,.31]];
    c.fillStyle = "#fff";
    for(const [x,y] of positions) {
      c.save(); c.translate(width*x,height*y); c.scale(size/18,size/18);
      c.beginPath(); c.moveTo(0,15); c.bezierCurveTo(-28,-3,-15,-19,0,-7); c.bezierCurveTo(15,-19,28,-3,0,15); c.fill(); c.restore();
    }
  }

  function buildTargets() {
    flowerPoints = sampleMask(flowerShape);
    textPoints = sampleMask(textShape, 3);
    heartPoints = sampleMask(heartShape, 3);
    if (!flowerPoints.length || !textPoints.length) return;
    // Keep the animation light even on entry-level phones.
    if (flowerPoints.length > COUNT_LIMIT) {
      const stride = flowerPoints.length / COUNT_LIMIT;
      flowerPoints = Array.from({length:COUNT_LIMIT},(_,i)=>flowerPoints[Math.floor(i*stride)]);
    }
  }

  function nearestSpread(points, count) {
    const out = [];
    for (let i=0;i<count;i++) out.push(points[Math.floor(i*points.length/count)] || {x:width/2,y:height/2});
    return out;
  }

  function buildParticles() {
    if (!flowerPoints.length || !textPoints.length) return;
    const targets = nearestSpread(textPoints, flowerPoints.length);
    const hearts = nearestSpread(heartPoints, Math.max(1, Math.floor(flowerPoints.length*.10)));
    particles = flowerPoints.map((p,i)=>({
      x:p.x, y:p.y, sx:p.x, sy:p.y,
      tx:targets[i].x, ty:targets[i].y,
      hx:0, hy:0, heart:i < hearts.length ? hearts[i] : null,
      phase:rand(0,Math.PI*2), drift:rand(1,5), size:rand(1.0,2.0),
      color:GOLD[Math.floor(rand(0,GOLD.length))]
    }));
    // A few extra heart particles appear as the words settle.
    for (const h of hearts) particles.push({
      x:width/2, y:height/2, sx:width/2, sy:height/2,
      tx:h.x, ty:h.y, heart:h, phase:rand(0,6.28), drift:rand(1,4),
      size:rand(1.2,2.2), color:"#f6c6a0"
    });
  }

  function drawFlowerAccent(t) {
    if (t > MORPH_END) return;
    const a = 1 - ease((t-MORPH_START)/(MORPH_END-MORPH_START));
    if (a <= 0) return;
    const cx=width*.5, cy=height*.48, r=Math.min(width,height)*.25;
    ctx.save(); ctx.globalAlpha=a*.22; ctx.strokeStyle="#e9b96f"; ctx.lineWidth=.7;
    ctx.beginPath(); ctx.arc(cx,cy,r*1.55,0,Math.PI*2); ctx.stroke(); ctx.restore();
  }

  function render(now) {
    raf = 0;
    if (document.hidden) return;
    if (now-lastFrame < 32 && !reducedMotion) { raf=requestAnimationFrame(render); return; }
    lastFrame = now;
    const elapsed = reducedMotion ? 13 : (now-start)/1000;
    const bloom = ease((elapsed-INTRO)/(BLOOM_END-INTRO));
    const morph = ease((elapsed-MORPH_START)/(MORPH_END-MORPH_START));
    ctx.clearRect(0,0,width,height);
    drawFlowerAccent(elapsed);

    for (const p of particles) {
      const float = (1-morph) * (1-bloom*.45);
      const x = lerp(p.sx,p.tx,morph) + Math.sin(elapsed*.8+p.phase)*p.drift*float;
      const y = lerp(p.sy,p.ty,morph) + Math.cos(elapsed*.72+p.phase)*p.drift*float;
      const appear = ease((elapsed-(p.phase%1)*.35)/INTRO);
      const alpha = appear * (p.heart ? .96 : .82);
      ctx.globalAlpha=alpha;
      ctx.fillStyle=p.color;
      const s=p.size*(.78+.22*Math.sin(elapsed*1.3+p.phase));
      ctx.fillRect(x-s/2,y-s/2,s,s);
      if (morph>.72 && p.heart && Math.random()<.018) {
        ctx.fillStyle="#ffe1bc"; ctx.fillRect(x+2,y-2,1.5,1.5);
      }
    }
    ctx.globalAlpha=1;

    if (elapsed < MORPH_START) {
      eyebrow.textContent = elapsed < 2.2 ? "A moment, just for you" : "A little warmth, gathered";
      kicker.textContent = "FROM MY HEART TO YOURS";
      headline.innerHTML = elapsed < 3.5 ? "Something lovely<br>is taking shape." : "A flower, made<br>of little moments.";
      sub.textContent = "Just for you.";
    } else {
      eyebrow.textContent = "Every little piece, for you";
      kicker.textContent = "AND EVERY PIXEL MEANS IT";
      headline.innerHTML = "I love you,<br><em>darling.</em>";
      sub.textContent = "In every little piece.";
    }
    if (elapsed > MORPH_END + 1) finished = true;
    if (!finished || !reducedMotion) raf=requestAnimationFrame(render);
  }

  function play() {
    if (raf) cancelAnimationFrame(raf);
    finished=false; start=performance.now(); lastFrame=0;
    if (reducedMotion) {
      // Reduced-motion users get the completed composition without a moving sequence.
      start -= 13000;
    }
    raf=requestAnimationFrame(render);
  }

  replay.addEventListener("click", play);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !finished && !raf) raf=requestAnimationFrame(render);
  });
  if ("ResizeObserver" in window) new ResizeObserver(() => resize()).observe(canvas);
  else window.addEventListener("resize", resize, {passive:true});
  resize();
  play();
})();
