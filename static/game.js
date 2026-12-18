/* Battle Dome — Retro 2D Canvas Engine & Game Controller */

(() => {
  const FRAME_SIZE = 128;
  const CANVAS_W = 960;
  const CANVAS_H = 440;
  const FLOOR_Y = 398;
  const DRAW_SCALE = 1.65;
  const DRAW_SIZE = FRAME_SIZE * DRAW_SCALE; // ~211px tall

  const PLAYER_HOME_X = 250;
  const OPP_HOME_X = 710;

  const ALL_GEAR_WEAPONS = [
    "sword",
    "bow",
    "magic wand",
    "lute",
    "dagger",
    "Crystal Ball",
    "Empty Handed",
  ];
  const ALL_GEAR_ARMORS = [
    "Suit of Armor",
    "Leather Tunic",
    "Magic Robes",
    "Fine Clothes",
    "Hooded Cloak",
    "Clairvoyant Shawl",
    "Nudity",
  ];

  const CLASS_COLORS = {
    knight: "#e2e8f0",
    ranger: "#4ade80",
    wizard: "#38bdf8",
    bard: "#f472b6",
    rogue: "#e94560",
    psychic: "#c084fc",
    naked_man: "#f6c453",
  };

  // Exact censor bar [x, y, w, h] inside each 128x128 naked_man_sheet.png frame
  const NAKED_MAN_BAR_RECTS = [
    [34, 76, 49, 18],
    [28, 77, 50, 17],
    [43, 75, 49, 17],
    [43, 76, 49, 17],
  ];

  // Offscreen scratch canvas so hit-flash masks strictly to sprite silhouette pixels
  const flashCanvas = document.createElement("canvas");
  flashCanvas.width = FRAME_SIZE;
  flashCanvas.height = FRAME_SIZE;
  const flashCtx = flashCanvas.getContext("2d");
  flashCtx.imageSmoothingEnabled = false;

  function formatGearName(name) {
    if (!name) return "---";
    return name
      .split(" ")
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
      .join(" ");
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
    warriors: {},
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

  // --- Arena 60 FPS Canvas Engine ---
  const engine = {
    mode: "IDLE", // IDLE | SEQUENCE | HOLD
    seqTime: 0,
    lastTs: 0,
    shake: 0,
    flashAlpha: 0,
    particles: [],
    floatingTexts: [],
    vfxEffects: [],
    fired: {},
    round: null,
    onSequenceDone: null,

    player: {
      slug: "knight",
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
      this.particles = [];
      this.floatingTexts = [];
      this.vfxEffects = [];
      this.fired = {};
      this.round = null;
      this.onSequenceDone = null;

      this.player = {
        slug: previewSlug || hoveredSlug || "knight",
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
        x: OPP_HOME_X,
        y: FLOOR_Y,
        frame: 0,
        hitFlash: 0,
        auraColor: null,
        visible: false,
        bobOffset: 0,
      };
    },

    startBattleSequence(round, onDone) {
      this.round = round;
      this.onSequenceDone = onDone;
      this.mode = "SEQUENCE";
      this.seqTime = 0;
      this.fired = {};
      this.particles = [];
      this.floatingTexts = [];
      this.vfxEffects = [];
      this.shake = 0;
      this.flashAlpha = 0;

      this.player = {
        slug: round.user.slug,
        x: -120,
        y: FLOOR_Y,
        frame: 0,
        hitFlash: 0,
        auraColor: null,
        visible: true,
        bobOffset: 0,
      };
      this.opponent = {
        slug: round.opponent.slug,
        x: CANVAS_W + 120,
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
      this._applyFinalBattlePose();
      this.mode = "HOLD";
      this.shake = 0;
      this.flashAlpha = 0;
      this.vfxEffects = [];
      const r = this.round;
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
      this.vfxEffects = [];

      if (finalOutcome === "win") {
        this.player.frame = 3;
        this.opponent.frame = 2;
        this.player.auraColor = "#4ade80";
        this._spawnConfetti(PLAYER_HOME_X, FLOOR_Y - 120, 42);
      } else if (finalOutcome === "lose") {
        this.player.frame = 2;
        this.opponent.frame = 3;
        this.opponent.auraColor = "#e94560";
        this._spawnConfetti(OPP_HOME_X, FLOOR_Y - 120, 32);
      } else {
        this.player.frame = 0;
        this.opponent.frame = 0;
        this.player.auraColor = "#60a5fa";
        this.opponent.auraColor = "#60a5fa";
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
        this.player.auraColor = "#4ade80";
        this.opponent.auraColor = null;
      } else if (outcome === "lose") {
        this.player.frame = 2;
        this.opponent.frame = 3;
        this.player.auraColor = null;
        this.opponent.auraColor = "#e94560";
      } else {
        this.player.frame = 0;
        this.opponent.frame = 0;
        this.player.auraColor = "#60a5fa";
        this.opponent.auraColor = "#60a5fa";
      }
    },

    _spawnSparks(x, y, color, count = 18) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 110 + Math.random() * 240;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          size: 4 + Math.floor(Math.random() * 5),
          color: i % 3 === 0 ? "#ffffff" : color,
          life: 0.4 + Math.random() * 0.3,
          maxLife: 0.7,
          gravity: 480,
        });
      }
    },

    _spawnConfetti(x, y, count = 30) {
      const palette = ["#f6c453", "#4ade80", "#e94560", "#60a5fa", "#fef08a", "#ffffff"];
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: x + (Math.random() - 0.5) * 140,
          y: y + (Math.random() - 0.5) * 40,
          vx: (Math.random() - 0.5) * 200,
          vy: -140 - Math.random() * 220,
          size: 6 + Math.floor(Math.random() * 4),
          color: palette[i % palette.length],
          life: 1.1 + Math.random() * 0.6,
          maxLife: 1.7,
          gravity: 340,
        });
      }
    },

    _spawnFloatingText(x, y, text, color = "#f6c453", size = 18) {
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

    _spawnClassVfx(slug, fromX, toX, y) {
      const dir = toX >= fromX ? 1 : -1;
      const color = CLASS_COLORS[slug] || "#f6c453";
      this.vfxEffects.push({
        slug,
        fromX,
        toX,
        y,
        dir,
        color,
        t: 0,
        duration: 0.42,
      });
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
      // 0.00 - 0.80: ENTRANCE + rapid gear roll
      // 0.80 - 2.05: STARE DOWN
      // 2.05 - 3.55: BATTLE CLASH (lunge + VFX + impact + stat popup)
      // 3.55 - 4.45: OUTCOME pose

      if (t < 0.8) {
        const p = Math.min(1, t / 0.72);
        const ease = 1 - Math.pow(1 - p, 3);
        this.player.x = -120 + (PLAYER_HOME_X + 120) * ease;
        this.opponent.x = CANVAS_W + 120 + (OPP_HOME_X - CANVAS_W - 120) * ease;
        this.player.frame = 0;
        this.opponent.frame = 0;

        this._fireOnce("enter_start", () => {
          setBanner("ROLLING GEAR...", "");
          setNarrator("Rolling random weapons and armor for both fighters...", "GEAR ROLL");
        });

        // Tick gear roll visually every ~75ms
        const tickBucket = Math.floor(t / 0.08);
        this._fireOnce(`gear_${tickBucket}`, () => {
          if (t < 0.65) {
            sfx.gearTick();
            renderFighterHUD(
              "player",
              {
                ...r.user,
                weapon: ALL_GEAR_WEAPONS[Math.floor(Math.random() * ALL_GEAR_WEAPONS.length)],
                armor: ALL_GEAR_ARMORS[Math.floor(Math.random() * ALL_GEAR_ARMORS.length)],
              },
              false
            );
            renderFighterHUD(
              "opponent",
              {
                ...r.opponent,
                weapon: ALL_GEAR_WEAPONS[Math.floor(Math.random() * ALL_GEAR_WEAPONS.length)],
                armor: ALL_GEAR_ARMORS[Math.floor(Math.random() * ALL_GEAR_ARMORS.length)],
              },
              false
            );
          }
        });
      } else if (t < 2.05) {
        this.player.x = PLAYER_HOME_X;
        this.opponent.x = OPP_HOME_X;
        this._fireOnce("gear_lock", () => {
          renderFighterHUD("player", r.user, true);
          renderFighterHUD("opponent", r.opponent, true);
          if (r.user.has_weapon_bonus || r.user.has_armor_bonus) {
            sfx.gearMatch();
          }
          sfx.stareDown(sd);

          if (sd === "win") {
            this.player.auraColor = "#f6c453";
            setBanner("TYPE ADVANTAGE!", "win");
          } else if (sd === "lose") {
            this.opponent.auraColor = "#e94560";
            setBanner("TYPE DISADVANTAGE!", "lose");
          } else {
            this.player.auraColor = "#60a5fa";
            this.opponent.auraColor = "#60a5fa";
            setBanner("STARE DOWN: DRAW!", "draw");
          }
          setNarrator(r.stare_down.summary, "STARE DOWN");
          this.flashAlpha = 0.28;
        });

        // Dramatic lean-in during stare down
        const lean = Math.sin(Math.min(1, (t - 0.8) / 0.5) * Math.PI) * 18;
        this.player.x = PLAYER_HOME_X + lean;
        this.opponent.x = OPP_HOME_X - lean;
      } else if (t < 3.55) {
        const local = t - 2.05; // 0 .. 1.50
        this._fireOnce("clash_start", () => {
          setBanner("CLASH!", "");
          setNarrator(r.battle.summary, "BATTLE");
          const attackerSlug =
            mode === "opponent_attack" ? r.opponent.slug : r.user.slug;
          sfx.attack(attackerSlug);
          if (mode === "total_power") {
            this._spawnClassVfx(r.user.slug, PLAYER_HOME_X + 60, CANVAS_W / 2, FLOOR_Y - 105);
            this._spawnClassVfx(r.opponent.slug, OPP_HOME_X - 60, CANVAS_W / 2, FLOOR_Y - 105);
          } else if (mode === "user_attack") {
            this._spawnClassVfx(r.user.slug, PLAYER_HOME_X + 60, OPP_HOME_X - 30, FLOOR_Y - 105);
          } else {
            this._spawnClassVfx(r.opponent.slug, OPP_HOME_X - 60, PLAYER_HOME_X + 30, FLOOR_Y - 105);
          }
        });

        // Phase 2a: Lunge (0 .. 0.45)
        if (local < 0.45) {
          const p = local / 0.45;
          const lunge = Math.sin(p * Math.PI);
          if (mode === "user_attack") {
            this.player.frame = 1;
            this.player.x = PLAYER_HOME_X + lunge * 195;
            this.opponent.x = OPP_HOME_X;
            this.opponent.frame = 0;
          } else if (mode === "opponent_attack") {
            this.opponent.frame = 1;
            this.opponent.x = OPP_HOME_X - lunge * 195;
            this.player.x = PLAYER_HOME_X;
            this.player.frame = 0;
          } else {
            this.player.frame = 1;
            this.opponent.frame = 1;
            this.player.x = PLAYER_HOME_X + lunge * 145;
            this.opponent.x = OPP_HOME_X - lunge * 145;
          }
        } else {
          // Phase 2b: Impact + knockback + stat popups
          this._fireOnce("clash_impact", () => {
            sfx.hit();
            this.shake = 14;
            this.flashAlpha = 0.45;
            const impactX =
              mode === "user_attack"
                ? OPP_HOME_X - 20
                : mode === "opponent_attack"
                ? PLAYER_HOME_X + 20
                : CANVAS_W / 2;
            const sparkColor =
              bt === "win" ? "#4ade80" : bt === "lose" ? "#e94560" : "#60a5fa";
            this._spawnSparks(impactX, FLOOR_Y - 105, sparkColor, 26);

            // Flash + knockback on defender(s)
            if (mode === "user_attack") {
              this.opponent.hitFlash = 0.25;
            } else if (mode === "opponent_attack") {
              this.player.hitFlash = 0.25;
            } else {
              this.player.hitFlash = 0.22;
              this.opponent.hitFlash = 0.22;
            }

            // Stat comparison callouts
            this._spawnFloatingText(
              PLAYER_HOME_X,
              FLOOR_Y - 210,
              `${r.battle.user_stat_label} ${r.battle.user_stat_value}`,
              bt === "win" ? "#4ade80" : bt === "lose" ? "#e94560" : "#60a5fa",
              16
            );
            this._spawnFloatingText(
              OPP_HOME_X,
              FLOOR_Y - 210,
              `${r.battle.opponent_stat_label} ${r.battle.opponent_stat_value}`,
              bt === "lose" ? "#4ade80" : bt === "win" ? "#e94560" : "#60a5fa",
              16
            );
          });

          const recoil = Math.sin(Math.min(1, (local - 0.45) / 0.55) * Math.PI);
          if (bt === "win") {
            this.player.frame = 1;
            this.opponent.frame = 2;
            this.player.x = PLAYER_HOME_X;
            this.opponent.x = OPP_HOME_X + recoil * 48;
          } else if (bt === "lose") {
            this.player.frame = 2;
            this.opponent.frame = 1;
            this.player.x = PLAYER_HOME_X - recoil * 48;
            this.opponent.x = OPP_HOME_X;
          } else {
            this.player.frame = 2;
            this.opponent.frame = 2;
            this.player.x = PLAYER_HOME_X - recoil * 34;
            this.opponent.x = OPP_HOME_X + recoil * 34;
          }
        }
      } else if (t < 4.45) {
        this._fireOnce("outcome_pose", () => {
          this._applyFinalBattlePose();
          if (bt === "win") {
            setBanner("VICTORY!", "win");
            sfx.victory();
            this._spawnConfetti(PLAYER_HOME_X, FLOOR_Y - 130, 44);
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

      // Gentle idle breathing bob
      this.player.bobOffset = Math.sin(nowSec * 3.6) * (this.player.frame === 3 ? 7 : 3);
      this.opponent.bobOffset = Math.sin(nowSec * 3.6 + 1.2) * (this.opponent.frame === 3 ? 7 : 3);

      // Decay screen shake & hit flashes
      this.shake = Math.max(0, this.shake - dt * 38);
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.6);
      this.player.hitFlash = Math.max(0, this.player.hitFlash - dt);
      this.opponent.hitFlash = Math.max(0, this.opponent.hitFlash - dt);

      // Update particles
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

      // Update VFX
      for (let i = this.vfxEffects.length - 1; i >= 0; i--) {
        const v = this.vfxEffects[i];
        v.t += dt;
        if (v.t >= v.duration) this.vfxEffects.splice(i, 1);
      }

      // Update floating texts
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

    _drawFighter(fighter, flipX) {
      if (!fighter.visible || !fighter.slug) return;
      const sheet = images.warriors[fighter.slug];
      const bob = fighter.frame === 3 ? -Math.abs(fighter.bobOffset) * 1.8 : fighter.bobOffset;
      const cx = Math.round(fighter.x);
      const baseY = Math.round(fighter.y + bob);

      // Ground contact shadow
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
      ctx.beginPath();
      ctx.ellipse(cx, FLOOR_Y - 4, 52, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Aura ring behind fighter
      if (fighter.auraColor) {
        ctx.save();
        ctx.globalAlpha = 0.28 + Math.sin(performance.now() * 0.008) * 0.08;
        ctx.fillStyle = fighter.auraColor;
        ctx.beginPath();
        ctx.ellipse(cx, baseY - 96, 68, 92, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (sheet) {
        ctx.save();
        ctx.translate(cx, baseY);
        if (flipX) ctx.scale(-1, 1);
        const sx = fighter.frame * FRAME_SIZE;
        ctx.drawImage(
          sheet,
          sx,
          0,
          FRAME_SIZE,
          FRAME_SIZE,
          -DRAW_SIZE / 2,
          -DRAW_SIZE,
          DRAW_SIZE,
          DRAW_SIZE
        );

        // White silhouette hit-flash using offscreen canvas (never covers bounding box)
        if (fighter.hitFlash > 0) {
          flashCtx.clearRect(0, 0, FRAME_SIZE, FRAME_SIZE);
          flashCtx.globalCompositeOperation = "source-over";
          flashCtx.drawImage(
            sheet,
            sx,
            0,
            FRAME_SIZE,
            FRAME_SIZE,
            0,
            0,
            FRAME_SIZE,
            FRAME_SIZE
          );
          flashCtx.globalCompositeOperation = "source-in";
          flashCtx.fillStyle = "#ffffff";
          flashCtx.fillRect(0, 0, FRAME_SIZE, FRAME_SIZE);
          flashCtx.globalCompositeOperation = "source-over";

          ctx.globalAlpha = Math.min(0.82, fighter.hitFlash * 3.5);
          ctx.drawImage(
            flashCanvas,
            0,
            0,
            FRAME_SIZE,
            FRAME_SIZE,
            -DRAW_SIZE / 2,
            -DRAW_SIZE,
            DRAW_SIZE,
            DRAW_SIZE
          );
          ctx.globalAlpha = 1;
        }
        ctx.restore();

        // Keep "CENSORED" readable (un-mirrored) when CPU is Naked Man
        if (flipX && fighter.slug === "naked_man") {
          const rect = NAKED_MAN_BAR_RECTS[fighter.frame];
          if (rect) {
            const [rx, ry, rw, rh] = rect;
            const barW = rw * DRAW_SCALE;
            const barH = rh * DRAW_SCALE;
            const mirroredX = cx + (FRAME_SIZE / 2 - (rx + rw)) * DRAW_SCALE;
            const barY = baseY - (FRAME_SIZE - ry) * DRAW_SCALE;
            ctx.save();
            ctx.fillStyle = "#000000";
            ctx.fillRect(Math.round(mirroredX), Math.round(barY), Math.round(barW), Math.round(barH));
            ctx.fillStyle = fighter.hitFlash > 0.08 ? "#fef08a" : "#ffffff";
            ctx.font = 'bold 14px "VT323", monospace';
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.save();
            ctx.translate(mirroredX + barW / 2, barY + barH / 2 + 1);
            ctx.scale(0.86, 1.4);
            ctx.fillText("CENSORED", 0, 0);
            ctx.restore();
            ctx.restore();
          }
        }
      }
    },

    _drawVfx(v) {
      const p = Math.min(1, v.t / v.duration);
      const x = v.fromX + (v.toX - v.fromX) * p;
      const y = v.y;
      ctx.save();
      ctx.translate(x, y);
      if (v.dir < 0) ctx.scale(-1, 1);

      if (v.slug === "knight") {
        // Silver crescent slash arc
        ctx.strokeStyle = "#f8fafc";
        ctx.lineWidth = 10 * (1 - p * 0.5);
        ctx.beginPath();
        ctx.arc(0, 0, 44, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
        ctx.strokeStyle = "#f6c453";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(6, 0, 48, -Math.PI * 0.4, Math.PI * 0.4);
        ctx.stroke();
      } else if (v.slug === "ranger") {
        // Speeding pixel arrow
        ctx.fillStyle = "#d9a066";
        ctx.fillRect(-34, -3, 60, 6);
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(24, -7, 14, 14);
        ctx.fillStyle = "#4ade80";
        ctx.fillRect(-40, -9, 12, 6);
        ctx.fillRect(-40, 3, 12, 6);
      } else if (v.slug === "wizard") {
        // Glowing arcane bolt
        ctx.fillStyle = "rgba(56, 189, 248, 0.5)";
        ctx.fillRect(-26, -20, 44, 40);
        ctx.fillStyle = "#e0f2fe";
        ctx.fillRect(-14, -10, 26, 20);
        ctx.fillStyle = "#fef08a";
        ctx.fillRect(-6, -28, 8, 8);
        ctx.fillRect(-28, 12, 8, 8);
      } else if (v.slug === "bard") {
        // Pixel music notes
        ctx.fillStyle = "#f472b6";
        ctx.fillRect(-12, -16, 10, 24);
        ctx.fillRect(-20, 4, 14, 10);
        ctx.fillRect(-2, -16, 18, 6);
        ctx.fillStyle = "#f6c453";
        ctx.fillRect(14, -28, 8, 20);
        ctx.fillRect(8, -12, 12, 8);
      } else if (v.slug === "rogue") {
        // Crimson X-slash
        ctx.strokeStyle = "#e94560";
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(-28, -28);
        ctx.lineTo(28, 28);
        ctx.moveTo(28, -28);
        ctx.lineTo(-28, 28);
        ctx.stroke();
      } else if (v.slug === "psychic") {
        // Expanding psi rings
        const r1 = 18 + p * 54;
        ctx.strokeStyle = "#c084fc";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, r1, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "#67e8f9";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, r1 * 0.65, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Naked Man comic POW starburst!
        ctx.fillStyle = "#f6c453";
        ctx.beginPath();
        for (let i = 0; i < 12; i++) {
          const rad = i % 2 === 0 ? 42 : 20;
          const a = (i * Math.PI) / 6 + p * 2.5;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#111827";
        ctx.font = 'bold 12px "Press Start 2P", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("POW!", 0, 0);
      }

      ctx.restore();
    },

    render() {
      ctx.save();
      if (this.shake > 0.2) {
        const sx = (Math.random() - 0.5) * this.shake * 2;
        const sy = (Math.random() - 0.5) * this.shake * 1.4;
        ctx.translate(Math.round(sx), Math.round(sy));
      }

      // Arena Background
      if (images.arena) {
        ctx.drawImage(images.arena, 0, 0, CANVAS_W, CANVAS_H);
      } else {
        const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
        grad.addColorStop(0, "#1e1233");
        grad.addColorStop(0.65, "#4c1d3d");
        grad.addColorStop(1, "#3b2c1e");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }

      // Center VS emblem during IDLE or early STARE_DOWN
      if (this.mode === "IDLE") {
        ctx.save();
        ctx.font = '20px "Press Start 2P", monospace';
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(246, 196, 83, 0.9)";
        ctx.strokeStyle = "#09060e";
        ctx.lineWidth = 6;
        const label = "PICK A FIGHTER";
        ctx.strokeText(label, OPP_HOME_X - 40, 210);
        ctx.fillText(label, OPP_HOME_X - 40, 210);
        ctx.restore();
      } else if (this.mode === "SEQUENCE" && this.seqTime >= 0.8 && this.seqTime < 2.05) {
        ctx.save();
        ctx.font = '44px "Press Start 2P", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeStyle = "#09060e";
        ctx.lineWidth = 10;
        ctx.strokeText("VS", CANVAS_W / 2, 225);
        ctx.fillStyle = "#f6c453";
        ctx.fillText("VS", CANVAS_W / 2, 225);
        ctx.restore();
      }

      // Draw Fighters
      this._drawFighter(this.player, false);
      this._drawFighter(this.opponent, true);

      // Draw VFX
      for (const v of this.vfxEffects) this._drawVfx(v);

      // Draw Particles
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        ctx.restore();
      }

      // Draw Floating Texts
      for (const f of this.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (f.life / f.maxLife) * 1.4);
        ctx.font = `${f.size}px "Press Start 2P", monospace`;
        ctx.textAlign = "center";
        ctx.strokeStyle = "#09060e";
        ctx.lineWidth = 6;
        ctx.strokeText(f.text, Math.round(f.x), Math.round(f.y));
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
        ctx.restore();
      }

      // Impact Flash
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
      this.update(dt, ts / 1000);
      this.render();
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
        engine.player.slug = w.slug;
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

      // Reveal cups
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

      const preloadPromises = [
        loadImage("/static/assets/arena_bg.png").then((img) => {
          images.arena = img;
        }),
        loadImage("/static/assets/sprites/grail_sheet.png").then((img) => {
          images.grail = img;
        }),
        ...roster.map((w) =>
          loadImage(w.sprite_url).then((img) => {
            images.warriors[w.slug] = img;
          })
        ),
      ];
      await Promise.all(preloadPromises);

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
