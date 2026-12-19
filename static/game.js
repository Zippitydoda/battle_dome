/* Battle Dome — Chunky Chibi Modular 343-Combo Pixel-Art Canvas Engine */

(() => {
  // Unified integer pixel grid: entire 960x440 Canvas renders at exact 5x scale (192x88 logical)
  const PX = 5;
  const GRID_W = 192;
  const GRID_H = 88;
  const CANVAS_W = GRID_W * PX; // 960
  const CANVAS_H = GRID_H * PX; // 440

  const SPRITE_GRID = 36;
  const DRAW_SIZE = SPRITE_GRID * PX; // 180
  const FLOOR_Y = 79 * PX; // 395 — feet sit right in middle of bright sunlit arena stage!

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
      // Leave tiny breathing gap around torch brackets
      if (TORCH_XS.some((tx) => Math.abs(lx - tx) < 3)) continue;
      if ((lx + row * 7) % 18 === 0) continue;
      CROWD_SPECTATORS.push({
        lx: lx + (row === 1 ? 2 : 0),
        ly: row === 0 ? 46 : 50,
        shirt: CROWD_COLORS[(lx * 3 + row * 5) % CROWD_COLORS.length],
        skin: (lx + row) % 3 === 0 ? "#b87a52" : "#ffd39b",
        phase: (lx * 0.37 + row * 1.4),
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

  // Reusable 36x36 offscreen scratch canvases for razor-sharp paper-doll compositing & hit-flash
  const spriteCanvas = document.createElement("canvas");
  spriteCanvas.width = SPRITE_GRID;
  spriteCanvas.height = SPRITE_GRID;
  const spriteCtx = spriteCanvas.getContext("2d");
  spriteCtx.imageSmoothingEnabled = false;

  const flashCanvas = document.createElement("canvas");
  flashCanvas.width = SPRITE_GRID;
  flashCanvas.height = SPRITE_GRID;
  const flashCtx = flashCanvas.getContext("2d");
  flashCtx.imageSmoothingEnabled = false;

  // --- Helpers ---
  function snapPx(val) {
    return Math.round(val / PX) * PX;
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
    if (!text) return;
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

  // --- Arena 60 FPS True-Grid Chunky Pixel Canvas Engine ---
  const engine = {
    mode: "IDLE", // IDLE | SEQUENCE | HOLD
    seqTime: 0,
    lastTs: 0,
    shake: 0,
    flashAlpha: 0,
    crowdExcitement: 0, // 0 calm .. 1 cheering wildly
    particles: [],
    floatingTexts: [],
    weaponVfx: [],
    armorVfx: [],
    afterimages: [],
    fired: {},
    round: null,
    onSequenceDone: null,

    player: {
      slug: "knight",
      armor: "Suit of Armor",
      weapon: "sword",
      x: PLAYER_HOME_X,
      y: FLOOR_Y,
      frame: 0,
      hitFlash: 0,
      auraColor: null,
      visible: true,
      bobOffset: 0,
    },
    opponent: {
      slug: null,
      armor: "Leather Tunic",
      weapon: "bow",
      x: OPP_HOME_X,
      y: FLOOR_Y,
      frame: 0,
      hitFlash: 0,
      auraColor: null,
      visible: false,
      bobOffset: 0,
    },

    resetForSelect(previewSlug) {
      this.mode = "IDLE";
      this.seqTime = 0;
      this.shake = 0;
      this.flashAlpha = 0;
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
      this.player = {
        slug,
        armor: sig.armor,
        weapon: sig.weapon,
        x: PLAYER_HOME_X,
        y: FLOOR_Y,
        frame: 0,
        hitFlash: 0,
        auraColor: null,
        visible: true,
        bobOffset: 0,
      };
      this.opponent = {
        slug: null,
        armor: "Leather Tunic",
        weapon: "bow",
        x: OPP_HOME_X,
        y: FLOOR_Y,
        frame: 0,
        hitFlash: 0,
        auraColor: null,
        visible: false,
        bobOffset: 0,
      };
    },

    setPreviewFighter(slug) {
      const sig = getSignatureLoadout(slug);
      this.player.slug = slug;
      this.player.armor = sig.armor;
      this.player.weapon = sig.weapon;
    },

    startBattleSequence(round, onDone) {
      this.round = round;
      this.onSequenceDone = onDone;
      this.mode = "SEQUENCE";
      this.seqTime = 0;
      this.fired = {};
      this.particles = [];
      this.floatingTexts = [];
      this.weaponVfx = [];
      this.armorVfx = [];
      this.afterimages = [];
      this.shake = 0;
      this.flashAlpha = 0;
      this.crowdExcitement = 0.4;

      const pSig = getSignatureLoadout(round.user.slug);
      const oSig = getSignatureLoadout(round.opponent.slug);

      this.player = {
        slug: round.user.slug,
        armor: pSig.armor,
        weapon: pSig.weapon,
        x: -100,
        y: FLOOR_Y,
        frame: 0,
        hitFlash: 0,
        auraColor: null,
        visible: true,
        bobOffset: 0,
      };
      this.opponent = {
        slug: round.opponent.slug,
        armor: oSig.armor,
        weapon: oSig.weapon,
        x: CANVAS_W + 100,
        y: FLOOR_Y,
        frame: 0,
        hitFlash: 0,
        auraColor: null,
        visible: true,
        bobOffset: 0,
      };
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
        this.crowdExcitement = 1;
        this._spawnConfetti(PLAYER_HOME_X, FLOOR_Y - 120, 38);
      } else if (finalOutcome === "lose") {
        this.player.frame = 2;
        this.opponent.frame = 3;
        this.opponent.auraColor = "#e84152";
        this.crowdExcitement = 0.8;
        this._spawnConfetti(OPP_HOME_X, FLOOR_Y - 120, 28);
      } else {
        this.player.frame = 0;
        this.opponent.frame = 0;
        this.player.auraColor = "#5ce8ff";
        this.opponent.auraColor = "#5ce8ff";
        this.crowdExcitement = 0.5;
      }
    },

    _applyFinalBattlePose() {
      const outcome = this.round.battle.outcome;
      this.player.x = PLAYER_HOME_X;
      this.opponent.x = OPP_HOME_X;
      this.player.hitFlash = 0;
      this.opponent.hitFlash = 0;
      if (outcome === "win") {
        this.player.frame = 3;
        this.opponent.frame = 2;
        this.player.auraColor = "#73cd4b";
        this.opponent.auraColor = null;
        this.crowdExcitement = 1;
      } else if (outcome === "lose") {
        this.player.frame = 2;
        this.opponent.frame = 3;
        this.player.auraColor = null;
        this.opponent.auraColor = "#e84152";
        this.crowdExcitement = 0.8;
      } else {
        this.player.frame = 0;
        this.opponent.frame = 0;
        this.player.auraColor = "#5ce8ff";
        this.opponent.auraColor = "#5ce8ff";
        this.crowdExcitement = 0.5;
      }
    },

    _spawnSparks(x, y, color, count = 16) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 100 + Math.random() * 220;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          blocks: i % 3 === 0 ? 2 : 1, // 5px or 10px chunky pixel blocks!
          color: i % 3 === 0 ? "#ffffff" : color,
          life: 0.4 + Math.random() * 0.28,
          maxLife: 0.68,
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
          vx: (Math.random() - 0.5) * 190,
          vy: -130 - Math.random() * 210,
          blocks: i % 2 === 0 ? 2 : 1,
          color: palette[i % palette.length],
          life: 1.0 + Math.random() * 0.6,
          maxLife: 1.6,
          gravity: 340,
        });
      }
    },

    _spawnFloatingText(x, y, text, color = "#ffd24c", size = 16) {
      this.floatingTexts.push({
        x,
        y,
        vy: -52,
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
        duration: 0.44,
      });
    },

    _spawnArmorVfx(armor, x, y, flipX, fighter) {
      this.armorVfx.push({
        armor,
        x,
        y,
        flipX,
        t: 0,
        duration: 0.65,
      });

      // Special shadow-clone afterimages for Hooded Cloak!
      if (armor === "Hooded Cloak") {
        const dir = flipX ? 1 : -1;
        for (let i = 1; i <= 2; i++) {
          this.afterimages.push({
            slug: fighter.slug,
            armor: fighter.armor,
            weapon: fighter.weapon,
            frame: 2,
            flipX,
            x: x + dir * (i * 25),
            y: FLOOR_Y,
            life: 0.55 - i * 0.1,
            maxLife: 0.55,
          });
        }
      }
      // Rising metallic sparks for Suit of Armor shield clang
      if (armor === "Suit of Armor") {
        this._spawnSparks(x + (flipX ? -25 : 25), y - 5, "#ffd24c", 14);
      }
      // Earthy dust puff for Leather Tunic
      if (armor === "Leather Tunic") {
        for (let i = 0; i < 8; i++) {
          this.particles.push({
            x: x + (Math.random() - 0.5) * 70,
            y: FLOOR_Y - 10,
            vx: (Math.random() - 0.5) * 90,
            vy: -40 - Math.random() * 55,
            blocks: 2,
            color: i % 2 === 0 ? "#c8844c" : "#f2c86f",
            life: 0.45,
            maxLife: 0.45,
            gravity: 60,
          });
        }
      }
      // Blinding golden comic glints shooting off Nudity censor bar!
      if (armor === "Nudity") {
        this._spawnSparks(x, FLOOR_Y - 40, "#fff299", 18);
      }
    },

    _fireOnce(key, fn) {
      if (this.fired[key]) return;
      this.fired[key] = true;
      fn();
    },

    _updateSequence(dt) {
      this.seqTime += dt;
      const t = this.seqTime;
      const r = this.round;
      const sd = r.stare_down.outcome;
      const bt = r.battle.outcome;
      const mode = r.battle.mode;

      // Timeline:
      // 0.00 - 1.05: ENTRANCE + LIVE ON-SPRITE GEAR ROLL CYCLING
      // 1.05 - 2.25: STARE DOWN
      // 2.25 - 3.85: WEAPON-DRIVEN ATTACK + ARMOR-DRIVEN DEFENSE CLASH
      // 3.85 - 4.70: OUTCOME POSE

      if (t < 1.05) {
        const p = Math.min(1, t / 0.72);
        const ease = 1 - Math.pow(1 - p, 3);
        const hop = Math.abs(Math.sin(p * Math.PI * 2)) * (1 - p) * 20;
        this.player.x = -100 + (PLAYER_HOME_X + 100) * ease;
        this.opponent.x = CANVAS_W + 100 + (OPP_HOME_X - CANVAS_W - 100) * ease;
        this.player.y = FLOOR_Y - hop;
        this.opponent.y = FLOOR_Y - hop;
        this.player.frame = 0;
        this.opponent.frame = 0;

        this._fireOnce("enter_start", () => {
          setBanner("ROLLING GEAR...", "");
          setNarrator("Rolling random weapons and armor right onto your fighters!", "GEAR ROLL");
        });

        // Cycle ACTUAL SPRITE ARMOR & WEAPON layers rapidly every ~85ms!
        const tickBucket = Math.floor(t / 0.085);
        this._fireOnce(`gear_${tickBucket}`, () => {
          if (t < 0.8) {
            sfx.gearTick();
            const pw = ALL_GEAR_WEAPONS[Math.floor(Math.random() * ALL_GEAR_WEAPONS.length)];
            const pa = ALL_GEAR_ARMORS[Math.floor(Math.random() * ALL_GEAR_ARMORS.length)];
            const ow = ALL_GEAR_WEAPONS[Math.floor(Math.random() * ALL_GEAR_WEAPONS.length)];
            const oa = ALL_GEAR_ARMORS[Math.floor(Math.random() * ALL_GEAR_ARMORS.length)];

            // Live on-sprite swap!
            this.player.weapon = pw;
            this.player.armor = pa;
            this.opponent.weapon = ow;
            this.opponent.armor = oa;

            renderFighterHUD("player", { ...r.user, weapon: pw, armor: pa }, false);
            renderFighterHUD("opponent", { ...r.opponent, weapon: ow, armor: oa }, false);
          } else {
            // Snap & lock actual rolled gear right before Stare Down!
            this.player.weapon = r.user.weapon;
            this.player.armor = r.user.armor;
            this.opponent.weapon = r.opponent.weapon;
            this.opponent.armor = r.opponent.armor;
            this.player.y = FLOOR_Y;
            this.opponent.y = FLOOR_Y;
            renderFighterHUD("player", r.user, true);
            renderFighterHUD("opponent", r.opponent, true);

            if (r.user.has_weapon_bonus || r.user.has_armor_bonus) {
              sfx.gearMatch();
              this._spawnSparks(PLAYER_HOME_X, FLOOR_Y - 85, "#ffd24c", 16);
              this._spawnFloatingText(PLAYER_HOME_X, FLOOR_Y - 195, "+3 MATCH!", "#ffd24c", 15);
            }
            if (r.opponent.has_weapon_bonus || r.opponent.has_armor_bonus) {
              this._spawnSparks(OPP_HOME_X, FLOOR_Y - 85, "#ffd24c", 16);
              this._spawnFloatingText(OPP_HOME_X, FLOOR_Y - 195, "+3 MATCH!", "#ffd24c", 15);
            }
          }
        });
      } else if (t < 2.25) {
        this.player.y = FLOOR_Y;
        this.opponent.y = FLOOR_Y;
        this._fireOnce("stare_start", () => {
          this.player.weapon = r.user.weapon;
          this.player.armor = r.user.armor;
          this.opponent.weapon = r.opponent.weapon;
          this.opponent.armor = r.opponent.armor;
          renderFighterHUD("player", r.user, true);
          renderFighterHUD("opponent", r.opponent, true);
          sfx.stareDown(sd);
          this.crowdExcitement = 0.7;

          if (sd === "win") {
            this.player.auraColor = "#ffd24c";
            setBanner("TYPE ADVANTAGE!", "win");
          } else if (sd === "lose") {
            this.opponent.auraColor = "#e84152";
            setBanner("TYPE DISADVANTAGE!", "lose");
          } else {
            this.player.auraColor = "#5ce8ff";
            this.opponent.auraColor = "#5ce8ff";
            setBanner("STARE DOWN: DRAW!", "draw");
          }
          setNarrator(r.stare_down.summary, "STARE DOWN");
          this.flashAlpha = 0.22;
        });

        const lean = Math.sin(Math.min(1, (t - 1.05) / 0.5) * Math.PI) * 20;
        this.player.x = PLAYER_HOME_X + lean;
        this.opponent.x = OPP_HOME_X - lean;
      } else if (t < 3.85) {
        const local = t - 2.25; // 0 .. 1.60
        this._fireOnce("clash_start", () => {
          setBanner("CLASH!", "");
          setNarrator(r.battle.summary, "BATTLE");
          this.crowdExcitement = 1;

          // 100% WEAPON-DRIVEN ATTACK VFX & SFX!
          if (mode === "total_power") {
            sfx.attack(r.user.weapon);
            this._spawnWeaponVfx(r.user.weapon, PLAYER_HOME_X + 55, CANVAS_W / 2, FLOOR_Y - 75);
            this._spawnWeaponVfx(r.opponent.weapon, OPP_HOME_X - 55, CANVAS_W / 2, FLOOR_Y - 75);
          } else if (mode === "user_attack") {
            sfx.attack(r.user.weapon);
            this._spawnWeaponVfx(r.user.weapon, PLAYER_HOME_X + 55, OPP_HOME_X - 25, FLOOR_Y - 75);
          } else {
            sfx.attack(r.opponent.weapon);
            this._spawnWeaponVfx(r.opponent.weapon, OPP_HOME_X - 55, PLAYER_HOME_X + 25, FLOOR_Y - 75);
          }
        });

        if (local < 0.45) {
          const p = local / 0.45;
          const lunge = Math.sin(p * Math.PI);
          if (mode === "user_attack") {
            this.player.frame = 1;
            this.player.x = PLAYER_HOME_X + lunge * 190;
            this.opponent.x = OPP_HOME_X;
            this.opponent.frame = 0;
          } else if (mode === "opponent_attack") {
            this.opponent.frame = 1;
            this.opponent.x = OPP_HOME_X - lunge * 190;
            this.player.x = PLAYER_HOME_X;
            this.player.frame = 0;
          } else {
            this.player.frame = 1;
            this.opponent.frame = 1;
            this.player.x = PLAYER_HOME_X + lunge * 145;
            this.opponent.x = OPP_HOME_X - lunge * 145;
          }
        } else {
          this._fireOnce("clash_impact", () => {
            sfx.hit();
            this.shake = 12;
            this.flashAlpha = 0.35;

            // ARMOR-DRIVEN DEFENSE VFX & SFX!
            if (mode === "user_attack") {
              sfx.armorDefend(r.opponent.armor);
              this._spawnArmorVfx(r.opponent.armor, OPP_HOME_X, FLOOR_Y - 75, true, this.opponent);
              this.opponent.hitFlash = 0.25;
            } else if (mode === "opponent_attack") {
              sfx.armorDefend(r.user.armor);
              this._spawnArmorVfx(r.user.armor, PLAYER_HOME_X, FLOOR_Y - 75, false, this.player);
              this.player.hitFlash = 0.25;
            } else {
              sfx.armorDefend(r.user.armor);
              this._spawnArmorVfx(r.user.armor, PLAYER_HOME_X, FLOOR_Y - 75, false, this.player);
              this._spawnArmorVfx(r.opponent.armor, OPP_HOME_X, FLOOR_Y - 75, true, this.opponent);
              this.player.hitFlash = 0.22;
              this.opponent.hitFlash = 0.22;
            }

            const impactX =
              mode === "user_attack"
                ? OPP_HOME_X - 20
                : mode === "opponent_attack"
                ? PLAYER_HOME_X + 20
                : CANVAS_W / 2;
            const sparkColor =
              bt === "win" ? "#73cd4b" : bt === "lose" ? "#e84152" : "#5ce8ff";
            this._spawnSparks(impactX, FLOOR_Y - 75, sparkColor, 20);

            this._spawnFloatingText(
              PLAYER_HOME_X,
              FLOOR_Y - 190,
              `${r.battle.user_stat_label} ${r.battle.user_stat_value}`,
              bt === "win" ? "#73cd4b" : bt === "lose" ? "#e84152" : "#5ce8ff",
              15
            );
            this._spawnFloatingText(
              OPP_HOME_X,
              FLOOR_Y - 190,
              `${r.battle.opponent_stat_label} ${r.battle.opponent_stat_value}`,
              bt === "lose" ? "#73cd4b" : bt === "win" ? "#e84152" : "#5ce8ff",
              15
            );
          });

          const recoil = Math.sin(Math.min(1, (local - 0.45) / 0.55) * Math.PI);
          if (bt === "win") {
            this.player.frame = 1;
            this.opponent.frame = 2;
            this.player.x = PLAYER_HOME_X;
            this.opponent.x = OPP_HOME_X + recoil * 45;
          } else if (bt === "lose") {
            this.player.frame = 2;
            this.opponent.frame = 1;
            this.player.x = PLAYER_HOME_X - recoil * 45;
            this.opponent.x = OPP_HOME_X;
          } else {
            this.player.frame = 2;
            this.opponent.frame = 2;
            this.player.x = PLAYER_HOME_X - recoil * 30;
            this.opponent.x = OPP_HOME_X + recoil * 30;
          }
        }
      } else if (t < 4.7) {
        this._fireOnce("outcome_pose", () => {
          this._applyFinalBattlePose();
          if (bt === "win") {
            setBanner("VICTORY!", "win");
            sfx.victory();
            this._spawnConfetti(PLAYER_HOME_X, FLOOR_Y - 120, 38);
          } else if (bt === "lose") {
            setBanner("DEFEATED... HOLY GRAIL!", "lose");
            sfx.defeat();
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

    update(dt, nowSec) {
      if (this.mode === "SEQUENCE") {
        this._updateSequence(dt);
      }

      // Snappy chunky pixel breathing bob (steps in exact 5px units!)
      const bobWave = Math.sin(nowSec * 4.2);
      this.player.bobOffset = this.player.frame === 3 ? (bobWave > 0 ? -PX * 2 : 0) : (bobWave > 0.35 ? -PX : 0);
      const oWave = Math.sin(nowSec * 4.2 + 1.4);
      this.opponent.bobOffset = this.opponent.frame === 3 ? (oWave > 0 ? -PX * 2 : 0) : (oWave > 0.35 ? -PX : 0);

      this.shake = Math.max(0, this.shake - dt * 36);
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.8);
      this.player.hitFlash = Math.max(0, this.player.hitFlash - dt);
      this.opponent.hitFlash = Math.max(0, this.opponent.hitFlash - dt);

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

    _composePaperDoll(slug, armor, weapon, frame) {
      spriteCtx.clearRect(0, 0, SPRITE_GRID, SPRITE_GRID);
      const hi = HEAD_INDEX[slug] ?? 0;
      const ai = ARMOR_INDEX[armor] ?? 0;
      const wi = WEAPON_INDEX[weapon] ?? 0;
      const sy = frame * SPRITE_GRID;

      if (images.armorsBack) {
        spriteCtx.drawImage(images.armorsBack, ai * SPRITE_GRID, sy, SPRITE_GRID, SPRITE_GRID, 0, 0, SPRITE_GRID, SPRITE_GRID);
      }
      if (images.armorsFront) {
        spriteCtx.drawImage(images.armorsFront, ai * SPRITE_GRID, sy, SPRITE_GRID, SPRITE_GRID, 0, 0, SPRITE_GRID, SPRITE_GRID);
      }
      if (images.heads) {
        spriteCtx.drawImage(images.heads, hi * SPRITE_GRID, sy, SPRITE_GRID, SPRITE_GRID, 0, 0, SPRITE_GRID, SPRITE_GRID);
      }
      if (images.weapons) {
        spriteCtx.drawImage(images.weapons, wi * SPRITE_GRID, sy, SPRITE_GRID, SPRITE_GRID, 0, 0, SPRITE_GRID, SPRITE_GRID);
      }
    },

    _drawAnimatedColosseumExtras(nowSec) {
      // 1. Cheering chunky pixel crowd in recessed dark tiers!
      const speed = 3.5 + this.crowdExcitement * 7.5;
      for (const s of CROWD_SPECTATORS) {
        const wave = Math.sin(nowSec * speed + s.phase);
        const hop = wave > (this.crowdExcitement > 0.6 ? 0.0 : 0.65) ? -1 : 0;
        const y = s.ly + hop;
        // Head + shirt
        fillLogicalRect(s.lx, y - 2, 2, 2, s.skin);
        fillLogicalRect(s.lx - 1, y, 4, 3, s.shirt);
        if (hop < 0 && this.crowdExcitement > 0.6) {
          // Raised cheering pixel arms!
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
        // Tiny drifting pixel ember
        const emberY = 44 - ((Math.floor(nowSec * 6) + idx * 2) % 5);
        const emberX = tx + ((Math.floor(nowSec * 4) + idx) % 3);
        fillLogicalRect(emberX, emberY, 1, 1, "#ffd24c");
      });
    },

    _drawFighter(fighter, flipX, alphaOverride = 1) {
      if (!fighter.visible || !fighter.slug) return;
      const cx = snapPx(fighter.x);
      const baseY = snapPx(fighter.y + (fighter.bobOffset || 0));

      // Chunky pixel-grid contact shadow on the sandy floor
      if (alphaOverride === 1) {
        const shadowW = 18;
        fillLogicalRect(cx / PX - shadowW / 2, FLOOR_Y / PX - 4, shadowW, 2, "rgba(35, 23, 18, 0.28)");
        fillLogicalRect(cx / PX - (shadowW - 4) / 2, FLOOR_Y / PX - 5, shadowW - 4, 1, "rgba(35, 23, 18, 0.18)");
      }

      // Chunky stare-down / outcome aura ring
      if (fighter.auraColor && alphaOverride === 1) {
        const pulse = Math.sin(performance.now() * 0.009) > 0 ? 1 : 0;
        const ax = Math.round(cx / PX) - 11 - pulse;
        const ay = Math.round(baseY / PX) - 29 - pulse;
        ctx.save();
        ctx.globalAlpha = 0.24;
        fillLogicalRect(ax, ay + 2, 22 + pulse * 2, 25 + pulse * 2, fighter.auraColor);
        fillLogicalRect(ax + 2, ay, 18 + pulse * 2, 29 + pulse * 2, fighter.auraColor);
        ctx.restore();
      }

      // Composite all 4 modular layers (armors_back -> armors_front -> head -> weapon)
      this._composePaperDoll(fighter.slug, fighter.armor, fighter.weapon, fighter.frame);

      ctx.save();
      ctx.globalAlpha = alphaOverride;
      ctx.translate(cx, baseY);
      if (flipX) ctx.scale(-1, 1);

      // Anchor logical center x=17 and foot baseline y=33 cleanly to (cx, baseY)!
      const drawX = -17 * PX;
      const drawY = -33 * PX;
      ctx.drawImage(spriteCanvas, 0, 0, SPRITE_GRID, SPRITE_GRID, drawX, drawY, DRAW_SIZE, DRAW_SIZE);

      // Crisp silhouette white hit-flash over the FULL composed paper doll!
      if (fighter.hitFlash > 0 && alphaOverride === 1) {
        flashCtx.clearRect(0, 0, SPRITE_GRID, SPRITE_GRID);
        flashCtx.globalCompositeOperation = "source-over";
        flashCtx.drawImage(spriteCanvas, 0, 0);
        flashCtx.globalCompositeOperation = "source-in";
        flashCtx.fillStyle = "#ffffff";
        flashCtx.fillRect(0, 0, SPRITE_GRID, SPRITE_GRID);
        flashCtx.globalCompositeOperation = "source-over";

        ctx.globalAlpha = Math.min(0.85, fighter.hitFlash * 3.8);
        ctx.drawImage(flashCanvas, 0, 0, SPRITE_GRID, SPRITE_GRID, drawX, drawY, DRAW_SIZE, DRAW_SIZE);
      }
      ctx.restore();

      // Always draw crisp UN-MIRRORED "CENSORED" text over Nudity waist bar on BOTH sides!
      if (fighter.armor === "Nudity" && alphaOverride === 1) {
        const [bdx, bdy] = BODY_OFFSETS[fighter.frame] || [0, 0];
        const barLx = 9 + bdx;   // logical x in 36x36 tile (bx - 3 where bx = 12 + bdx)
        const barLy = 24 + bdy;  // logical y in 36x36 tile (by + 6 where by = 18 + bdy)
        const barW = 16 * PX;    // 80px
        const barH = 5 * PX;     // 25px
        const screenX = flipX
          ? cx + (17 - (barLx + 16)) * PX
          : cx + (barLx - 17) * PX;
        const screenY = baseY + (barLy - 33) * PX;

        ctx.save();
        ctx.fillStyle = "#111116";
        ctx.fillRect(screenX, screenY, barW, barH);
        ctx.fillStyle = fighter.hitFlash > 0.08 ? "#fff299" : "#ffffff";
        ctx.font = 'bold 9px "Press Start 2P", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("CENSORED", screenX + barW / 2, screenY + barH / 2 + 1);
        ctx.restore();
      }
    },

    _drawWeaponVfx(v) {
      const p = Math.min(1, v.t / v.duration);
      const x = snapPx(v.fromX + (v.toX - v.fromX) * p) / PX;
      const y = snapPx(v.y) / PX;
      const d = v.dir;

      ctx.save();
      if (v.weapon === "sword") {
        // Chunky crescent blade wave
        fillLogicalRect(x + d * 2, y - 6, 2, 12, "#ffffff");
        fillLogicalRect(x, y - 8, 2, 3, "#ffd24c");
        fillLogicalRect(x, y + 5, 2, 3, "#ffd24c");
        fillLogicalRect(x - d * 2, y - 5, 2, 10, "#96a6b8");
      } else if (v.weapon === "bow") {
        // Chunky pixel arrow flying straight!
        fillLogicalRect(x - 5, y, 10, 1, "#c8844c");
        fillLogicalRect(x + (d > 0 ? 4 : -6), y - 1, 2, 3, "#f0f6fc");
        fillLogicalRect(x + (d > 0 ? -6 : 4), y - 1, 2, 1, "#e84152");
        fillLogicalRect(x + (d > 0 ? -6 : 4), y + 1, 2, 1, "#e84152");
      } else if (v.weapon === "magic wand") {
        // Chunky cyan arcane bolt + yellow trailing stars
        fillLogicalRect(x - 3, y - 3, 6, 6, "#5ce8ff");
        fillLogicalRect(x - 2, y - 2, 4, 4, "#ffffff");
        fillLogicalRect(x - d * 5, y - 4, 2, 2, "#fff299");
        fillLogicalRect(x - d * 6, y + 2, 2, 2, "#5ce8ff");
      } else if (v.weapon === "lute") {
        // Chunky dancing music notes!
        fillLogicalRect(x - 2, y - 4, 1, 6, "#ffd24c");
        fillLogicalRect(x - 4, y + 1, 3, 2, "#ffd24c");
        fillLogicalRect(x - 2, y - 4, 4, 1, "#fff299");
        fillLogicalRect(x + 3, y - 6, 1, 6, "#e052b8");
        fillLogicalRect(x + 1, y - 1, 3, 2, "#e052b8");
      } else if (v.weapon === "dagger") {
        // Crimson pixel X-slash!
        for (let i = -4; i <= 4; i++) {
          fillLogicalRect(x + i, y + i, 2, 2, "#e84152");
          fillLogicalRect(x + i, y - i, 2, 2, "#ffffff");
        }
      } else if (v.weapon === "Crystal Ball") {
        // Expanding chunky square/diamond psi ring
        const r = Math.round(3 + p * 7);
        fillLogicalRect(x - r, y - r, r * 2, 1, "#c98cff");
        fillLogicalRect(x - r, y + r, r * 2, 1, "#c98cff");
        fillLogicalRect(x - r, y - r, 1, r * 2, "#5ce8ff");
        fillLogicalRect(x + r, y - r, 1, r * 2, "#5ce8ff");
      } else {
        // Empty Handed chunky golden "POW!" block starburst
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
      const lx = Math.round(snapPx(v.x) / PX);
      const ly = Math.round(snapPx(v.y) / PX);
      const alpha = Math.max(0, 1 - p);

      ctx.save();
      ctx.globalAlpha = alpha;
      if (v.armor === "Suit of Armor") {
        // Bold silver & gold shield-clang barrier arc!
        const sx = lx + (v.flipX ? -9 : 7);
        fillLogicalRect(sx, ly - 10, 2, 18, "#ffffff");
        fillLogicalRect(sx + (v.flipX ? -2 : 2), ly - 8, 2, 14, "#ffd24c");
      } else if (v.armor === "Magic Robes") {
        // Chunky cyan arcane ward dome!
        const r = 11 + Math.round(p * 3);
        fillLogicalRect(lx - r, ly - 12, 2, 24, "#5ce8ff");
        fillLogicalRect(lx + r - 2, ly - 12, 2, 24, "#5ce8ff");
        fillLogicalRect(lx - r + 2, ly - 14, (r - 2) * 2, 2, "#c9fbff");
        fillLogicalRect(lx - r + 2, ly + 12, (r - 2) * 2, 2, "#1fb5d9");
      } else if (v.armor === "Fine Clothes") {
        // Glittering gold/white pixel diamond sparkles!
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
        // Violet diamond mystic barrier!
        const r = 8 + Math.round(p * 8);
        for (let i = 0; i <= r; i++) {
          fillLogicalRect(lx + i, ly - (r - i), 1, 1, "#c98cff");
          fillLogicalRect(lx - i, ly - (r - i), 1, 1, "#c98cff");
          fillLogicalRect(lx + i, ly + (r - i), 1, 1, "#5ce8ff");
          fillLogicalRect(lx - i, ly + (r - i), 1, 1, "#5ce8ff");
        }
      } else if (v.armor === "Nudity") {
        // Hilarious blinding white/gold censor-bar glint crosses!
        const gx = lx;
        const gy = ly + 10;
        const span = 5 + Math.round(p * 7);
        fillLogicalRect(gx - span, gy, span * 2, 1, "#ffffff");
        fillLogicalRect(gx, gy - span, 1, span * 2, "#fff299");
      }
      ctx.restore();
    },

    render(nowSec) {
      ctx.save();
      if (this.shake > 0.2) {
        const sx = Math.round(((Math.random() - 0.5) * this.shake * 2) / PX) * PX;
        const sy = Math.round(((Math.random() - 0.5) * this.shake * 1.4) / PX) * PX;
        ctx.translate(sx, sy);
      }

      // 1. Bright Chunky Pixel Colosseum Backdrop
      if (images.arena) {
        ctx.drawImage(images.arena, 0, 0, CANVAS_W, CANVAS_H);
      } else {
        ctx.fillStyle = "#6bc4ff";
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }

      // 2. Animated Pixel Torches & Cheering Crowd
      this._drawAnimatedColosseumExtras(nowSec);

      // 3. Center prompt / VS emblem
      if (this.mode === "IDLE") {
        ctx.save();
        ctx.font = '18px "Press Start 2P", monospace';
        ctx.textAlign = "center";
        ctx.strokeStyle = "#231712";
        ctx.lineWidth = 7;
        ctx.strokeText("PICK A FIGHTER", OPP_HOME_X - 25, 210);
        ctx.fillStyle = "#ffd24c";
        ctx.fillText("PICK A FIGHTER", OPP_HOME_X - 25, 210);
        ctx.restore();
      } else if (this.mode === "SEQUENCE" && this.seqTime >= 1.05 && this.seqTime < 2.25) {
        ctx.save();
        ctx.font = '46px "Press Start 2P", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeStyle = "#231712";
        ctx.lineWidth = 11;
        ctx.strokeText("VS", CANVAS_W / 2, 230);
        ctx.fillStyle = "#ffd24c";
        ctx.fillText("VS", CANVAS_W / 2, 230);
        ctx.restore();
      }

      // 4. Hooded Cloak shadow-clone afterimages
      for (const a of this.afterimages) {
        this._drawFighter(a, a.flipX, Math.max(0, (a.life / a.maxLife) * 0.48));
      }

      // 5. Modular 343-Combo Paper-Doll Fighters
      this._drawFighter(this.player, false, 1);
      this._drawFighter(this.opponent, true, 1);

      // 6. Weapon-Driven & Armor-Driven Chunky Pixel VFX
      for (const v of this.weaponVfx) this._drawWeaponVfx(v);
      for (const v of this.armorVfx) this._drawArmorVfx(v);

      // 7. Chunky Integer-Grid Particles (exact 5px / 10px blocks!)
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        fillLogicalRect(Math.round(p.x / PX), Math.round(p.y / PX), p.blocks, p.blocks, p.color);
        ctx.restore();
      }

      // 8. Floating Stat & Match Popups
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
