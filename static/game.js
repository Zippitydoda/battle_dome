/* Battle Dome — Fluid Bouncy Chibi Modular 343-Combo Canvas Engine with Lighting & Shadows */

(() => {
  // Unified integer pixel grid: entire 960x440 Canvas renders at exact 5x scale (192x88 logical)
  const PX = 5;
  const GRID_W = 192;
  const GRID_H = 88;
  const CANVAS_W = GRID_W * PX; // 960
  const CANVAS_H = GRID_H * PX; // 440

  const SPRITE_GRID = 36;
  const PAD = 4; // Extra logical margin on all sides for billowing capes, head nods & swings
  const COMP_GRID = SPRITE_GRID + PAD * 2; // 44
  const DRAW_SIZE = COMP_GRID * PX; // 220
  const ANCHOR_X = 17;
  const ANCHOR_Y = 33;
  const FLOOR_Y = 79 * PX; // 395

  const PLAYER_HOME_X = 50 * PX; // 250
  const OPP_HOME_X = 142 * PX;   // 710

  // Modular sprite sheet column/row maps (exact match to scripts/build_chibi_assets.py)
  const HEAD_INDEX = {
    knight: 0,
    ranger: 1,
    wizard: 2,
    bard: 3,
    rogue: 4,
    psychic: 5,
    naked_man: 6,
  };
  const ARMOR_INDEX = {
    "Suit of Armor": 0,
    "Leather Tunic": 1,
    "Magic Robes": 2,
    "Fine Clothes": 3,
    "Hooded Cloak": 4,
    "Clairvoyant Shawl": 5,
    Nudity: 6,
  };
  const WEAPON_INDEX = {
    sword: 0,
    bow: 1,
    "magic wand": 2,
    lute: 3,
    dagger: 4,
    "Crystal Ball": 5,
    "Empty Handed": 6,
  };

  const ALL_GEAR_WEAPONS = Object.keys(WEAPON_INDEX);
  const ALL_GEAR_ARMORS = Object.keys(ARMOR_INDEX);

  const WEAPON_COLORS = {
    sword: "#f0f6fc",
    bow: "#ffd24c",
    "magic wand": "#5ce8ff",
    lute: "#ffd24c",
    dagger: "#e84152",
    "Crystal Ball": "#c98cff",
    "Empty Handed": "#ffd24c",
  };

  const ARMOR_LIGHT_COLORS = {
    "Suit of Armor": "#ffd24c",
    "Leather Tunic": "#e0a96d",
    "Magic Robes": "#5ce8ff",
    "Fine Clothes": "#fff299",
    "Hooded Cloak": "#8b92a8",
    "Clairvoyant Shawl": "#c98cff",
    Nudity: "#fff299",
  };

  // Exact stone torch bracket logical X coords from build_chibi_assets.py
  const TORCH_XS = [8, 30, 62, 126, 158, 180];

  // Cheerful colorful pixel crowd seated in the dark recessed tiers (y = 44..52)
  const CROWD_COLORS = [
    "#e84152", "#3b78f0", "#73cd4b", "#ffd24c", "#9a52e0",
    "#ff9185", "#5ce8ff", "#ffffff", "#f2a65a", "#e052b8",
  ];
  const CROWD_SPECTATORS = [];
  for (let row = 0; row < 2; row++) {
    for (let lx = 6; lx < GRID_W - 6; lx += 6) {
      if (TORCH_XS.some((tx) => Math.abs(lx - tx) < 3)) continue;
      if ((lx + row * 7) % 18 === 0) continue;
      CROWD_SPECTATORS.push({
        lx: lx + (row === 1 ? 2 : 0),
        ly: row === 0 ? 46 : 50,
        shirt: CROWD_COLORS[(lx * 3 + row * 5) % CROWD_COLORS.length],
        skin: (lx + row) % 3 === 0 ? "#b87a52" : "#ffd39b",
        phase: lx * 0.37 + row * 1.4,
      });
    }
  }

  // Exact body pose offsets from build_chibi_assets.py for pixel-locked censor bar
  const BODY_OFFSETS = [
    [0, 0],  // idle
    [1, 0],  // attack
    [-1, 1], // hit
    [0, -1], // victory
  ];

  // Reusable padded 44x44 offscreen scratch canvases for secondary motion & silhouette lighting
  const spriteCanvas = document.createElement("canvas");
  spriteCanvas.width = COMP_GRID;
  spriteCanvas.height = COMP_GRID;
  const spriteCtx = spriteCanvas.getContext("2d");
  spriteCtx.imageSmoothingEnabled = false;

  const flashCanvas = document.createElement("canvas");
  flashCanvas.width = COMP_GRID;
  flashCanvas.height = COMP_GRID;
  const flashCtx = flashCanvas.getContext("2d");
  flashCtx.imageSmoothingEnabled = false;

  // --- Easing & Helpers ---
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(val, lo, hi) {
    return Math.max(lo, Math.min(hi, val));
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function easeInQuad(t) {
    return t * t;
  }

  function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function formatGearName(name) {
    if (!name) return "---";
    return name
      .split(" ")
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
      .join(" ");
  }

  function fillLogicalRect(lx, ly, lw, lh, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(lx) * PX, Math.round(ly) * PX, Math.round(lw) * PX, Math.round(lh) * PX);
  }

  function createFighterState(overrides = {}) {
    return {
      slug: null,
      armor: "Leather Tunic",
      weapon: "bow",
      x: PLAYER_HOME_X,
      y: FLOOR_Y,
      airY: 0,
      frame: 0,
      hitFlash: 0,
      auraColor: null,
      visible: false,
      // Fluid bounce & squash-and-stretch physics
      scaleX: 1,
      scaleY: 1,
      targetScaleX: 1,
      targetScaleY: 1,
      tilt: 0,
      targetTilt: 0,
      // Secondary overlap offsets (logical pixels inside 44x44 padded canvas)
      headBobY: 0,
      weaponOffsetX: 0,
      weaponOffsetY: 0,
      capeSwayX: 0,
      // Dynamic lighting rim
      rimColor: null,
      rimAlpha: 0,
      ...overrides,
    };
  }

  function pulseSquash(fighter, sx, sy) {
    fighter.scaleX = sx;
    fighter.scaleY = sy;
  }

  // --- State ---
  let sessionId = null; // Strictly in JS memory: refresh = fresh session (0-0-0)
  let roster = [];
  let hoveredSlug = "knight";
  let currentPhase = "SELECT"; // SELECT | ANIMATING | GRAIL | POST_ROUND
  let currentRound = null;
  let activeRoundId = null;
  let grailResolved = false;

  const sfx = new RetroSFX();

  // --- Asset Preload ---
  const images = {
    arena: null,
    grail: null,
    heads: null,
    armorsBack: null,
    armorsFront: null,
    weapons: null,
  };

  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  // --- DOM refs ---
  const dom = {
    canvas: document.getElementById("arena-canvas"),
    phaseOverlay: document.getElementById("phase-overlay"),
    skipBtn: document.getElementById("skip-btn"),
    scoreWin: document.getElementById("score-win"),
    scoreDraw: document.getElementById("score-draw"),
    scoreLose: document.getElementById("score-lose"),
    muteBtn: document.getElementById("mute-btn"),
    resetBtn: document.getElementById("reset-btn"),
    errorToast: document.getElementById("error-toast"),

    playerName: document.getElementById("player-name"),
    playerPower: document.getElementById("player-power"),
    playerWeaponIcon: document.getElementById("player-weapon-icon"),
    playerWeaponName: document.getElementById("player-weapon-name"),
    playerWeaponBonus: document.getElementById("player-weapon-bonus"),
    playerArmorIcon: document.getElementById("player-armor-icon"),
    playerArmorName: document.getElementById("player-armor-name"),
    playerArmorBonus: document.getElementById("player-armor-bonus"),

    opponentName: document.getElementById("opponent-name"),
    opponentPower: document.getElementById("opponent-power"),
    opponentWeaponIcon: document.getElementById("opponent-weapon-icon"),
    opponentWeaponName: document.getElementById("opponent-weapon-name"),
    opponentWeaponBonus: document.getElementById("opponent-weapon-bonus"),
    opponentArmorIcon: document.getElementById("opponent-armor-icon"),
    opponentArmorName: document.getElementById("opponent-armor-name"),
    opponentArmorBonus: document.getElementById("opponent-armor-bonus"),

    narratorText: document.getElementById("narrator-text"),
    narratorTag: document.getElementById("narrator-tag"),

    selectPanel: document.getElementById("select-panel"),
    rosterGrid: document.getElementById("roster-grid"),

    grailPanel: document.getElementById("grail-panel"),
    grailTitle: document.getElementById("grail-title"),
    grailHint: document.getElementById("grail-hint"),
    grailGrid: document.getElementById("grail-grid"),
    grailResultBar: document.getElementById("grail-result-bar"),
    grailResultText: document.getElementById("grail-result-text"),
    grailAgainBtn: document.getElementById("grail-again-btn"),

    postRoundPanel: document.getElementById("post-round-panel"),
    outcomeHeadline: document.getElementById("outcome-headline"),
    outcomeSub: document.getElementById("outcome-sub"),
    playAgainBtn: document.getElementById("play-again-btn"),
  };

  const ctx = dom.canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  // --- UI Helpers ---
  function showError(msg) {
    dom.errorToast.textContent = msg;
    dom.errorToast.classList.remove("hidden");
    clearTimeout(showError._timer);
    showError._timer = setTimeout(() => dom.errorToast.classList.add("hidden"), 4500);
  }

  function updateRecord(record) {
    dom.scoreWin.textContent = record.win ?? 0;
    dom.scoreDraw.textContent = record.draw ?? 0;
    dom.scoreLose.textContent = record.lose ?? 0;
  }

  function setBanner(text, variant = "") {
    dom.phaseOverlay.className = "phase-overlay";
    if (!text) {
      dom.phaseOverlay.textContent = "";
      return;
    }
    dom.phaseOverlay.textContent = text;
    if (variant) dom.phaseOverlay.classList.add(variant);
    dom.phaseOverlay.classList.add("visible");
  }

  function setNarrator(text, tag) {
    dom.narratorText.textContent = text;
    dom.narratorTag.textContent = tag;
  }

  function setBonusPill(el, bonus) {
    el.className = "bonus-pill";
    if (bonus === null || bonus === undefined) {
      el.classList.add("bonus-idle");
      el.textContent = "--";
      return;
    }
    el.textContent = `+${bonus}`;
    if (bonus >= 3) el.classList.add("bonus-3");
    else if (bonus === 2) el.classList.add("bonus-2");
    else el.classList.add("bonus-1");
  }

  function renderFighterHUD(side, fighter, revealed = true) {
    const isPlayer = side === "player";
    const nameEl = isPlayer ? dom.playerName : dom.opponentName;
    const powerEl = isPlayer ? dom.playerPower : dom.opponentPower;
    const wIconEl = isPlayer ? dom.playerWeaponIcon : dom.opponentWeaponIcon;
    const wNameEl = isPlayer ? dom.playerWeaponName : dom.opponentWeaponName;
    const wBonusEl = isPlayer ? dom.playerWeaponBonus : dom.opponentWeaponBonus;
    const aIconEl = isPlayer ? dom.playerArmorIcon : dom.opponentArmorIcon;
    const aNameEl = isPlayer ? dom.playerArmorName : dom.opponentArmorName;
    const aBonusEl = isPlayer ? dom.playerArmorBonus : dom.opponentArmorBonus;

    if (!fighter) {
      nameEl.textContent = isPlayer ? "SELECT HERO" : "WAITING...";
      powerEl.textContent = "PWR --";
      wIconEl.innerHTML = "";
      wNameEl.textContent = "---";
      setBonusPill(wBonusEl, null);
      aIconEl.innerHTML = "";
      aNameEl.textContent = "---";
      setBonusPill(aBonusEl, null);
      return;
    }

    nameEl.textContent = fighter.display_name.toUpperCase();
    wIconEl.innerHTML = getGearIcon(fighter.weapon);
    wNameEl.textContent = formatGearName(fighter.weapon);
    aIconEl.innerHTML = getGearIcon(fighter.armor);
    aNameEl.textContent = formatGearName(fighter.armor);

    if (revealed) {
      setBonusPill(wBonusEl, fighter.weapon_bonus);
      setBonusPill(aBonusEl, fighter.armor_bonus);
      powerEl.textContent = `PWR ${fighter.total_power}`;
    } else {
      setBonusPill(wBonusEl, null);
      setBonusPill(aBonusEl, null);
      powerEl.textContent = "PWR ??";
    }
  }

  function showPanel(panelName) {
    dom.selectPanel.classList.toggle("hidden", panelName !== "select");
    dom.grailPanel.classList.toggle("hidden", panelName !== "grail");
    dom.postRoundPanel.classList.toggle("hidden", panelName !== "post");
  }

  function setRosterDisabled(disabled) {
    dom.rosterGrid.querySelectorAll(".warrior-card").forEach((btn) => {
      btn.disabled = disabled;
    });
  }

  function getSignatureLoadout(slug) {
    const entry = roster.find((w) => w.slug === slug);
    if (!entry) return { armor: "Suit of Armor", weapon: "sword" };
    return { armor: entry.signature_armor, weapon: entry.signature_weapon };
  }

  // --- Arena 60 FPS Fluid Pixel Engine with Lighting & Shadows ---
  const engine = {
    mode: "IDLE", // IDLE | SEQUENCE | HOLD
    seqTime: 0,
    lastTs: 0,
    shake: 0,
    hitstop: 0,
    flashAlpha: 0,
    bgDim: 0,
    targetBgDim: 0,
    crowdExcitement: 0,
    particles: [],
    floatingTexts: [],
    weaponVfx: [],
    armorVfx: [],
    afterimages: [],
    fired: {},
    round: null,
    onSequenceDone: null,

    player: createFighterState({
      slug: "knight",
      armor: "Suit of Armor",
      weapon: "sword",
      x: PLAYER_HOME_X,
      visible: true,
    }),
    opponent: createFighterState({
      x: OPP_HOME_X,
      visible: false,
    }),

    resetForSelect(previewSlug) {
      this.mode = "IDLE";
      this.seqTime = 0;
      this.shake = 0;
      this.hitstop = 0;
      this.flashAlpha = 0;
      this.bgDim = 0;
      this.targetBgDim = 0;
      this.crowdExcitement = 0;
      this.particles = [];
      this.floatingTexts = [];
      this.weaponVfx = [];
      this.armorVfx = [];
      this.afterimages = [];
      this.fired = {};
      this.round = null;
      this.onSequenceDone = null;

      const slug = previewSlug || hoveredSlug || "knight";
      const sig = getSignatureLoadout(slug);
      this.player = createFighterState({
        slug,
        armor: sig.armor,
        weapon: sig.weapon,
        x: PLAYER_HOME_X,
        visible: true,
      });
      pulseSquash(this.player, 1.12, 0.88);
      this.opponent = createFighterState({
        x: OPP_HOME_X,
        visible: false,
      });
    },

    setPreviewFighter(slug) {
      if (this.player.slug === slug) return;
      const sig = getSignatureLoadout(slug);
      this.player.slug = slug;
      this.player.armor = sig.armor;
      this.player.weapon = sig.weapon;
      // Snappy little pop when hovering a new champion!
      pulseSquash(this.player, 0.90, 1.12);
      this.player.airY = 12;
      this.player.rimColor = "#ffd24c";
      this.player.rimAlpha = 0.6;
    },

    startBattleSequence(round, onDone) {
      this.round = round;
      this.onSequenceDone = onDone;
      this.mode = "SEQUENCE";
      this.seqTime = 0;
      this.hitstop = 0;
      this.fired = {};
      this.particles = [];
      this.floatingTexts = [];
      this.weaponVfx = [];
      this.armorVfx = [];
      this.afterimages = [];
      this.shake = 0;
      this.flashAlpha = 0;
      this.targetBgDim = 0.04;
      this.crowdExcitement = 0.45;

      const pSig = getSignatureLoadout(round.user.slug);
      const oSig = getSignatureLoadout(round.opponent.slug);

      this.player = createFighterState({
        slug: round.user.slug,
        armor: pSig.armor,
        weapon: pSig.weapon,
        x: -110,
        visible: true,
      });
      this.opponent = createFighterState({
        slug: round.opponent.slug,
        armor: oSig.armor,
        weapon: oSig.weapon,
        x: CANVAS_W + 110,
        visible: true,
      });
    },

    skipSequence() {
      if (this.mode !== "SEQUENCE" || !this.round) return;
      const r = this.round;
      this.player.armor = r.user.armor;
      this.player.weapon = r.user.weapon;
      this.opponent.armor = r.opponent.armor;
      this.opponent.weapon = r.opponent.weapon;
      this._applyFinalBattlePose();
      this.mode = "HOLD";
      this.hitstop = 0;
      this.shake = 0;
      this.flashAlpha = 0;
      this.weaponVfx = [];
      this.armorVfx = [];
      this.afterimages = [];
      renderFighterHUD("player", r.user, true);
      renderFighterHUD("opponent", r.opponent, true);
      const done = this.onSequenceDone;
      this.onSequenceDone = null;
      if (done) done();
    },

    applyGrailOutcome(finalOutcome) {
      this.mode = "HOLD";
      this.hitstop = 0;
      this.player.x = PLAYER_HOME_X;
      this.opponent.x = OPP_HOME_X;
      this.player.hitFlash = 0;
      this.opponent.hitFlash = 0;
      this.player.auraColor = null;
      this.opponent.auraColor = null;
      this.weaponVfx = [];
      this.armorVfx = [];
      this.afterimages = [];

      if (finalOutcome === "win") {
        this.player.frame = 3;
        this.opponent.frame = 2;
        this.player.auraColor = "#73cd4b";
        this.player.rimColor = "#73cd4b";
        this.player.rimAlpha = 0.9;
        this.targetBgDim = 0.08;
        this.crowdExcitement = 1;
        pulseSquash(this.player, 0.86, 1.18);
        this._spawnConfetti(PLAYER_HOME_X, FLOOR_Y - 120, 40);
      } else if (finalOutcome === "lose") {
        this.player.frame = 2;
        this.opponent.frame = 3;
        this.opponent.auraColor = "#e84152";
        this.opponent.rimColor = "#e84152";
        this.opponent.rimAlpha = 0.9;
        this.targetBgDim = 0.14;
        this.crowdExcitement = 0.85;
        pulseSquash(this.opponent, 0.86, 1.18);
        this._spawnConfetti(OPP_HOME_X, FLOOR_Y - 120, 30);
      } else {
        this.player.frame = 0;
        this.opponent.frame = 0;
        this.player.auraColor = "#5ce8ff";
        this.opponent.auraColor = "#5ce8ff";
        this.targetBgDim = 0.08;
        this.crowdExcitement = 0.5;
      }
    },

    _applyFinalBattlePose() {
      const outcome = this.round.battle.outcome;
      this.player.x = PLAYER_HOME_X;
      this.opponent.x = OPP_HOME_X;
      this.player.airY = 0;
      this.opponent.airY = 0;
      this.player.hitFlash = 0;
      this.opponent.hitFlash = 0;
      if (outcome === "win") {
        this.player.frame = 3;
        this.opponent.frame = 2;
        this.player.auraColor = "#73cd4b";
        this.player.rimColor = "#73cd4b";
        this.player.rimAlpha = 0.75;
        this.opponent.auraColor = null;
        this.targetBgDim = 0.06;
        this.crowdExcitement = 1;
      } else if (outcome === "lose") {
        this.player.frame = 2;
        this.opponent.frame = 3;
        this.player.auraColor = null;
        this.opponent.auraColor = "#e84152";
        this.opponent.rimColor = "#e84152";
        this.opponent.rimAlpha = 0.75;
        this.targetBgDim = 0.14;
        this.crowdExcitement = 0.85;
      } else {
        this.player.frame = 0;
        this.opponent.frame = 0;
        this.player.auraColor = "#5ce8ff";
        this.opponent.auraColor = "#5ce8ff";
        this.targetBgDim = 0.12;
        this.crowdExcitement = 0.55;
      }
    },

    _spawnDust(x, y, dir = 0, count = 6) {
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: x + (Math.random() - 0.5) * 40,
          y: y - 4 - Math.random() * 6,
          vx: dir * (50 + Math.random() * 75) + (Math.random() - 0.5) * 70,
          vy: -35 - Math.random() * 55,
          blocks: i % 2 === 0 ? 2 : 1,
          color: i % 2 === 0 ? "#ffe29b" : "#d8a64c",
          life: 0.34 + Math.random() * 0.18,
          maxLife: 0.52,
          gravity: 110,
        });
      }
    },

    _spawnSparks(x, y, color, count = 16) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 100 + Math.random() * 230;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 65,
          blocks: i % 3 === 0 ? 2 : 1,
          color: i % 3 === 0 ? "#ffffff" : color,
          life: 0.4 + Math.random() * 0.3,
          maxLife: 0.7,
          gravity: 460,
        });
      }
    },

    _spawnConfetti(x, y, count = 28) {
      const palette = ["#ffd24c", "#73cd4b", "#e84152", "#5ce8ff", "#fff299", "#ffffff"];
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: x + (Math.random() - 0.5) * 140,
          y: y + (Math.random() - 0.5) * 35,
          vx: (Math.random() - 0.5) * 200,
          vy: -140 - Math.random() * 220,
          blocks: i % 2 === 0 ? 2 : 1,
          color: palette[i % palette.length],
          life: 1.05 + Math.random() * 0.65,
          maxLife: 1.7,
          gravity: 340,
        });
      }
    },

    _spawnFloatingText(x, y, text, color = "#ffd24c", size = 16) {
      this.floatingTexts.push({
        x,
        y,
        vy: -58,
        text,
        color,
        size,
        life: 1.25,
        maxLife: 1.25,
      });
    },

    _spawnWeaponVfx(weapon, fromX, toX, y) {
      const dir = toX >= fromX ? 1 : -1;
      this.weaponVfx.push({
        weapon,
        fromX,
        toX,
        y,
        dir,
        color: WEAPON_COLORS[weapon] || "#ffd24c",
        t: 0,
        duration: 0.36,
      });
    },

    _spawnArmorVfx(armor, x, y, flipX, fighter) {
      this.armorVfx.push({
        armor,
        x,
        y,
        flipX,
        color: ARMOR_LIGHT_COLORS[armor] || "#ffffff",
        t: 0,
        duration: 0.68,
      });

      if (armor === "Hooded Cloak") {
        const dir = flipX ? 1 : -1;
        for (let i = 1; i <= 2; i++) {
          this.afterimages.push({
            slug: fighter.slug,
            armor: fighter.armor,
            weapon: fighter.weapon,
            frame: 2,
            flipX,
            x: x + dir * (i * 26),
            airY: 6 * i,
            scaleX: 0.96,
            scaleY: 1.04,
            tilt: -0.15,
            headBobY: 0,
            weaponOffsetX: 0,
            weaponOffsetY: 0,
            capeSwayX: -1.5,
            life: 0.56 - i * 0.1,
            maxLife: 0.56,
          });
        }
      }
      if (armor === "Suit of Armor") {
        this._spawnSparks(x + (flipX ? -25 : 25), y - 5, "#ffd24c", 14);
      }
      if (armor === "Leather Tunic") {
        this._spawnDust(x, FLOOR_Y, flipX ? 1 : -1, 10);
      }
      if (armor === "Nudity") {
        this._spawnSparks(x, FLOOR_Y - 40, "#fff299", 20);
      }
    },

    _fireOnce(key, fn) {
      if (this.fired[key]) return;
      this.fired[key] = true;
      fn();
    },

    _updateSequence(dt, nowSec) {
      this.seqTime += dt;
      const t = this.seqTime;
      const r = this.round;
      const sd = r.stare_down.outcome;
      const bt = r.battle.outcome;
      const mode = r.battle.mode;

      // Timeline:
      // 0.00 - 1.05: ENTRANCE (2 lively parabolic hops + dust) + BOUNCY GEAR ROLL
      // 1.05 - 2.25: STARE DOWN (dramatic spotlight + crouch charge + rim glow)
      // 2.25 - 4.05: ANTICIPATION -> DASH -> HITSTOP -> BOUNCY KNOCKBACK & RECOVERY
      // 4.05 - 4.95: OUTCOME CELEBRATION

      if (t < 1.05) {
        const p = Math.min(1, t / 0.72);
        const ease = easeOutCubic(p);
        this.player.x = -110 + (PLAYER_HOME_X + 110) * ease;
        this.opponent.x = CANVAS_W + 110 + (OPP_HOME_X - CANVAS_W - 110) * ease;
        this.player.frame = 0;
        this.opponent.frame = 0;

        // Energetic two-hop entrance!
        const hopSin = Math.abs(Math.sin(p * Math.PI * 2));
        const hopHeight = p < 1 ? hopSin * (1 - p * 0.35) * 32 : 0;
        this.player.airY = hopHeight;
        this.opponent.airY = hopHeight;
        this.player.targetTilt = p < 1 ? 0.11 * (1 - p) : 0;
        this.opponent.targetTilt = p < 1 ? 0.11 * (1 - p) : 0;
        this.player.capeSwayX = -2.0 * (1 - p);
        this.opponent.capeSwayX = -2.0 * (1 - p);

        // Landing dust & squash after first hop and final arrival
        if (p >= 0.5) {
          this._fireOnce("hop_land_1", () => {
            pulseSquash(this.player, 1.18, 0.84);
            pulseSquash(this.opponent, 1.18, 0.84);
            this._spawnDust(this.player.x, FLOOR_Y, -0.5, 5);
            this._spawnDust(this.opponent.x, FLOOR_Y, 0.5, 5);
          });
        }
        if (p >= 0.99) {
          this._fireOnce("hop_land_2", () => {
            pulseSquash(this.player, 1.20, 0.82);
            pulseSquash(this.opponent, 1.20, 0.82);
            this._spawnDust(PLAYER_HOME_X, FLOOR_Y, -0.8, 7);
            this._spawnDust(OPP_HOME_X, FLOOR_Y, 0.8, 7);
          });
        }

        this._fireOnce("enter_start", () => {
          setBanner("ROLLING GEAR...", "");
          setNarrator("Rolling random weapons and armor right onto your fighters!", "GEAR ROLL");
        });

        const tickBucket = Math.floor(t / 0.085);
        this._fireOnce(`gear_${tickBucket}`, () => {
          if (t < 0.8) {
            sfx.gearTick();
            const pw = ALL_GEAR_WEAPONS[Math.floor(Math.random() * ALL_GEAR_WEAPONS.length)];
            const pa = ALL_GEAR_ARMORS[Math.floor(Math.random() * ALL_GEAR_ARMORS.length)];
            const ow = ALL_GEAR_WEAPONS[Math.floor(Math.random() * ALL_GEAR_WEAPONS.length)];
            const oa = ALL_GEAR_ARMORS[Math.floor(Math.random() * ALL_GEAR_ARMORS.length)];

            this.player.weapon = pw;
            this.player.armor = pa;
            this.opponent.weapon = ow;
            this.opponent.armor = oa;

            // Snappy pop & weapon wiggle on each gear swap!
            pulseSquash(this.player, 0.92, 1.10);
            pulseSquash(this.opponent, 0.92, 1.10);
            this.player.weaponOffsetY = -1.6;
            this.opponent.weaponOffsetY = -1.6;

            renderFighterHUD("player", { ...r.user, weapon: pw, armor: pa }, false);
            renderFighterHUD("opponent", { ...r.opponent, weapon: ow, armor: oa }, false);
          } else {
            // Lock in real rolled gear!
            this.player.weapon = r.user.weapon;
            this.player.armor = r.user.armor;
            this.opponent.weapon = r.opponent.weapon;
            this.opponent.armor = r.opponent.armor;
            this.player.airY = 0;
            this.opponent.airY = 0;
            renderFighterHUD("player", r.user, true);
            renderFighterHUD("opponent", r.opponent, true);

            if (r.user.has_weapon_bonus || r.user.has_armor_bonus) {
              sfx.gearMatch();
              pulseSquash(this.player, 0.86, 1.18);
              this.player.rimColor = "#ffd24c";
              this.player.rimAlpha = 1.0;
              this._spawnSparks(PLAYER_HOME_X, FLOOR_Y - 85, "#ffd24c", 16);
              this._spawnFloatingText(PLAYER_HOME_X, FLOOR_Y - 195, "+3 MATCH!", "#ffd24c", 15);
            }
            if (r.opponent.has_weapon_bonus || r.opponent.has_armor_bonus) {
              sfx.gearMatch();
              pulseSquash(this.opponent, 0.86, 1.18);
              this.opponent.rimColor = "#ffd24c";
              this.opponent.rimAlpha = 1.0;
              this._spawnSparks(OPP_HOME_X, FLOOR_Y - 85, "#ffd24c", 16);
              this._spawnFloatingText(OPP_HOME_X, FLOOR_Y - 195, "+3 MATCH!", "#ffd24c", 15);
            }
          }
        });
      } else if (t < 2.25) {
        this.player.airY = 0;
        this.opponent.airY = 0;
        this._fireOnce("stare_start", () => {
          this.player.weapon = r.user.weapon;
          this.player.armor = r.user.armor;
          this.opponent.weapon = r.opponent.weapon;
          this.opponent.armor = r.opponent.armor;
          renderFighterHUD("player", r.user, true);
          renderFighterHUD("opponent", r.opponent, true);
          sfx.stareDown(sd);
          this.crowdExcitement = 0.72;
          this.targetBgDim = 0.20;

          if (sd === "win") {
            this.player.auraColor = "#ffd24c";
            this.player.rimColor = "#ffd24c";
            this.player.rimAlpha = 0.9;
            pulseSquash(this.player, 1.12, 0.90);
            setBanner("TYPE ADVANTAGE!", "win");
          } else if (sd === "lose") {
            this.opponent.auraColor = "#e84152";
            this.opponent.rimColor = "#e84152";
            this.opponent.rimAlpha = 0.9;
            pulseSquash(this.opponent, 1.12, 0.90);
            setBanner("TYPE DISADVANTAGE!", "lose");
          } else {
            this.player.auraColor = "#5ce8ff";
            this.opponent.auraColor = "#5ce8ff";
            this.player.rimColor = "#5ce8ff";
            this.opponent.rimColor = "#5ce8ff";
            this.player.rimAlpha = 0.75;
            this.opponent.rimAlpha = 0.75;
            setBanner("STARE DOWN: DRAW!", "draw");
          }
          setNarrator(r.stare_down.summary, "STARE DOWN");
          this.flashAlpha = 0.2;
        });

        const sp = Math.min(1, (t - 1.05) / 0.55);
        const lean = Math.sin(sp * Math.PI) * 26;
        this.player.x = PLAYER_HOME_X + lean;
        this.opponent.x = OPP_HOME_X - lean;

        // Advantaged fighter breathes low & intense charging up!
        const pulse = Math.sin(nowSec * 14) * 0.03;
        if (sd === "win") {
          this.player.targetScaleX = 1.08 + pulse;
          this.player.targetScaleY = 0.92 - pulse;
          this.player.targetTilt = 0.09;
          this.player.headBobY = 0.5;
          this.opponent.targetTilt = -0.05;
        } else if (sd === "lose") {
          this.opponent.targetScaleX = 1.08 + pulse;
          this.opponent.targetScaleY = 0.92 - pulse;
          this.opponent.targetTilt = 0.09;
          this.opponent.headBobY = 0.5;
          this.player.targetTilt = -0.05;
        } else {
          this.player.targetTilt = 0.07;
          this.opponent.targetTilt = 0.07;
        }
      } else if (t < 4.05) {
        const local = t - 2.25; // 0 .. 1.80
        this.targetBgDim = 0.28;

        // --- 2a. Anticipation Wind-up (0.00 - 0.24) ---
        if (local < 0.24) {
          const ap = easeInQuad(local / 0.24);
          this._fireOnce("clash_anticipation", () => {
            setBanner("CLASH!", "");
            setNarrator(r.battle.summary, "BATTLE");
            this.crowdExcitement = 1;
          });
          if (mode === "user_attack" || mode === "total_power") {
            this.player.frame = 0;
            this.player.x = PLAYER_HOME_X - ap * 24;
            this.player.targetScaleX = 1.15;
            this.player.targetScaleY = 0.85;
            this.player.targetTilt = -0.17;
            this.player.weaponOffsetX = -2.2 * ap;
            this.player.capeSwayX = 1.0 * ap;
          }
          if (mode === "opponent_attack" || mode === "total_power") {
            this.opponent.frame = 0;
            this.opponent.x = OPP_HOME_X + ap * 24;
            this.opponent.targetScaleX = 1.15;
            this.opponent.targetScaleY = 0.85;
            this.opponent.targetTilt = -0.17;
            this.opponent.weaponOffsetX = -2.2 * ap;
            this.opponent.capeSwayX = 1.0 * ap;
          }
        }
        // --- 2b. Explosive Dash Strike (0.24 - 0.52) ---
        else if (local < 0.52) {
          const dp = easeOutCubic((local - 0.24) / 0.28);
          this._fireOnce("clash_strike", () => {
            if (mode === "total_power") {
              sfx.attack(r.user.weapon);
              this._spawnWeaponVfx(r.user.weapon, PLAYER_HOME_X + 55, CANVAS_W / 2, FLOOR_Y - 75);
              this._spawnWeaponVfx(r.opponent.weapon, OPP_HOME_X - 55, CANVAS_W / 2, FLOOR_Y - 75);
              this._spawnDust(PLAYER_HOME_X, FLOOR_Y, -1, 7);
              this._spawnDust(OPP_HOME_X, FLOOR_Y, 1, 7);
              pulseSquash(this.player, 1.20, 0.86);
              pulseSquash(this.opponent, 1.20, 0.86);
            } else if (mode === "user_attack") {
              sfx.attack(r.user.weapon);
              this._spawnWeaponVfx(r.user.weapon, PLAYER_HOME_X + 55, OPP_HOME_X - 25, FLOOR_Y - 75);
              this._spawnDust(PLAYER_HOME_X, FLOOR_Y, -1, 8);
              pulseSquash(this.player, 1.22, 0.84);
            } else {
              sfx.attack(r.opponent.weapon);
              this._spawnWeaponVfx(r.opponent.weapon, OPP_HOME_X - 55, PLAYER_HOME_X + 25, FLOOR_Y - 75);
              this._spawnDust(OPP_HOME_X, FLOOR_Y, 1, 8);
              pulseSquash(this.opponent, 1.22, 0.84);
            }
          });

          if (mode === "user_attack") {
            this.player.frame = 1;
            this.player.x = PLAYER_HOME_X - 24 + dp * 234;
            this.player.airY = Math.sin(dp * Math.PI) * 18;
            this.player.targetTilt = 0.21;
            this.player.targetScaleX = 1.14;
            this.player.targetScaleY = 0.89;
            this.player.weaponOffsetX = 2.6;
            this.player.capeSwayX = -2.6;
          } else if (mode === "opponent_attack") {
            this.opponent.frame = 1;
            this.opponent.x = OPP_HOME_X + 24 - dp * 234;
            this.opponent.airY = Math.sin(dp * Math.PI) * 18;
            this.opponent.targetTilt = 0.21;
            this.opponent.targetScaleX = 1.14;
            this.opponent.targetScaleY = 0.89;
            this.opponent.weaponOffsetX = 2.6;
            this.opponent.capeSwayX = -2.6;
          } else {
            this.player.frame = 1;
            this.opponent.frame = 1;
            this.player.x = PLAYER_HOME_X - 24 + dp * 172;
            this.opponent.x = OPP_HOME_X + 24 - dp * 172;
            this.player.airY = Math.sin(dp * Math.PI) * 16;
            this.opponent.airY = Math.sin(dp * Math.PI) * 16;
            this.player.targetTilt = 0.20;
            this.opponent.targetTilt = 0.20;
            this.player.weaponOffsetX = 2.4;
            this.opponent.weaponOffsetX = 2.4;
            this.player.capeSwayX = -2.4;
            this.opponent.capeSwayX = -2.4;
          }
        }
        // --- 2c. Impact Freeze + Bouncy Parabolic Knockback & Recovery (0.52 - 1.80) ---
        else {
          this._fireOnce("clash_impact", () => {
            sfx.hit();
            this.hitstop = 0.085; // Crisp arcade freeze-frame punch!
            this.shake = 15;
            this.flashAlpha = 0.38;

            if (mode === "user_attack") {
              sfx.armorDefend(r.opponent.armor);
              this._spawnArmorVfx(r.opponent.armor, OPP_HOME_X, FLOOR_Y - 75, true, this.opponent);
              this.opponent.hitFlash = 0.26;
              this.opponent.rimColor = ARMOR_LIGHT_COLORS[r.opponent.armor] || "#ffffff";
              this.opponent.rimAlpha = 1.0;
              pulseSquash(this.opponent, 0.78, 1.24);
              pulseSquash(this.player, 1.18, 0.86);
            } else if (mode === "opponent_attack") {
              sfx.armorDefend(r.user.armor);
              this._spawnArmorVfx(r.user.armor, PLAYER_HOME_X, FLOOR_Y - 75, false, this.player);
              this.player.hitFlash = 0.26;
              this.player.rimColor = ARMOR_LIGHT_COLORS[r.user.armor] || "#ffffff";
              this.player.rimAlpha = 1.0;
              pulseSquash(this.player, 0.78, 1.24);
              pulseSquash(this.opponent, 1.18, 0.86);
            } else {
              sfx.armorDefend(r.user.armor);
              this._spawnArmorVfx(r.user.armor, PLAYER_HOME_X, FLOOR_Y - 75, false, this.player);
              this._spawnArmorVfx(r.opponent.armor, OPP_HOME_X, FLOOR_Y - 75, true, this.opponent);
              this.player.hitFlash = 0.24;
              this.opponent.hitFlash = 0.24;
              this.player.rimColor = "#5ce8ff";
              this.opponent.rimColor = "#5ce8ff";
              this.player.rimAlpha = 1.0;
              this.opponent.rimAlpha = 1.0;
              pulseSquash(this.player, 0.80, 1.22);
              pulseSquash(this.opponent, 0.80, 1.22);
            }

            const impactX =
              mode === "user_attack"
                ? OPP_HOME_X - 20
                : mode === "opponent_attack"
                ? PLAYER_HOME_X + 20
                : CANVAS_W / 2;
            const sparkColor =
              bt === "win" ? "#73cd4b" : bt === "lose" ? "#e84152" : "#5ce8ff";
            this._spawnSparks(impactX, FLOOR_Y - 75, sparkColor, 24);

            this._spawnFloatingText(
              PLAYER_HOME_X,
              FLOOR_Y - 195,
              `${r.battle.user_stat_label} ${r.battle.user_stat_value}`,
              bt === "win" ? "#73cd4b" : bt === "lose" ? "#e84152" : "#5ce8ff",
              15
            );
            this._spawnFloatingText(
              OPP_HOME_X,
              FLOOR_Y - 195,
              `${r.battle.opponent_stat_label} ${r.battle.opponent_stat_value}`,
              bt === "lose" ? "#73cd4b" : bt === "win" ? "#e84152" : "#5ce8ff",
              15
            );
          });

          const rp = clamp((local - 0.52) / 0.85, 0, 1);
          const arc = Math.sin(rp * Math.PI);
          const landEase = easeOutBack(rp);

          if (bt === "win") {
            this.player.frame = 1;
            this.opponent.frame = 2;
            this.player.x = lerp(this.player.x, PLAYER_HOME_X, Math.min(1, rp * 2.2));
            this.player.airY = arc * 16;
            this.player.targetTilt = lerp(0.14, 0, rp);
            this.player.weaponOffsetX = lerp(2.2, 0, rp);
            this.player.capeSwayX = lerp(-2.0, 0, rp);

            this.opponent.x = OPP_HOME_X + arc * 64;
            this.opponent.airY = arc * 26;
            this.opponent.targetTilt = -0.26 * arc;
            this.opponent.targetScaleX = 1.04;
            this.opponent.targetScaleY = 0.96;
          } else if (bt === "lose") {
            this.player.frame = 2;
            this.opponent.frame = 1;
            this.opponent.x = lerp(this.opponent.x, OPP_HOME_X, Math.min(1, rp * 2.2));
            this.opponent.airY = arc * 16;
            this.opponent.targetTilt = lerp(0.14, 0, rp);
            this.opponent.weaponOffsetX = lerp(2.2, 0, rp);
            this.opponent.capeSwayX = lerp(-2.0, 0, rp);

            this.player.x = PLAYER_HOME_X - arc * 64;
            this.player.airY = arc * 26;
            this.player.targetTilt = -0.26 * arc;
            this.player.targetScaleX = 1.04;
            this.player.targetScaleY = 0.96;
          } else {
            this.player.frame = 2;
            this.opponent.frame = 2;
            this.player.x = PLAYER_HOME_X - arc * 48;
            this.opponent.x = OPP_HOME_X + arc * 48;
            this.player.airY = arc * 22;
            this.opponent.airY = arc * 22;
            this.player.targetTilt = -0.22 * arc;
            this.opponent.targetTilt = -0.22 * arc;
            this.player.weaponOffsetX = lerp(1.5, 0, landEase);
            this.opponent.weaponOffsetX = lerp(1.5, 0, landEase);
          }

          if (rp >= 0.98) {
            this._fireOnce("knockback_land", () => {
              this._spawnDust(this.player.x, FLOOR_Y, -0.5, 5);
              this._spawnDust(this.opponent.x, FLOOR_Y, 0.5, 5);
              if (bt !== "lose") pulseSquash(this.opponent, 1.22, 0.80);
              if (bt !== "win") pulseSquash(this.player, 1.22, 0.80);
            });
          }
        }
      } else if (t < 4.95) {
        this._fireOnce("outcome_pose", () => {
          this._applyFinalBattlePose();
          if (bt === "win") {
            setBanner("VICTORY!", "win");
            sfx.victory();
            pulseSquash(this.player, 0.86, 1.18);
            this._spawnConfetti(PLAYER_HOME_X, FLOOR_Y - 125, 42);
          } else if (bt === "lose") {
            setBanner("DEFEATED... HOLY GRAIL!", "lose");
            sfx.defeat();
            pulseSquash(this.opponent, 0.86, 1.18);
          } else {
            setBanner("DRAW... HOLY GRAIL!", "draw");
            sfx.draw();
          }
        });
      } else {
        this.mode = "HOLD";
        const done = this.onSequenceDone;
        this.onSequenceDone = null;
        if (done) done();
      }
    },

    _applyIdleMotion(f, nowSec, phaseOffset) {
      const wave = Math.sin(nowSec * 4.5 + phaseOffset);
      f.targetScaleY = 1 + wave * 0.05;
      f.targetScaleX = 1 - wave * 0.036;
      f.targetTilt = Math.sin(nowSec * 2.25 + phaseOffset) * 0.028;
      f.headBobY = Math.sin(nowSec * 4.5 + phaseOffset - 0.7) * 0.65;
      f.weaponOffsetY = Math.sin(nowSec * 4.5 + phaseOffset - 1.15) * 0.85;
      f.weaponOffsetX = Math.cos(nowSec * 2.25 + phaseOffset) * 0.35;
      f.capeSwayX = Math.sin(nowSec * 3.1 + phaseOffset) * 0.65;
      f.airY = lerp(f.airY, 0, 0.2);
    },

    _applyVictoryHop(f, nowSec, phaseOffset) {
      const raw = Math.sin(nowSec * 5.2 + phaseOffset);
      const jump = Math.abs(raw);
      f.airY = Math.pow(jump, 0.75) * 28;
      // Air stretch vs. ground landing squash!
      if (jump > 0.28) {
        f.targetScaleY = 1.09;
        f.targetScaleX = 0.92;
      } else {
        f.targetScaleY = 0.86;
        f.targetScaleX = 1.14;
      }
      f.targetTilt = Math.sin(nowSec * 5.2 + phaseOffset) * 0.085;
      f.headBobY = -jump * 0.7;
      f.weaponOffsetY = -jump * 1.1;
      f.capeSwayX = Math.sin(nowSec * 6.5 + phaseOffset) * 0.9;
    },

    _applySlumpMotion(f, nowSec, phaseOffset) {
      f.airY = lerp(f.airY, 0, 0.2);
      f.targetScaleY = 0.93 + Math.sin(nowSec * 2.6 + phaseOffset) * 0.02;
      f.targetScaleX = 1.06 - Math.sin(nowSec * 2.6 + phaseOffset) * 0.015;
      f.targetTilt = -0.075 + Math.sin(nowSec * 2.8 + phaseOffset) * 0.032;
      f.headBobY = 0.55;
      f.weaponOffsetY = 0.6;
      f.capeSwayX = 0.3;
    },

    _springFighter(f, dt) {
      const k = 1 - Math.exp(-15 * dt);
      f.scaleX = lerp(f.scaleX, f.targetScaleX, k);
      f.scaleY = lerp(f.scaleY, f.targetScaleY, k);
      f.tilt = lerp(f.tilt, f.targetTilt, k);
      f.hitFlash = Math.max(0, f.hitFlash - dt);
      f.rimAlpha = Math.max(0, f.rimAlpha - dt * 1.15);
    },

    update(dt, nowSec) {
      // Smooth backdrop spotlight dim
      this.bgDim = lerp(this.bgDim, this.targetBgDim, 1 - Math.exp(-7 * dt));

      // Crisp hitstop freeze-frame on clash impact!
      if (this.hitstop > 0) {
        this.hitstop = Math.max(0, this.hitstop - dt);
        this.shake = Math.max(0, this.shake - dt * 14);
        return;
      }

      if (this.mode === "SEQUENCE") {
        this._updateSequence(dt, nowSec);
      }

      // Apply continuous lively idle / victory / slump flow when not mid-dash
      const inClash = this.mode === "SEQUENCE" && this.seqTime >= 1.05 && this.seqTime < 4.05;
      if (!inClash) {
        if (this.player.frame === 3) this._applyVictoryHop(this.player, nowSec, 0);
        else if (this.player.frame === 2) this._applySlumpMotion(this.player, nowSec, 0);
        else this._applyIdleMotion(this.player, nowSec, 0);

        if (this.opponent.visible) {
          if (this.opponent.frame === 3) this._applyVictoryHop(this.opponent, nowSec, 1.3);
          else if (this.opponent.frame === 2) this._applySlumpMotion(this.opponent, nowSec, 1.3);
          else this._applyIdleMotion(this.opponent, nowSec, 1.3);
        }
      }

      this._springFighter(this.player, dt);
      this._springFighter(this.opponent, dt);

      // Smooth decay for weapon/cape offsets during non-idle frames
      if (inClash) {
        const decay = 1 - Math.exp(-10 * dt);
        this.player.headBobY = lerp(this.player.headBobY, 0, decay);
        this.opponent.headBobY = lerp(this.opponent.headBobY, 0, decay);
        this.player.weaponOffsetX = lerp(this.player.weaponOffsetX, 0, decay);
        this.player.weaponOffsetY = lerp(this.player.weaponOffsetY, 0, decay);
        this.opponent.weaponOffsetX = lerp(this.opponent.weaponOffsetX, 0, decay);
        this.opponent.weaponOffsetY = lerp(this.opponent.weaponOffsetY, 0, decay);
        this.player.capeSwayX = lerp(this.player.capeSwayX, 0, decay);
        this.opponent.capeSwayX = lerp(this.opponent.capeSwayX, 0, decay);
      }

      this.shake = Math.max(0, this.shake - dt * 36);
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.8);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      for (let i = this.weaponVfx.length - 1; i >= 0; i--) {
        const v = this.weaponVfx[i];
        v.t += dt;
        if (v.t >= v.duration) this.weaponVfx.splice(i, 1);
      }

      for (let i = this.armorVfx.length - 1; i >= 0; i--) {
        const v = this.armorVfx[i];
        v.t += dt;
        if (v.t >= v.duration) this.armorVfx.splice(i, 1);
      }

      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].life -= dt;
        if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
      }

      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const f = this.floatingTexts[i];
        f.life -= dt;
        if (f.life <= 0) {
          this.floatingTexts.splice(i, 1);
          continue;
        }
        f.y += f.vy * dt;
        f.vy *= 0.94;
      }
    },

    _composePaperDoll(fighter) {
      spriteCtx.clearRect(0, 0, COMP_GRID, COMP_GRID);
      const hi = HEAD_INDEX[fighter.slug] ?? 0;
      const ai = ARMOR_INDEX[fighter.armor] ?? 0;
      const wi = WEAPON_INDEX[fighter.weapon] ?? 0;
      const sy = fighter.frame * SPRITE_GRID;

      // Secondary overlap offsets make every layer flow independently!
      const capeDx = Math.round(fighter.capeSwayX || 0);
      const headDy = fighter.headBobY || 0;
      const wpnDx = fighter.weaponOffsetX || 0;
      const wpnDy = fighter.weaponOffsetY || 0;

      if (images.armorsBack) {
        spriteCtx.drawImage(
          images.armorsBack,
          ai * SPRITE_GRID, sy, SPRITE_GRID, SPRITE_GRID,
          PAD + capeDx, PAD, SPRITE_GRID, SPRITE_GRID
        );
      }
      if (images.armorsFront) {
        spriteCtx.drawImage(
          images.armorsFront,
          ai * SPRITE_GRID, sy, SPRITE_GRID, SPRITE_GRID,
          PAD, PAD, SPRITE_GRID, SPRITE_GRID
        );
      }
      if (images.heads) {
        spriteCtx.drawImage(
          images.heads,
          hi * SPRITE_GRID, sy, SPRITE_GRID, SPRITE_GRID,
          PAD, PAD + headDy, SPRITE_GRID, SPRITE_GRID
        );
      }
      if (images.weapons) {
        spriteCtx.drawImage(
          images.weapons,
          wi * SPRITE_GRID, sy, SPRITE_GRID, SPRITE_GRID,
          PAD + wpnDx, PAD + wpnDy, SPRITE_GRID, SPRITE_GRID
        );
      }
    },

    _drawSunlightShafts(nowSec) {
      const drift = Math.sin(nowSec * 0.55) * 18;
      const shafts = [
        { x: 110 + drift, w: 130, alpha: 0.085 },
        { x: 380 - drift * 0.6, w: 185, alpha: 0.075 },
        { x: 670 + drift * 0.4, w: 120, alpha: 0.055 },
      ];
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const s of shafts) {
        const grad = ctx.createLinearGradient(s.x, 0, s.x + 170, CANVAS_H);
        grad.addColorStop(0, `rgba(255, 240, 185, ${s.alpha})`);
        grad.addColorStop(0.75, `rgba(255, 224, 140, ${s.alpha * 0.45})`);
        grad.addColorStop(1, "rgba(255, 224, 140, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(s.x, 0);
        ctx.lineTo(s.x + s.w, 0);
        ctx.lineTo(s.x + s.w + 195, CANVAS_H);
        ctx.lineTo(s.x + 140, CANVAS_H);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    },

    _drawAnimatedColosseumExtras(nowSec) {
      // 1. Cheering chunky pixel crowd in recessed dark tiers!
      const speed = 3.5 + this.crowdExcitement * 7.5;
      for (const s of CROWD_SPECTATORS) {
        const wave = Math.sin(nowSec * speed + s.phase);
        const hop = wave > (this.crowdExcitement > 0.6 ? 0.0 : 0.65) ? -1 : 0;
        const y = s.ly + hop;
        fillLogicalRect(s.lx, y - 2, 2, 2, s.skin);
        fillLogicalRect(s.lx - 1, y, 4, 3, s.shirt);
        if (hop < 0 && this.crowdExcitement > 0.6) {
          fillLogicalRect(s.lx - 1, y - 2, 1, 2, s.skin);
          fillLogicalRect(s.lx + 2, y - 2, 1, 2, s.skin);
        }
      }

      // 2. Animated flickering pixel torches atop the 6 stone brackets!
      const flickFrame = Math.floor(nowSec * 9) % 3;
      TORCH_XS.forEach((tx, idx) => {
        const f = (flickFrame + idx) % 3;
        fillLogicalRect(tx - 1, 49, 5, 2, "#ff7828");
        fillLogicalRect(tx, 47 + (f === 1 ? 1 : 0), 3, 3, "#ff9e2c");
        fillLogicalRect(tx + 1, 46 + (f === 2 ? 1 : 0), 1, 2, "#ffe65c");
        fillLogicalRect(tx + 1, 49, 1, 1, "#ffffff");
        const emberY = 44 - ((Math.floor(nowSec * 6) + idx * 2) % 5);
        const emberX = tx + ((Math.floor(nowSec * 4) + idx) % 3);
        fillLogicalRect(emberX, emberY, 1, 1, "#ffd24c");
      });

      // 3. Soft flickering warm torchlight glow pools illuminating the arches & crowd!
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      TORCH_XS.forEach((tx, idx) => {
        const pulse = 1 + Math.sin(nowSec * 12 + idx * 1.7) * 0.14;
        const gx = (tx + 1.5) * PX;
        const gy = 48.5 * PX;
        const radius = 56 * pulse;
        const grad = ctx.createRadialGradient(gx, gy, 4, gx, gy, radius);
        grad.addColorStop(0, "rgba(255, 198, 78, 0.30)");
        grad.addColorStop(0.45, "rgba(255, 130, 35, 0.12)");
        grad.addColorStop(1, "rgba(255, 120, 30, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(gx - radius, gy - radius, radius * 2, radius * 2);
      });
      ctx.restore();
    },

    _drawClashSpotlight() {
      if (this.bgDim < 0.01) return;
      ctx.save();
      ctx.fillStyle = `rgba(16, 12, 32, ${this.bgDim})`;
      ctx.fillRect(-30, -30, CANVAS_W + 60, CANVAS_H + 60);

      // Soft warm spotlights centered on each active fighter!
      ctx.globalCompositeOperation = "lighter";
      const fighters = [this.player, this.opponent];
      for (const f of fighters) {
        if (!f.visible || !f.slug) continue;
        const fx = f.x;
        const fy = FLOOR_Y - 75;
        const r = 135;
        const grad = ctx.createRadialGradient(fx, fy, 10, fx, fy, r);
        grad.addColorStop(0, `rgba(255, 240, 195, ${this.bgDim * 0.65})`);
        grad.addColorStop(1, "rgba(255, 240, 195, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(fx, fy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    _drawFloorGlow(x, color, radius = 64, alpha = 0.28) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const grad = ctx.createRadialGradient(x, FLOOR_Y - 6, 4, x, FLOOR_Y - 6, radius);
      grad.addColorStop(0, color);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = alpha;
      ctx.save();
      ctx.translate(x, FLOOR_Y - 6);
      ctx.scale(1.4, 0.32);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, radius / 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();
    },

    _drawFighterShadow(fighter) {
      if (!fighter.visible || !fighter.slug) return;
      const cx = Math.round(fighter.x);
      const airScale = 1 / (1 + Math.max(0, fighter.airY) / 48);
      const squashW = fighter.scaleX || 1;

      ctx.save();
      // 1. Directional angled cast shadow (sunlight from upper-left -> casts down-right!)
      const castOffsetX = 18 + fighter.airY * 0.28;
      const castOffsetY = -6;
      ctx.fillStyle = `rgba(35, 23, 18, ${0.20 * airScale})`;
      ctx.beginPath();
      ctx.ellipse(
        cx + castOffsetX,
        FLOOR_Y + castOffsetY,
        46 * squashW * airScale,
        11 * airScale,
        -0.08,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // 2. Tight dark contact shadow directly underneath the boots!
      ctx.fillStyle = `rgba(35, 23, 18, ${0.42 * airScale})`;
      ctx.beginPath();
      ctx.ellipse(
        cx,
        FLOOR_Y - 12,
        36 * squashW * airScale,
        9 * airScale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();
    },

    _drawFighter(fighter, flipX, alphaOverride = 1) {
      if (!fighter.visible || !fighter.slug) return;
      const cx = Math.round(fighter.x);
      const footY = Math.round(FLOOR_Y - (fighter.airY || 0));

      // Floor light reflection from active aura or rim light
      if (alphaOverride === 1 && (fighter.auraColor || fighter.rimAlpha > 0.08)) {
        const glowCol = fighter.auraColor || fighter.rimColor;
        if (glowCol) {
          this._drawFloorGlow(cx, glowCol, 86, fighter.auraColor ? 0.26 : fighter.rimAlpha * 0.24);
        }
      }

      // Soft aura halo behind fighter
      if (fighter.auraColor && alphaOverride === 1) {
        const pulse = 1 + Math.sin(performance.now() * 0.009) * 0.07;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const grad = ctx.createRadialGradient(cx, footY - 78, 8, cx, footY - 78, 92 * pulse);
        grad.addColorStop(0, fighter.auraColor);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, footY - 78, 92 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Composite all 4 modular layers with secondary overlap offsets onto padded 44x44 canvas
      this._composePaperDoll(fighter);

      const drawX = -(ANCHOR_X + PAD) * PX;
      const drawY = -(ANCHOR_Y + PAD) * PX;

      ctx.save();
      ctx.globalAlpha = alphaOverride;
      ctx.translate(cx, footY);
      ctx.rotate(flipX ? -(fighter.tilt || 0) : (fighter.tilt || 0));
      ctx.scale((flipX ? -1 : 1) * (fighter.scaleX || 1), fighter.scaleY || 1);

      ctx.drawImage(spriteCanvas, 0, 0, COMP_GRID, COMP_GRID, drawX, drawY, DRAW_SIZE, DRAW_SIZE);

      // Subtle directional upper-left sunlight rim highlight on sprite silhouette
      if (alphaOverride === 1) {
        flashCtx.clearRect(0, 0, COMP_GRID, COMP_GRID);
        flashCtx.globalCompositeOperation = "source-over";
        flashCtx.drawImage(spriteCanvas, 0, 0);
        flashCtx.globalCompositeOperation = "source-in";
        flashCtx.fillStyle = "#fff4d6";
        flashCtx.fillRect(0, 0, COMP_GRID, COMP_GRID);
        flashCtx.globalCompositeOperation = "source-over";

        ctx.save();
        ctx.globalAlpha = 0.14;
        ctx.drawImage(flashCanvas, 0, 0, COMP_GRID, COMP_GRID, drawX - (flipX ? -2 : 2), drawY - 2, DRAW_SIZE, DRAW_SIZE);
        ctx.restore();

        // Colored dynamic combat rim tint (matches +3 match gold, stare-down aura, or armor ward!)
        if (fighter.rimAlpha > 0.03 && fighter.rimColor) {
          flashCtx.clearRect(0, 0, COMP_GRID, COMP_GRID);
          flashCtx.globalCompositeOperation = "source-over";
          flashCtx.drawImage(spriteCanvas, 0, 0);
          flashCtx.globalCompositeOperation = "source-in";
          flashCtx.fillStyle = fighter.rimColor;
          flashCtx.fillRect(0, 0, COMP_GRID, COMP_GRID);
          flashCtx.globalCompositeOperation = "source-over";

          ctx.save();
          ctx.globalAlpha = fighter.rimAlpha * 0.36;
          ctx.drawImage(flashCanvas, 0, 0, COMP_GRID, COMP_GRID, drawX, drawY, DRAW_SIZE, DRAW_SIZE);
          ctx.restore();
        }

        // Crisp white silhouette hit-flash on clash impact!
        if (fighter.hitFlash > 0) {
          flashCtx.clearRect(0, 0, COMP_GRID, COMP_GRID);
          flashCtx.globalCompositeOperation = "source-over";
          flashCtx.drawImage(spriteCanvas, 0, 0);
          flashCtx.globalCompositeOperation = "source-in";
          flashCtx.fillStyle = "#ffffff";
          flashCtx.fillRect(0, 0, COMP_GRID, COMP_GRID);
          flashCtx.globalCompositeOperation = "source-over";

          ctx.save();
          ctx.globalAlpha = Math.min(0.86, fighter.hitFlash * 3.8);
          ctx.drawImage(flashCanvas, 0, 0, COMP_GRID, COMP_GRID, drawX, drawY, DRAW_SIZE, DRAW_SIZE);
          ctx.restore();
        }
      }

      // Transform-locked crisp un-mirrored "CENSORED" text over Nudity waist bar!
      if (fighter.armor === "Nudity" && alphaOverride === 1) {
        const [bdx, bdy] = BODY_OFFSETS[fighter.frame] || [0, 0];
        const barLx = 9 + bdx;
        const barLy = 24 + bdy;
        const localX = (barLx - ANCHOR_X) * PX;
        const localY = (barLy - ANCHOR_Y) * PX;
        const barW = 16 * PX;
        const barH = 5 * PX;

        ctx.save();
        ctx.fillStyle = "#111116";
        ctx.fillRect(localX, localY, barW, barH);
        ctx.translate(localX + barW / 2, localY + barH / 2 + 1);
        if (flipX) ctx.scale(-1, 1); // Keep text readable left-to-right!
        ctx.fillStyle = fighter.hitFlash > 0.08 ? "#fff299" : "#ffffff";
        ctx.font = 'bold 9px "Press Start 2P", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("CENSORED", 0, 0);
        ctx.restore();
      }

      ctx.restore();
    },

    _drawWeaponVfx(v) {
      const p = Math.min(1, v.t / v.duration);
      const sx = v.fromX + (v.toX - v.fromX) * p;
      const x = Math.round(sx / PX);
      const y = Math.round(v.y / PX);
      const d = v.dir;

      // Cast glowing colored light onto sandy arena floor beneath projectile!
      this._drawFloorGlow(sx, v.color, 72, 0.34 * (1 - p * 0.4));

      ctx.save();
      // Additive halo behind magic/glowing weapons
      if (v.weapon === "magic wand" || v.weapon === "Crystal Ball" || v.weapon === "lute") {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const grad = ctx.createRadialGradient(sx, v.y, 2, sx, v.y, 44);
        grad.addColorStop(0, v.color);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sx, v.y, 44, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (v.weapon === "sword") {
        fillLogicalRect(x + d * 2, y - 6, 2, 12, "#ffffff");
        fillLogicalRect(x, y - 8, 2, 3, "#ffd24c");
        fillLogicalRect(x, y + 5, 2, 3, "#ffd24c");
        fillLogicalRect(x - d * 2, y - 5, 2, 10, "#96a6b8");
      } else if (v.weapon === "bow") {
        fillLogicalRect(x - 5, y, 10, 1, "#c8844c");
        fillLogicalRect(x + (d > 0 ? 4 : -6), y - 1, 2, 3, "#f0f6fc");
        fillLogicalRect(x + (d > 0 ? -6 : 4), y - 1, 2, 1, "#e84152");
        fillLogicalRect(x + (d > 0 ? -6 : 4), y + 1, 2, 1, "#e84152");
      } else if (v.weapon === "magic wand") {
        fillLogicalRect(x - 3, y - 3, 6, 6, "#5ce8ff");
        fillLogicalRect(x - 2, y - 2, 4, 4, "#ffffff");
        fillLogicalRect(x - d * 5, y - 4, 2, 2, "#fff299");
        fillLogicalRect(x - d * 6, y + 2, 2, 2, "#5ce8ff");
      } else if (v.weapon === "lute") {
        fillLogicalRect(x - 2, y - 4, 1, 6, "#ffd24c");
        fillLogicalRect(x - 4, y + 1, 3, 2, "#ffd24c");
        fillLogicalRect(x - 2, y - 4, 4, 1, "#fff299");
        fillLogicalRect(x + 3, y - 6, 1, 6, "#e052b8");
        fillLogicalRect(x + 1, y - 1, 3, 2, "#e052b8");
      } else if (v.weapon === "dagger") {
        for (let i = -4; i <= 4; i++) {
          fillLogicalRect(x + i, y + i, 2, 2, "#e84152");
          fillLogicalRect(x + i, y - i, 2, 2, "#ffffff");
        }
      } else if (v.weapon === "Crystal Ball") {
        const r = Math.round(3 + p * 7);
        fillLogicalRect(x - r, y - r, r * 2, 1, "#c98cff");
        fillLogicalRect(x - r, y + r, r * 2, 1, "#c98cff");
        fillLogicalRect(x - r, y - r, 1, r * 2, "#5ce8ff");
        fillLogicalRect(x + r, y - r, 1, r * 2, "#5ce8ff");
      } else {
        fillLogicalRect(x - 5, y - 5, 10, 10, "#231712");
        fillLogicalRect(x - 4, y - 4, 8, 8, "#ffd24c");
        fillLogicalRect(x - 3, y - 3, 6, 6, "#fff299");
        ctx.fillStyle = "#231712";
        ctx.font = 'bold 11px "Press Start 2P", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("POW!", x * PX, y * PX);
      }
      ctx.restore();
    },

    _drawArmorVfx(v) {
      const p = Math.min(1, v.t / v.duration);
      const lx = Math.round(v.x / PX);
      const ly = Math.round(v.y / PX);
      const alpha = Math.max(0, 1 - p);

      // Colored defensive light reflection on floor!
      this._drawFloorGlow(v.x, v.color, 95, 0.34 * alpha);

      ctx.save();
      ctx.globalAlpha = alpha;
      if (v.armor === "Suit of Armor") {
        const sx = lx + (v.flipX ? -9 : 7);
        fillLogicalRect(sx, ly - 10, 2, 18, "#ffffff");
        fillLogicalRect(sx + (v.flipX ? -2 : 2), ly - 8, 2, 14, "#ffd24c");
      } else if (v.armor === "Magic Robes") {
        const r = 11 + Math.round(p * 3);
        fillLogicalRect(lx - r, ly - 12, 2, 24, "#5ce8ff");
        fillLogicalRect(lx + r - 2, ly - 12, 2, 24, "#5ce8ff");
        fillLogicalRect(lx - r + 2, ly - 14, (r - 2) * 2, 2, "#c9fbff");
        fillLogicalRect(lx - r + 2, ly + 12, (r - 2) * 2, 2, "#1fb5d9");
      } else if (v.armor === "Fine Clothes") {
        const off = Math.round(p * 8);
        [
          [lx - 8 - off, ly - 10],
          [lx + 8 + off, ly - 8],
          [lx - 6, ly + 8 + off],
          [lx + 7, ly + 6 + off],
        ].forEach(([sx, sy]) => {
          fillLogicalRect(sx, sy - 1, 1, 3, "#fff299");
          fillLogicalRect(sx - 1, sy, 3, 1, "#ffffff");
        });
      } else if (v.armor === "Clairvoyant Shawl") {
        const r = 8 + Math.round(p * 8);
        for (let i = 0; i <= r; i++) {
          fillLogicalRect(lx + i, ly - (r - i), 1, 1, "#c98cff");
          fillLogicalRect(lx - i, ly - (r - i), 1, 1, "#c98cff");
          fillLogicalRect(lx + i, ly + (r - i), 1, 1, "#5ce8ff");
          fillLogicalRect(lx - i, ly + (r - i), 1, 1, "#5ce8ff");
        }
      } else if (v.armor === "Nudity") {
        const gx = lx;
        const gy = ly + 10;
        const span = 5 + Math.round(p * 7);
        fillLogicalRect(gx - span, gy, span * 2, 1, "#ffffff");
        fillLogicalRect(gx, gy - span, 1, span * 2, "#fff299");
      }
      ctx.restore();
    },

    _drawVignette() {
      const grad = ctx.createRadialGradient(
        CANVAS_W / 2, CANVAS_H * 0.48, CANVAS_H * 0.55,
        CANVAS_W / 2, CANVAS_H * 0.5, CANVAS_W * 0.65
      );
      grad.addColorStop(0, "rgba(13, 11, 20, 0)");
      grad.addColorStop(1, "rgba(13, 11, 20, 0.25)");
      ctx.fillStyle = grad;
      ctx.fillRect(-30, -30, CANVAS_W + 60, CANVAS_H + 60);
    },

    render(nowSec) {
      ctx.save();
      if (this.shake > 0.2) {
        const sx = Math.round(((Math.random() - 0.5) * this.shake * 2));
        const sy = Math.round(((Math.random() - 0.5) * this.shake * 1.4));
        ctx.translate(sx, sy);
      }

      // 1. Bright Chunky Pixel Colosseum Backdrop
      if (images.arena) {
        ctx.drawImage(images.arena, 0, 0, CANVAS_W, CANVAS_H);
      } else {
        ctx.fillStyle = "#6bc4ff";
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }

      // 2. Diagonal Golden-Hour Sunlight Shafts
      this._drawSunlightShafts(nowSec);

      // 3. Animated Pixel Crowd, Flickering Torches & Warm Torchlight Glow Pools
      this._drawAnimatedColosseumExtras(nowSec);

      // 4. Dramatic Stare-Down / Clash Spotlight Dimming (behind fighters!)
      this._drawClashSpotlight();

      // 5. Center prompt / VS emblem
      if (this.mode === "IDLE") {
        ctx.save();
        ctx.font = '18px "Press Start 2P", monospace';
        ctx.textAlign = "center";
        ctx.strokeStyle = "#231712";
        ctx.lineWidth = 7;
        const bob = Math.sin(nowSec * 3.0) * 4;
        ctx.strokeText("PICK A FIGHTER", OPP_HOME_X - 25, 210 + bob);
        ctx.fillStyle = "#ffd24c";
        ctx.fillText("PICK A FIGHTER", OPP_HOME_X - 25, 210 + bob);
        ctx.restore();
      } else if (this.mode === "SEQUENCE" && this.seqTime >= 1.05 && this.seqTime < 2.25) {
        const sp = Math.min(1, (this.seqTime - 1.05) / 0.22);
        const popScale = easeOutBack(sp);
        ctx.save();
        ctx.translate(CANVAS_W / 2, 230);
        ctx.scale(popScale, popScale);
        ctx.font = '46px "Press Start 2P", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeStyle = "#231712";
        ctx.lineWidth = 11;
        ctx.strokeText("VS", 0, 0);
        ctx.fillStyle = "#ffd24c";
        ctx.fillText("VS", 0, 0);
        ctx.restore();
      }

      // 6. Dynamic Directional & Contact Ground Shadows
      this._drawFighterShadow(this.player);
      this._drawFighterShadow(this.opponent);

      // 7. Hooded Cloak shadow-clone afterimages
      for (const a of this.afterimages) {
        this._drawFighter(a, a.flipX, Math.max(0, (a.life / a.maxLife) * 0.45));
      }

      // 8. Fluid Modular 343-Combo Paper-Doll Fighters
      this._drawFighter(this.player, false, 1);
      this._drawFighter(this.opponent, true, 1);

      // 9. Weapon-Driven & Armor-Driven Chunky Pixel VFX (with floor glow!)
      for (const v of this.weaponVfx) this._drawWeaponVfx(v);
      for (const v of this.armorVfx) this._drawArmorVfx(v);

      // 10. Chunky Integer-Grid Particles (dust puffs, sparks, confetti!)
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        fillLogicalRect(Math.round(p.x / PX), Math.round(p.y / PX), p.blocks, p.blocks, p.color);
        ctx.restore();
      }

      // 11. Floating Stat & Match Popups
      for (const f of this.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (f.life / f.maxLife) * 1.4);
        ctx.font = `${f.size}px "Press Start 2P", monospace`;
        ctx.textAlign = "center";
        ctx.strokeStyle = "#231712";
        ctx.lineWidth = 6;
        ctx.strokeText(f.text, Math.round(f.x), Math.round(f.y));
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
        ctx.restore();
      }

      if (this.flashAlpha > 0.01) {
        ctx.fillStyle = `rgba(255, 255, 255, ${this.flashAlpha})`;
        ctx.fillRect(-30, -30, CANVAS_W + 60, CANVAS_H + 60);
      }

      // 12. Subtle Atmospheric Edge Vignette
      this._drawVignette();

      ctx.restore();
    },

    tick(ts) {
      if (!this.lastTs) this.lastTs = ts;
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      const nowSec = ts / 1000;
      this.update(dt, nowSec);
      this.render(nowSec);
      requestAnimationFrame((next) => this.tick(next));
    },
  };

  // --- API Actions ---
  async function createNewSession() {
    const res = await fetch("/api/session", { method: "POST" });
    if (!res.ok) throw new Error("Failed to start session.");
    const data = await res.json();
    sessionId = data.session_id;
    updateRecord(data.record);
  }

  async function fetchRoster() {
    const res = await fetch("/api/roster");
    if (!res.ok) throw new Error("Failed to load warrior roster.");
    const data = await res.json();
    roster = data.warriors || [];
  }

  function buildRosterCards() {
    dom.rosterGrid.innerHTML = "";
    roster.forEach((w) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "warrior-card";
      btn.dataset.slug = w.slug;
      btn.dataset.type = w.type;

      const portrait = document.createElement("div");
      portrait.className = "warrior-portrait";
      portrait.style.backgroundImage = `url("${w.sprite_url}")`;

      const name = document.createElement("div");
      name.className = "warrior-card-name";
      name.textContent = w.display_name.toUpperCase();

      const beats = document.createElement("div");
      beats.className = "warrior-card-beats";
      beats.innerHTML = `Beats:<br><strong>${w.beats.join(" & ")}</strong>`;

      btn.appendChild(portrait);
      btn.appendChild(name);
      btn.appendChild(beats);

      btn.addEventListener("mouseenter", () => {
        if (currentPhase !== "SELECT") return;
        hoveredSlug = w.slug;
        engine.setPreviewFighter(w.slug);
        dom.playerName.textContent = w.display_name.toUpperCase();
        sfx.hover();
      });

      btn.addEventListener("click", () => {
        if (currentPhase !== "SELECT") return;
        sfx.unlock();
        sfx.select();
        startBattle(w.type);
      });

      dom.rosterGrid.appendChild(btn);
    });
  }

  function buildGrailCups() {
    dom.grailGrid.innerHTML = "";
    for (let n = 1; n <= 10; n++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "grail-cup-btn";
      btn.dataset.num = String(n);
      btn.innerHTML = `
        <div class="grail-sprite" aria-hidden="true"></div>
        <div class="grail-number">#${n}</div>
        <div class="grail-badge"></div>
      `;
      btn.addEventListener("mouseenter", () => {
        if (!grailResolved && !btn.disabled) sfx.hover();
      });
      btn.addEventListener("click", () => submitGrailGuess(n));
      dom.grailGrid.appendChild(btn);
    }
  }

  function openHolyGrailPanel(round) {
    currentPhase = "GRAIL";
    activeRoundId = round.round_id;
    grailResolved = false;
    dom.skipBtn.classList.add("hidden");
    dom.grailResultBar.classList.add("hidden");

    if (round.grail_mode === "lose") {
      dom.grailTitle.textContent = "HOLY GRAIL: LAST CHANCE!";
      dom.grailHint.textContent = "Pick the exact Grail (1–10) to STEAL the win!";
      setNarrator("You lost the battle! Pick the Holy Grail chalice to overturn fate!", "HOLY GRAIL");
      setBanner("PICK A GRAIL (1-10)", "lose");
    } else {
      dom.grailTitle.textContent = "HOLY GRAIL: SUDDEN DRAW!";
      dom.grailHint.textContent = "Whoever guesses closest to the Grail (1–10) wins!";
      setNarrator("It's a draw! Pick a chalice — closest to the Holy Grail wins!", "HOLY GRAIL");
      setBanner("CLOSEST GUESS WINS!", "draw");
    }

    buildGrailCups();
    showPanel("grail");
  }

  function openPostRoundPanel(outcome, subtitle) {
    currentPhase = "POST_ROUND";
    dom.skipBtn.classList.add("hidden");
    dom.outcomeHeadline.className = `outcome-headline ${outcome}`;
    if (outcome === "win") dom.outcomeHeadline.textContent = "VICTORY!";
    else if (outcome === "lose") dom.outcomeHeadline.textContent = "DEFEAT!";
    else dom.outcomeHeadline.textContent = "TRUE DRAW!";
    dom.outcomeSub.textContent = subtitle;
    showPanel("post");
  }

  async function startBattle(warriorType) {
    if (!sessionId) return;
    currentPhase = "ANIMATING";
    setRosterDisabled(true);
    dom.skipBtn.classList.remove("hidden");

    try {
      const res = await fetch("/api/battle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId, warrior_type: warriorType }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Battle request failed." }));
        throw new Error(err.detail || "Battle request failed.");
      }

      const round = await res.json();
      currentRound = round;

      engine.startBattleSequence(round, () => {
        if (round.needs_holy_grail) {
          openHolyGrailPanel(round);
        } else {
          updateRecord(round.record);
          setBanner("VICTORY!", "win");
          setNarrator(round.battle.summary, "VICTORY");
          openPostRoundPanel("win", round.battle.summary);
        }
      });
    } catch (err) {
      showError(err.message);
      returnToSelect();
    }
  }

  async function submitGrailGuess(guess) {
    if (!sessionId || !activeRoundId || grailResolved) return;
    grailResolved = true;
    sfx.grailPick();

    dom.grailGrid.querySelectorAll(".grail-cup-btn").forEach((btn) => {
      btn.disabled = true;
    });

    try {
      const res = await fetch("/api/holy-grail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          round_id: activeRoundId,
          guess,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Holy Grail request failed." }));
        throw new Error(err.detail || "Holy Grail request failed.");
      }

      const data = await res.json();
      activeRoundId = null;
      updateRecord(data.record);

      dom.grailGrid.querySelectorAll(".grail-cup-btn").forEach((btn) => {
        const num = Number(btn.dataset.num);
        const badge = btn.querySelector(".grail-badge");
        const labels = [];

        if (num === data.holy_grail) {
          btn.classList.add("is-grail");
          labels.push("GRAIL");
        } else {
          btn.classList.add("is-miss");
        }

        if (num === data.user_guess) {
          btn.classList.add("is-user");
          labels.push("YOU");
        }
        if (data.opponent_guess !== null && num === data.opponent_guess) {
          btn.classList.add("is-opp");
          labels.push("CPU");
        }

        badge.textContent = labels.join("/");
        if (num === data.holy_grail) badge.classList.add("grail");
        else if (num === data.user_guess) badge.classList.add("you");
        else if (num === data.opponent_guess) badge.classList.add("opp");
      });

      engine.applyGrailOutcome(data.final_outcome);
      sfx.grailReveal(data.final_outcome);

      const bannerText =
        data.final_outcome === "win"
          ? "GRAIL VICTORY!"
          : data.final_outcome === "lose"
          ? "GRAIL DEFEAT!"
          : "TRUE DRAW!";
      setBanner(bannerText, data.final_outcome);
      setNarrator(data.message, bannerText);

      dom.grailResultText.textContent = data.message;
      dom.grailResultBar.classList.remove("hidden");
    } catch (err) {
      grailResolved = false;
      dom.grailGrid.querySelectorAll(".grail-cup-btn").forEach((btn) => {
        btn.disabled = false;
      });
      showError(err.message);
    }
  }

  function returnToSelect() {
    currentPhase = "SELECT";
    currentRound = null;
    activeRoundId = null;
    grailResolved = false;
    setRosterDisabled(false);
    dom.skipBtn.classList.add("hidden");
    setBanner("", "");
    setNarrator("Choose your champion to enter the Battle Dome!", "SELECT");
    const preview = roster.find((w) => w.slug === hoveredSlug) || roster[0];
    renderFighterHUD("player", null);
    if (preview) dom.playerName.textContent = preview.display_name.toUpperCase();
    renderFighterHUD("opponent", null);
    engine.resetForSelect(preview ? preview.slug : "knight");
    showPanel("select");
  }

  // --- Controls ---
  dom.muteBtn.addEventListener("click", () => {
    const muted = sfx.toggleMute();
    dom.muteBtn.textContent = muted ? "SFX: OFF" : "SFX: ON";
    if (!muted) sfx.hover();
  });

  dom.skipBtn.addEventListener("click", () => {
    sfx.hover();
    engine.skipSequence();
  });

  dom.playAgainBtn.addEventListener("click", () => {
    sfx.select();
    returnToSelect();
  });

  dom.grailAgainBtn.addEventListener("click", () => {
    sfx.select();
    returnToSelect();
  });

  dom.resetBtn.addEventListener("click", async () => {
    sfx.select();
    try {
      await createNewSession();
      returnToSelect();
    } catch (err) {
      showError(err.message);
    }
  });

  // --- Init ---
  async function init() {
    try {
      await Promise.all([createNewSession(), fetchRoster()]);
      buildRosterCards();

      await Promise.all([
        loadImage("/static/assets/arena_bg.png").then((img) => {
          images.arena = img;
        }),
        loadImage("/static/assets/sprites/grail_sheet.png").then((img) => {
          images.grail = img;
        }),
        loadImage("/static/assets/sprites/heads_sheet.png").then((img) => {
          images.heads = img;
        }),
        loadImage("/static/assets/sprites/armors_back_sheet.png").then((img) => {
          images.armorsBack = img;
        }),
        loadImage("/static/assets/sprites/armors_front_sheet.png").then((img) => {
          images.armorsFront = img;
        }),
        loadImage("/static/assets/sprites/weapons_sheet.png").then((img) => {
          images.weapons = img;
        }),
      ]);

      if (roster.length > 0) {
        hoveredSlug = roster[0].slug;
        dom.playerName.textContent = roster[0].display_name.toUpperCase();
        engine.resetForSelect(roster[0].slug);
      }

      requestAnimationFrame((ts) => engine.tick(ts));
    } catch (err) {
      showError(err.message || "Failed to initialize Battle Dome.");
    }
  }

  init();
})();
