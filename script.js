/* ============================================================================
   MAJELIS AKAD — Zhufira & Radifan
   Interactive Wedding Invitation Script
   ============================================================================ */

(() => {
  "use strict";

  /* --------------------------------------------------------------------------
     CONFIGURATION — Ubah tautan Google Maps atau file musik di sini jika perlu
     -------------------------------------------------------------------------- */
  const CONFIG = {
    // Waktu acara Akad Pernikahan (WIB / UTC+7)
    eventStartISO: "2027-03-17T07:00:00+07:00",
    eventEndISO: "2027-03-17T10:00:00+07:00",
    eventTitle: "Majelis Akad — Zhufira & Radifan",
    eventLocation: "Masjid Al-Huda, Griya Shanta",
    eventDescription:
      "Akad Pernikahan Zhufira Aulia Rimba Ajrina (Putri Bapak Moch. Agus Susanto & Ibu F. Vivianti) dan Hasyidan Mukhammad Radifan (Putra Bapak Alm. Chusnul Hidayat & Ibu Aina Niawaty).",

    // Masukkan tautan langsung Google Maps dari lokasi resmi bila ingin mengganti tautan pencarian default
    googleMapsUrl:
      "https://www.google.com/maps/search/?api=1&query=Masjid+Al-Huda+Griya+Shanta",

    // Path file audio MP3 latar (Wedding Nasheed — Muhammad Al Muqit).
    // Jika dikosongkan, website otomatis kembali ke instrumental bawaan Web Audio API.
    audioSrc: "assets/wedding-nasheed.mp3",
  };

  /* --------------------------------------------------------------------------
     DOM REFERENCES
     -------------------------------------------------------------------------- */
  const body = document.body;
  const openingScreen = document.getElementById("opening-screen");
  const openBtn = document.getElementById("open-invitation-btn");
  const mainWrapper = document.getElementById("main-wrapper");
  const musicToggle = document.getElementById("music-toggle");
  const mapsLink = document.getElementById("google-maps-link");
  const copyLocationBtn = document.getElementById("copy-location-btn");
  const saveCalendarBtn = document.getElementById("save-calendar-btn");
  const toastEl = document.getElementById("toast");
  const petalsCanvas = document.getElementById("petals-canvas");

  if (mapsLink && CONFIG.googleMapsUrl) {
    mapsLink.href = CONFIG.googleMapsUrl;
  }

  /* --------------------------------------------------------------------------
     PERSONALIZED GUEST NAME (?to=Nama+Tamu)
     -------------------------------------------------------------------------- */
  (function applyGuestName() {
    const params = new URLSearchParams(window.location.search);
    const guest = params.get("to") || params.get("kepada");
    if (!guest) return;
    const cleanName = guest.trim().slice(0, 80);
    if (!cleanName) return;
    const box = document.getElementById("guest-greeting");
    const nameEl = document.getElementById("guest-name");
    if (box && nameEl) {
      nameEl.textContent = cleanName;
      box.hidden = false;
    }
  })();

  /* --------------------------------------------------------------------------
     TOAST HELPER
     -------------------------------------------------------------------------- */
  let toastTimer = null;
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    // force reflow so CSS transition plays cleanly
    void toastEl.offsetWidth;
    toastEl.classList.add("is-shown");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("is-shown");
      setTimeout(() => {
        toastEl.hidden = true;
      }, 360);
    }, 2700);
  }

  /* --------------------------------------------------------------------------
     SOFT INSTRUMENTAL WEDDING MUSIC ENGINE
     - Uses user's MP3 if CONFIG.audioSrc is set
     - Otherwise synthesizes a serene, romantic felt-piano + harp + warm pad
       progression (F major / Canon-inspired "Garden of Blessings") offline
     -------------------------------------------------------------------------- */
  const MusicEngine = (() => {
    let isPlaying = false;
    let audioEl = null;
    let fadeTimer = null;
    const TARGET_VOLUME = 0.55;

    // Web Audio API synth state
    let ctx = null;
    let masterGain = null;
    let reverbNode = null;
    let schedulerTimer = null;
    let stepIndex = 0;

    // Warm romantic frequencies (Hz) — Key of F major
    const N = {
      F2: 87.31, G2: 98.0, A2: 110.0, Bb2: 116.54, C3: 130.81, D3: 146.83, E3: 164.81,
      F3: 174.61, G3: 196.0, A3: 220.0, Bb3: 233.08, C4: 261.63, D4: 293.66, E4: 329.63,
      F4: 349.23, G4: 392.0, A4: 440.0, Bb4: 466.16, C5: 523.25, D5: 587.33, E5: 659.25,
      F5: 698.46,
    };

    // 8-bar serene Garden of Blessings progression (F - C/E - Dm - Am - Bb - F/A - Gm7 - Csus4/C)
    const PROGRESSION = [
      { pad: [N.F3, N.A3, N.C4], arp: [N.F3, N.C4, N.A4, N.F4, N.G4, N.C4, N.A4, N.E5] },
      { pad: [N.E3, N.G3, N.C4], arp: [N.E3, N.C4, N.G4, N.E4, N.F4, N.C4, N.G4, N.C5] },
      { pad: [N.D3, N.F3, N.A3], arp: [N.D3, N.A3, N.F4, N.D4, N.E4, N.A3, N.F4, N.A4] },
      { pad: [N.A2, N.E3, N.A3], arp: [N.A2, N.E3, N.C4, N.A3, N.E4, N.C4, N.G4, N.E4] },
      { pad: [N.Bb2, N.F3, N.Bb3], arp: [N.Bb2, N.F3, N.D4, N.Bb3, N.F4, N.D4, N.A4, N.F4] },
      { pad: [N.A2, N.F3, N.C4], arp: [N.A2, N.F3, N.C4, N.A3, N.F4, N.C4, N.A4, N.F4] },
      { pad: [N.G2, N.D3, N.Bb3], arp: [N.G2, N.D3, N.Bb3, N.F4, N.D4, N.Bb3, N.G4, N.D4] },
      { pad: [N.C3, N.G3, N.C4], arp: [N.C3, N.G3, N.F4, N.E4, N.D4, N.C4, N.G4, N.E4] },
    ];

    // Gentle lyrical harp/bell melody floats sparsely above chords
    const MELODY = {
      0: N.A4, 3: N.C5, 6: N.F5,
      8: N.E5, 11: N.G4, 14: N.C5,
      16: N.D5, 19: N.F4, 22: N.A4,
      24: N.C5, 27: N.E4, 30: N.G4,
      32: N.F4, 35: N.Bb4, 38: N.D5,
      40: N.C5, 43: N.A4, 46: N.F4,
      48: N.Bb4, 51: N.G4, 54: N.D5,
      56: N.C5, 60: N.G4, 62: N.E4,
    };

    function createSoftReverb(audioCtx, duration = 3.2, decay = 2.6) {
      const rate = audioCtx.sampleRate;
      const length = Math.floor(rate * duration);
      const impulse = audioCtx.createBuffer(2, length, rate);
      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        for (let i = 0; i < length; i++) {
          const env = Math.pow(1 - i / length, decay);
          data[i] = (Math.random() * 2 - 1) * env * 0.55;
        }
      }
      const convolver = audioCtx.createConvolver();
      convolver.buffer = impulse;
      return convolver;
    }

    function playFeltNote(freq, startTime, duration, volume = 0.085, warmth = 1700) {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = "triangle";
      osc1.frequency.setValueAtTime(freq, startTime);

      osc2.type = "sine";
      osc2.frequency.setValueAtTime(freq * 2, startTime);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(warmth, startTime);
      filter.frequency.exponentialRampToValueAtTime(420, startTime + duration);

      const mix2 = ctx.createGain();
      mix2.gain.value = 0.16;

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(volume, startTime + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

      osc1.connect(filter);
      osc2.connect(mix2);
      mix2.connect(filter);
      filter.connect(gain);

      gain.connect(masterGain);
      gain.connect(reverbNode);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + duration + 0.06);
      osc2.stop(startTime + duration + 0.06);
    }

    function playPadChord(freqs, startTime, duration) {
      freqs.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, startTime);
        // tiny organic detune
        osc.detune.setValueAtTime((i - 1) * 3.5, startTime);

        filter.type = "lowpass";
        filter.frequency.setValueAtTime(900, startTime);

        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(0.022, startTime + 1.3);
        gain.gain.linearRampToValueAtTime(0.018, startTime + duration - 1.2);
        gain.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(reverbNode);
        gain.connect(masterGain);

        osc.start(startTime);
        osc.stop(startTime + duration + 0.1);
      });
    }

    function scheduleTick() {
      if (!isPlaying || !ctx) return;
      const now = ctx.currentTime + 0.06;
      const stepDuration = 0.62; // calm ~96 eighth-note feel (largo romantic)
      const totalSteps = PROGRESSION.length * 8;
      const bar = Math.floor(stepIndex / 8) % PROGRESSION.length;
      const beat = stepIndex % 8;
      const chord = PROGRESSION[bar];

      if (beat === 0) {
        playPadChord(chord.pad, now, stepDuration * 8.4);
      }

      const arpFreq = chord.arp[beat];
      if (arpFreq) {
        const vol = beat === 0 ? 0.088 : beat === 4 ? 0.068 : 0.05;
        playFeltNote(arpFreq, now, beat === 0 ? 3.2 : 2.1, vol, 1450);
      }

      const melFreq = MELODY[stepIndex % totalSteps];
      if (melFreq) {
        playFeltNote(melFreq, now + 0.02, 3.4, 0.052, 2200);
      }

      stepIndex = (stepIndex + 1) % totalSteps;
    }

    function initSynth() {
      if (ctx) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;

      reverbNode = createSoftReverb(ctx, 3.4, 2.5);
      const reverbGain = ctx.createGain();
      reverbGain.gain.value = 0.42;

      masterGain.connect(ctx.destination);
      reverbNode.connect(reverbGain);
      reverbGain.connect(ctx.destination);
    }

    function updateUI() {
      if (!musicToggle) return;
      musicToggle.classList.toggle("is-playing", isPlaying);
      musicToggle.setAttribute("aria-pressed", String(isPlaying));
    }

    function fadeAudio(el, targetVol, durationMs, onDone) {
      clearInterval(fadeTimer);
      const startVol = el.volume;
      const steps = 20;
      const stepMs = Math.max(16, Math.round(durationMs / steps));
      let current = 0;
      fadeTimer = setInterval(() => {
        current += 1;
        const progress = Math.min(1, current / steps);
        el.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * progress));
        if (progress >= 1) {
          clearInterval(fadeTimer);
          fadeTimer = null;
          if (onDone) onDone();
        }
      }, stepMs);
    }

    async function play() {
      if (isPlaying) return;

      if (CONFIG.audioSrc) {
        if (!audioEl) {
          audioEl = new Audio(CONFIG.audioSrc);
          audioEl.loop = true;
          audioEl.preload = "auto";
          audioEl.volume = 0;
        }
        try {
          await audioEl.play();
          isPlaying = true;
          updateUI();
          fadeAudio(audioEl, TARGET_VOLUME, 1400);
        } catch {
          showToast("Sentuh tombol musik untuk memutar lagu.");
        }
        return;
      }

      initSynth();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      isPlaying = true;
      masterGain.gain.cancelScheduledValues(ctx.currentTime);
      masterGain.gain.setValueAtTime(Math.max(masterGain.gain.value, 0.0001), ctx.currentTime);
      masterGain.gain.linearRampToValueAtTime(0.82, ctx.currentTime + 1.4);

      scheduleTick();
      schedulerTimer = setInterval(scheduleTick, 620);
      updateUI();
    }

    function pause() {
      if (!isPlaying) return;
      isPlaying = false;
      updateUI();

      if (audioEl) {
        fadeAudio(audioEl, 0, 420, () => {
          if (!isPlaying) audioEl.pause();
        });
        return;
      }

      clearInterval(schedulerTimer);
      schedulerTimer = null;
      if (ctx && masterGain) {
        masterGain.gain.cancelScheduledValues(ctx.currentTime);
        masterGain.gain.setValueAtTime(Math.max(masterGain.gain.value, 0.0001), ctx.currentTime);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.55);
      }
    }

    function toggle() {
      if (isPlaying) {
        pause();
        showToast("Musik dimatikan");
      } else {
        play();
        showToast("Musik latar dinyalakan");
      }
    }

    return { play, pause, toggle, isPlaying: () => isPlaying };
  })();

  if (musicToggle) {
    musicToggle.addEventListener("click", () => MusicEngine.toggle());
  }

  /* --------------------------------------------------------------------------
     FALLING WATERCOLOR PETALS CANVAS
     -------------------------------------------------------------------------- */
  const Petals = (() => {
    if (!petalsCanvas) return { burst: () => {} };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return { burst: () => {} };

    const ctx = petalsCanvas.getContext("2d");
    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const petals = [];
    const MAX_BASE = window.innerWidth < 600 ? 15 : 24;

    const COLORS = [
      { r: 255, g: 253, b: 248 }, // pure ivory white
      { r: 248, g: 242, b: 229 }, // warm cream
      { r: 238, g: 230, b: 214 }, // soft champagne ivory
      { r: 224, g: 231, b: 216 }, // faint whisper sage petal
    ];

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      petalsCanvas.width = Math.floor(width * dpr);
      petalsCanvas.height = Math.floor(height * dpr);
      petalsCanvas.style.width = `${width}px`;
      petalsCanvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function createPetal(randomY = false, burst = false) {
      const c = COLORS[Math.floor(Math.random() * COLORS.length)];
      const depth = 0.55 + Math.random() * 0.75;
      return {
        x: burst ? width * (0.2 + Math.random() * 0.6) : Math.random() * width,
        y: burst ? height * (0.25 + Math.random() * 0.35) : randomY ? Math.random() * height : -24 - Math.random() * 60,
        size: (6 + Math.random() * 7.5) * depth,
        vx: burst ? (Math.random() - 0.5) * 2.2 : (Math.random() - 0.5) * 0.35,
        vy: burst ? -0.6 + Math.random() * 1.4 : (0.38 + Math.random() * 0.55) * depth,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.022,
        swayOffset: Math.random() * Math.PI * 2,
        swayAmp: 0.4 + Math.random() * 0.85,
        swaySpeed: 0.008 + Math.random() * 0.012,
        tilt: Math.random() * Math.PI,
        tiltSpeed: 0.01 + Math.random() * 0.018,
        alpha: 0.42 + Math.random() * 0.38,
        color: c,
        burst,
      };
    }

    function drawPetal(p) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      const scaleX = 0.48 + 0.52 * Math.abs(Math.cos(p.tilt));
      ctx.scale(scaleX, 1);

      const s = p.size;
      const grad = ctx.createRadialGradient(-s * 0.15, -s * 0.15, s * 0.1, 0, 0, s);
      grad.addColorStop(0, `rgba(${p.color.r}, ${p.color.g}, ${p.color.b}, ${p.alpha})`);
      grad.addColorStop(0.78, `rgba(${p.color.r}, ${p.color.g}, ${p.color.b}, ${p.alpha * 0.65})`);
      grad.addColorStop(1, `rgba(218, 210, 194, 0)`);

      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 0.85, -s * 0.55, s * 0.72, s * 0.68, 0, s * 0.92);
      ctx.bezierCurveTo(-s * 0.72, s * 0.68, -s * 0.85, -s * 0.55, 0, -s);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    }

    let time = 0;
    function frame() {
      time += 1;
      ctx.clearRect(0, 0, width, height);

      for (let i = petals.length - 1; i >= 0; i--) {
        const p = petals[i];
        p.x += p.vx + Math.sin(time * p.swaySpeed + p.swayOffset) * p.swayAmp;
        p.y += p.vy;
        p.angle += p.spin;
        p.tilt += p.tiltSpeed;

        if (p.burst) {
          p.vy += 0.015;
          p.vx *= 0.992;
        }

        drawPetal(p);

        if (p.y > height + 36 || p.x < -50 || p.x > width + 50) {
          if (p.burst && petals.length > MAX_BASE) {
            petals.splice(i, 1);
          } else {
            petals[i] = createPetal(false, false);
          }
        }
      }

      requestAnimationFrame(frame);
    }

    resize();
    for (let i = 0; i < MAX_BASE; i++) {
      petals.push(createPetal(true, false));
    }
    window.addEventListener("resize", resize, { passive: true });
    requestAnimationFrame(frame);

    return {
      burst(count = 16) {
        for (let i = 0; i < count; i++) {
          petals.push(createPetal(false, true));
        }
      },
    };
  })();

  /* --------------------------------------------------------------------------
     OPEN INVITATION TRANSITION (Book / Letter Reveal)
     -------------------------------------------------------------------------- */
  let isOpened = false;
  function openInvitation() {
    if (isOpened) return;
    isOpened = true;

    // Begin gentle romantic music immediately on interaction
    MusicEngine.play();

    // Soft celebratory petal flutter
    Petals.burst(18);

    // Smooth book-cover opening transition
    openingScreen.classList.add("is-opening");
    body.classList.remove("is-locked");
    mainWrapper.setAttribute("aria-hidden", "false");
    mainWrapper.classList.add("is-visible");

    window.scrollTo({ top: 0, behavior: "instant" });

    // Start scroll reveals after opening clears
    setTimeout(() => {
      openingScreen.classList.add("is-hidden");
      initScrollReveals();
      initParallax();
      initActiveNav();
    }, 520);
  }

  if (openBtn) {
    openBtn.addEventListener("click", openInvitation);
  }

  /* --------------------------------------------------------------------------
     SCROLL REVEAL ANIMATIONS (IntersectionObserver)
     -------------------------------------------------------------------------- */
  function initScrollReveals() {
    const targets = document.querySelectorAll(
      ".reveal, .reveal-bloom, .reveal-corner, .reveal-garden"
    );

    if (!("IntersectionObserver" in window)) {
      targets.forEach((el) => el.classList.add("is-in"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14, rootMargin: "0px 0px -36px 0px" }
    );

    targets.forEach((el) => observer.observe(el));
  }

  /* --------------------------------------------------------------------------
     GENTLE PARALLAX ON BOTANICAL & TREE ILLUSTRATIONS
     -------------------------------------------------------------------------- */
  function initParallax() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const nodes = Array.from(document.querySelectorAll("[data-parallax]"));
    if (!nodes.length) return;

    let ticking = false;
    function update() {
      const scrollY = window.scrollY;
      nodes.forEach((node) => {
        const factor = parseFloat(node.getAttribute("data-parallax")) || 0.06;
        const y = Math.round(scrollY * factor * 10) / 10;
        node.style.translate = `0 ${y}px`;
      });
      ticking = false;
    }

    window.addEventListener(
      "scroll",
      () => {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(update);
        }
      },
      { passive: true }
    );
    update();
  }

  /* --------------------------------------------------------------------------
     ACTIVE NAVIGATION HIGHLIGHTING
     -------------------------------------------------------------------------- */
  function initActiveNav() {
    const navItems = Array.from(document.querySelectorAll(".nav-item"));
    const sections = navItems
      .map((item) => document.getElementById(item.dataset.section))
      .filter(Boolean);

    if (!sections.length || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.id;
          navItems.forEach((item) => {
            item.classList.toggle("is-active", item.dataset.section === id);
          });
        });
      },
      { threshold: 0.35 }
    );

    sections.forEach((sec) => observer.observe(sec));
  }

  /* --------------------------------------------------------------------------
     REAL-TIME COUNTDOWN (Rabu, 17 Maret 2027 · 07.00 WIB)
     -------------------------------------------------------------------------- */
  (function initCountdown() {
    const target = new Date(CONFIG.eventStartISO).getTime();
    const daysEl = document.getElementById("cd-days");
    const hoursEl = document.getElementById("cd-hours");
    const minsEl = document.getElementById("cd-minutes");
    const secsEl = document.getElementById("cd-seconds");
    const doneEl = document.getElementById("countdown-done");

    if (!daysEl || !hoursEl || !minsEl || !secsEl) return;

    function setDigit(el, value, pad = 2) {
      const next = String(value).padStart(pad, "0");
      if (el.textContent !== next) {
        el.textContent = next;
        el.classList.remove("is-tick");
        void el.offsetWidth;
        el.classList.add("is-tick");
        setTimeout(() => el.classList.remove("is-tick"), 320);
      }
    }

    function update() {
      const now = Date.now();
      const diff = target - now;

      if (diff <= 0) {
        setDigit(daysEl, 0);
        setDigit(hoursEl, 0);
        setDigit(minsEl, 0);
        setDigit(secsEl, 0);
        if (doneEl) doneEl.hidden = false;
        return;
      }

      const days = Math.floor(diff / 86400000);
      const hours = Math.floor((diff % 86400000) / 3600000);
      const minutes = Math.floor((diff % 3600000) / 60000);
      const seconds = Math.floor((diff % 60000) / 1000);

      setDigit(daysEl, days, days >= 100 ? 3 : 2);
      setDigit(hoursEl, hours);
      setDigit(minsEl, minutes);
      setDigit(secsEl, seconds);
    }

    update();
    setInterval(update, 1000);
  })();

  /* --------------------------------------------------------------------------
     COPY LOCATION & SAVE TO CALENDAR (.ICS)
     -------------------------------------------------------------------------- */
  if (copyLocationBtn) {
    copyLocationBtn.addEventListener("click", async () => {
      const text = CONFIG.eventLocation;
      try {
        await navigator.clipboard.writeText(text);
        showToast("Lokasi disalin: " + text);
      } catch {
        const temp = document.createElement("textarea");
        temp.value = text;
        temp.style.position = "fixed";
        temp.style.opacity = "0";
        document.body.appendChild(temp);
        temp.select();
        document.execCommand("copy");
        document.body.removeChild(temp);
        showToast("Lokasi disalin: " + text);
      }
    });
  }

  if (saveCalendarBtn) {
    saveCalendarBtn.addEventListener("click", () => {
      const fmt = (iso) =>
        new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

      const ics = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Majelis Akad//Zhufira & Radifan//ID",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        `UID:majelis-akad-zhufira-radifan-20270317@undangan`,
        `DTSTAMP:${fmt(new Date().toISOString())}`,
        `DTSTART:${fmt(CONFIG.eventStartISO)}`,
        `DTEND:${fmt(CONFIG.eventEndISO)}`,
        `SUMMARY:${CONFIG.eventTitle}`,
        `DESCRIPTION:${CONFIG.eventDescription}`,
        `LOCATION:${CONFIG.eventLocation}`,
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\r\n");

      const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "majelis-akad-zhufira-radifan.ics";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast("Undangan disimpan ke kalender");
    });
  }
})();
