"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useReducedMotion } from "../useReducedMotion";
import { crispScale, drawFrame } from "./draw";
import { PetEngine } from "./engine";
import { clamp } from "./physics";
import {
  FEED_EVENT,
  PAT_EVENT,
  THROW_BALL_EVENT,
  ASSISTANT_BUBBLE_SELECTOR,
  ASSISTANT_DISMISS_EVENT,
  ASSISTANT_MOOD_EVENT,
  ASSISTANT_OPEN_EVENT,
  ASSISTANT_SUMMON_EVENT,
  type AssistantMood,
} from "./events";
import { attachGestures } from "./gestures";
import { hourLine, inviteLine, perchLine, routeLine, themeLine, type Presence } from "./speech";
import {
  BALL,
  BALL_COLORS,
  FOOD,
  SPECIES,
  SPRITE_SIZE,
  bitten,
  outlinedFrames,
  paletteFor,
  type SpeciesName,
  type Theme,
} from "./sprites";
import { trackSurfaces } from "./surfaces";
import { finishTalking, hush, playVoice, primeVoice, startTalking } from "./voice";

const REMARK_GAP_MS = 14000;
const PERCH_SECONDS = 2.5;
let greeted = false;
const INVITE_SHOW_MS = 9000;
const HOVER_GRACE_MS = 1500;
const INVITE_COOLDOWN_MS = 20000;
const NEAR_WIDTHS = 2.5;
const LINGER_MS = 700;
const AWAY_MS = 15000;
const READING_MS = 4000;
const SETTLED_MS = 8000;
let inviteQuietUntil = 0;
let ignored = 0;
let asked = false;

const currentTheme = (): Theme =>
  document.documentElement.dataset.theme === "light" ? "light" : "dark";

export default function Pet({
  species,
  coat,
  talk,
  sound,
}: {
  species: SpeciesName;
  coat: string;
  talk: boolean;
  sound: boolean;
}) {
  const reduced = useReducedMotion();
  const path = usePathname();
  const pathRef = useRef(path);
  const talkRef = useRef(talk);
  useEffect(() => {
    talkRef.current = talk;
  }, [talk]);
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
    if (!sound) hush();
  }, [sound]);
  const onRoute = useRef<(path: string) => void>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const bubbleText = useRef<HTMLSpanElement>(null);
  const bubbleTail = useRef<HTMLSpanElement>(null);
  const invite = useRef<HTMLButtonElement>(null);
  const inviteText = useRef<HTMLSpanElement>(null);
  const inviteTail = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ballBox = useRef<HTMLDivElement>(null);
  const ballCanvas = useRef<HTMLCanvasElement>(null);
  const foodBox = useRef<HTMLDivElement>(null);
  const foodCanvas = useRef<HTMLCanvasElement>(null);
  const food = FOOD[species];

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    const ballEl = ballCanvas.current;
    const ballCtx = ballEl?.getContext("2d");
    const foodEl = foodCanvas.current;
    const foodCtx = foodEl?.getContext("2d");
    if (!el || !ctx || !ballEl || !ballCtx || !foodEl || !foodCtx) return;

    const variant = SPECIES[species].variants[coat];
    const frames = outlinedFrames(species);
    const page = trackSurfaces(() => engine.size * 1.5);
    const engine = new PetEngine(page, species, 0, 0, reduced);
    engine.talk = talkRef.current;

    let lastRemark = -Infinity;
    const remarked = new WeakSet<Element>();
    let pending: { text: string; at: number } | null = null;
    const remark = (text: string, urgent = false) => {
      if (!engine.remark(text, urgent)) return false;
      lastRemark = performance.now();
      return true;
    };
    onRoute.current = (to) => {
      const text = routeLine(species, to);
      if (text) pending = { text, at: performance.now() + 1800 };
      newPage(performance.now());
    };
    if (!greeted) {
      greeted = true;
      const text = hourLine(species, new Date().getHours());
      if (text) pending = { text, at: performance.now() + 3500 };
    }
    const wonder = (now: number) => {
      if (pending) {
        if (now >= pending.at && remark(pending.text)) pending = null;
        return;
      }
      if (now - lastRemark < REMARK_GAP_MS) return;
      const perch = engine.perch();
      if (!perch || perch.seconds < PERCH_SECONDS || remarked.has(perch.el)) return;
      const text = perchLine(species, {
        tag: perch.el.tagName.toLowerCase(),
        text: perch.el.textContent ?? "",
      });
      if (text && Math.random() < 0.7) remark(text);
      remarked.add(perch.el);
    };

    let dpr = 1;
    const measure = () => {
      dpr = devicePixelRatio || 1;
      engine.scale = crispScale(innerWidth >= 768 ? 3 : 2, dpr);
      engine.size = SPRITE_SIZE * engine.scale;
      el.style.width = el.style.height = `${engine.size}px`;
      const ballSize = BALL.length * engine.scale;
      ballEl.style.width = ballEl.style.height = `${ballSize}px`;
      foodEl.style.width = `${food.frame[0].length * engine.scale}px`;
      foodEl.style.height = `${food.frame.length * engine.scale}px`;
    };
    measure();

    let theme = currentTheme();
    let palette = paletteFor(variant, theme);
    let drawn = "";
    let ballDrawn = "";
    let foodDrawn = "";
    const snap = (v: number) => Math.round(v * dpr) / dpr;

    let shownId = 0;
    let bubbleW = 0;
    let bubbleH = 0;
    const anchor = (box: HTMLElement, tail: HTMLElement, w: number, h: number, lift: number) => {
      const pad = 8;
      const gap = 6;
      const centre = engine.x + engine.size / 2;
      const left = Math.min(Math.max(centre - w / 2, pad), innerWidth - w - pad);
      const above = engine.y - engine.size - lift - h - gap;
      const below = above < pad;
      const top = below ? engine.y + gap : above;
      tail.style.left = `${Math.min(Math.max(centre - left, 10), w - 10)}px`;
      tail.dataset.side = below ? "top" : "bottom";
      box.style.transform = `translate(${snap(left)}px, ${snap(top)}px)`;
    };
    const place = (lift: number) => {
      const box = bubble.current;
      const text = bubbleText.current;
      const tail = bubbleTail.current;
      if (!box || !text || !tail) return;
      const say = engine.talk && !inviting ? engine.speech : null;
      if (!say) {
        box.style.opacity = "0";
        shownId = 0;
        return;
      }
      if (say.id !== shownId) {
        shownId = say.id;
        text.textContent = say.text;
        bubbleW = box.offsetWidth;
        bubbleH = box.offsetHeight;
      }
      anchor(box, tail, bubbleW, bubbleH, lift);
      box.style.opacity = "1";
    };

    let inviting: Presence | null = null;
    let inviteUntil = 0;
    let hovering = false;
    let petHover = false;
    let inviteW = 0;
    let inviteH = 0;
    let noticed: { why: Presence; at: number; lookAt?: number } | null = null;
    const notice = (why: Presence, delay = 0, lookAt?: number) => {
      const now = performance.now();
      if (asked || inviting || noticed || now < inviteQuietUntil) return;
      noticed = { why, at: now + delay, lookAt };
    };

    const prime = () => {
      if (soundRef.current) primeVoice(species);
    };
    const voice = () => {
      if (soundRef.current) void playVoice(species);
    };

    let nearSince: number | null = null;
    let pats = engine.patted;
    let pageSince = 0;
    let scrolledAt: number | null = null;
    let readNoticed = false;
    const newPage = (now: number) => {
      pageSince = now;
      scrolledAt = null;
      readNoticed = false;
    };
    newPage(performance.now());
    const sense = (now: number) => {
      if (petHover && !inviting && noticed?.why !== "hover") noticed = { why: "hover", at: now };
      const p = engine.pointer;
      const head = { x: engine.x + engine.size / 2, y: engine.y - engine.size / 2 };
      const near =
        !!p && now - p.at < 1500 && Math.hypot(p.x - head.x, p.y - head.y) < engine.size * NEAR_WIDTHS;
      nearSince = near ? (nearSince ?? now) : null;
      if (p && nearSince !== null && now - nearSince > LINGER_MS) notice("near", 0, p.x);
      if (engine.patted !== pats) {
        pats = engine.patted;
        voice();
        notice("pat", 1300);
      }
      if (!readNoticed && scrolledAt !== null && now - scrolledAt > READING_MS && now - pageSince > SETTLED_MS) {
        readNoticed = true;
        notice("reading");
      }
    };

    const hideInvite = (now: number, taken = false) => {
      if (inviting !== "hover") {
        if (!taken) ignored++;
        inviteQuietUntil = now + INVITE_COOLDOWN_MS * (1 + ignored);
      }
      inviting = null;
      const box = invite.current;
      if (box) {
        box.style.opacity = "0";
        box.style.visibility = "hidden";
      }
    };
    const placeInvite = (now: number, lift: number) => {
      const box = invite.current;
      const text = inviteText.current;
      const tail = inviteTail.current;
      if (!box || !text || !tail) return;
      if (!inviting) {
        if (!noticed || now < noticed.at) return;
        const hover = noticed.why === "hover";
        const unwelcome = !hover && (asked || !talkRef.current);
        const stale = hover ? !petHover : now > noticed.at + 2000;
        if (unwelcome || engine.relaying || stale) {
          noticed = null;
          return;
        }
        if (!engine.stay(INVITE_SHOW_MS / 1000, noticed.lookAt)) return;
        inviting = noticed.why;
        inviteUntil = now + (hover ? HOVER_GRACE_MS : INVITE_SHOW_MS);
        text.textContent = inviteLine(species, noticed.why);
        noticed = null;
        inviteW = box.offsetWidth;
        inviteH = box.offsetHeight;
        box.style.visibility = "visible";
        box.style.opacity = "1";
      }
      if (hovering || petHover) inviteUntil = Math.max(inviteUntil, now + HOVER_GRACE_MS);
      const left = (inviteUntil - now) / 1000;
      const done = (asked && inviting !== "hover") || engine.relaying || left <= 0;
      if (done || !engine.stay(left)) return hideInvite(now, asked);
      anchor(box, tail, inviteW, inviteH, lift);
    };

    let assistantBubble: HTMLElement | null = null;
    const placeAssistant = (lift: number) => {
      const el = assistantBubble;
      if (!el) return;
      if (!el.isConnected) return void (assistantBubble = null);
      const pad = 12;
      const gap = 10;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const centre = engine.x + engine.size / 2;
      const head = engine.y - engine.size - lift;
      const left = clamp(centre - w / 2, pad, innerWidth - w - pad);
      const roomAbove = head - gap - pad;
      const below = roomAbove < h && innerHeight - engine.y - gap - pad > roomAbove;
      const top = clamp(below ? engine.y + gap : head - gap - h, pad, innerHeight - h - pad);
      el.style.left = `${snap(left)}px`;
      el.style.top = `${snap(top)}px`;
      el.style.right = el.style.bottom = "auto";
      el.style.setProperty("--tail-x", `${clamp(centre - left, 18, w - 18)}px`);
      el.dataset.side = below ? "top" : "bottom";
    };

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      engine.talk = talkRef.current;
      engine.step(dt);
      wonder(now);

      const { name, lift, sx, sy, face } = engine.frame();
      const key = `${name}|${face}|${theme}`;
      if (key !== drawn) {
        drawFrame(ctx, frames[name], palette, face < 0);
        drawn = key;
      }
      if (box.current) {
        box.current.style.transformOrigin = "50% 100%";
        box.current.style.transform = `translate(${snap(engine.x)}px, ${snap(engine.y - engine.size - lift)}px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
      }

      place(lift);
      sense(now);
      placeInvite(now, lift);
      placeAssistant(lift);

      const ball = engine.ball;
      if (ballBox.current) {
        const blink = !!ball?.fading && Math.floor(now / 120) % 2 === 0;
        const show = !!ball && !ball.carried && !blink;
        ballBox.current.style.visibility = show ? "visible" : "hidden";
        if (show) {
          if (ballDrawn !== theme) {
            drawFrame(ballCtx, BALL, paletteFor(BALL_COLORS, theme));
            ballDrawn = theme;
          }
          ballBox.current.style.transform = `translate(${snap(ball.x)}px, ${snap(ball.y - ball.size)}px)`;
        }
      }

      const treat = engine.food;
      if (foodBox.current) {
        const blink = !!treat?.fading && Math.floor(now / 120) % 2 === 0;
        foodBox.current.style.visibility = treat && !blink ? "visible" : "hidden";
        if (treat) {
          const fromLeft = engine.x + engine.size / 2 < treat.x + treat.size / 2;
          const cut = Math.round(food.frame[0].length * engine.foodEaten);
          const key = `${cut}|${fromLeft}|${theme}`;
          if (key !== foodDrawn) {
            drawFrame(foodCtx, bitten(food.frame, engine.foodEaten, fromLeft), paletteFor(food.colors, theme));
            foodDrawn = key;
          }
          const h = food.frame.length * engine.scale;
          foodBox.current.style.transform = `translate(${snap(treat.x)}px, ${snap(treat.y - h)}px)`;
        }
      }
    };

    engine.spawn();
    raf = requestAnimationFrame(tick);

    const detachGestures = attachGestures(el, ballEl, engine);
    const throwBall = () => engine.throwBall();
    const pat = () => {
      prime();
      engine.pet();
    };
    const feed = () => engine.feed(food.frame[0].length);
    const summon = () => {
      assistantBubble = document.querySelector<HTMLElement>(ASSISTANT_BUBBLE_SELECTOR);
      if (!assistantBubble) return;
      asked = true;
      engine.summon();
    };
    const inviteEl = invite.current;
    const onInvite = () => {
      hideInvite(performance.now(), true);
      dispatchEvent(new Event(ASSISTANT_OPEN_EVENT));
    };
    const onPetEnter = (e: PointerEvent) => {
      if (e.pointerType !== "touch") petHover = true;
    };
    const onPetLeave = () => {
      petHover = false;
    };
    el.addEventListener("pointerup", prime);
    el.addEventListener("pointerenter", onPetEnter);
    el.addEventListener("pointerleave", onPetLeave);
    const onInviteEnter = () => {
      hovering = true;
    };
    const onInviteLeave = () => {
      hovering = false;
    };
    inviteEl?.addEventListener("click", onInvite);
    inviteEl?.addEventListener("pointerenter", onInviteEnter);
    inviteEl?.addEventListener("pointerleave", onInviteLeave);
    inviteEl?.addEventListener("focus", onInviteEnter);
    inviteEl?.addEventListener("blur", onInviteLeave);
    const dismiss = () => {
      assistantBubble = null;
      hush();
      engine.dismiss();
    };
    const mood = (e: Event) => {
      const { detail } = e as CustomEvent<AssistantMood>;
      if (detail === "done") return finishTalking();
      engine.react(detail);
      if (detail === "thinking") prime();
      if (detail === "answered" && soundRef.current) void startTalking(species);
      if (detail === "idle") hush();
    };
    summon();
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest("input, textarea, [contenteditable]");
      if (typing || e.metaKey || e.ctrlKey || process.env.NODE_ENV === "production") return;
      if (e.key === "b") throwBall();
      if (e.key === "f") feed();
    };

    let awayAt: number | null = null;
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      const now = performance.now();
      if (document.visibilityState === "visible") {
        last = now;
        raf = requestAnimationFrame(tick);
        if (awayAt !== null && now - awayAt > AWAY_MS) notice("back", 800);
        awayAt = null;
      } else {
        awayAt = now;
        hush();
      }
    };
    const onScroll = () => {
      scrolledAt = performance.now();
    };
    const themeWatch = new MutationObserver(() => {
      const before = theme;
      theme = currentTheme();
      palette = paletteFor(variant, theme);
      if (theme !== before) remark(themeLine(species, theme), true);
    });
    themeWatch.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    addEventListener("keydown", onKey);
    addEventListener(THROW_BALL_EVENT, throwBall);
    addEventListener(PAT_EVENT, pat);
    addEventListener(FEED_EVENT, feed);
    addEventListener(ASSISTANT_SUMMON_EVENT, summon);
    addEventListener(ASSISTANT_DISMISS_EVENT, dismiss);
    addEventListener(ASSISTANT_MOOD_EVENT, mood);
    document.addEventListener("visibilitychange", onVisibility);
    addEventListener("resize", measure);
    addEventListener("scroll", onScroll, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      onRoute.current = null;
      hush();
      themeWatch.disconnect();
      detachGestures();
      page.dispose();
      removeEventListener("keydown", onKey);
      removeEventListener(THROW_BALL_EVENT, throwBall);
      removeEventListener(PAT_EVENT, pat);
      removeEventListener(FEED_EVENT, feed);
      removeEventListener(ASSISTANT_SUMMON_EVENT, summon);
      removeEventListener(ASSISTANT_DISMISS_EVENT, dismiss);
      removeEventListener(ASSISTANT_MOOD_EVENT, mood);
      el.removeEventListener("pointerup", prime);
      el.removeEventListener("pointerenter", onPetEnter);
      el.removeEventListener("pointerleave", onPetLeave);
      inviteEl?.removeEventListener("click", onInvite);
      inviteEl?.removeEventListener("pointerenter", onInviteEnter);
      inviteEl?.removeEventListener("pointerleave", onInviteLeave);
      inviteEl?.removeEventListener("focus", onInviteEnter);
      inviteEl?.removeEventListener("blur", onInviteLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      removeEventListener("resize", measure);
      removeEventListener("scroll", onScroll);
    };
  }, [species, coat, food, reduced]);

  useEffect(() => {
    if (pathRef.current === path) return;
    pathRef.current = path;
    onRoute.current?.(path);
  }, [path]);

  return (
    <>
      <div
        ref={bubble}
        aria-hidden
        className="pointer-events-none fixed top-0 left-0 z-40 rounded-md border border-foreground/25 bg-surface px-2 py-1 font-mono text-[11px] leading-none whitespace-nowrap text-foreground opacity-0 shadow-sm shadow-black/30 transition-opacity duration-150 motion-reduce:transition-none light:shadow-black/10"
        style={{ willChange: "transform" }}
      >
        <span ref={bubbleText} />
        <span
          ref={bubbleTail}
          className="absolute size-1.5 -translate-x-1/2 rotate-45 border-foreground/25 bg-surface data-[side=bottom]:-bottom-[4px] data-[side=bottom]:border-r data-[side=bottom]:border-b data-[side=top]:-top-[4px] data-[side=top]:border-t data-[side=top]:border-l"
        />
      </div>
      <button
        ref={invite}
        type="button"
        className="fixed top-0 left-0 z-40 cursor-pointer rounded-md border border-foreground/40 bg-surface px-2.5 py-1.5 font-mono text-[11px] leading-none whitespace-nowrap text-foreground opacity-0 shadow-md shadow-black/30 transition-[opacity,border-color] duration-150 hover:border-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground/40 motion-reduce:transition-none light:shadow-black/10"
        style={{ visibility: "hidden", willChange: "transform" }}
      >
        <span ref={inviteText} /> <span aria-hidden>→</span>
        <span
          ref={inviteTail}
          aria-hidden
          className="absolute size-1.5 -translate-x-1/2 rotate-45 border-foreground/40 bg-surface data-[side=bottom]:-bottom-[4px] data-[side=bottom]:border-r data-[side=bottom]:border-b data-[side=top]:-top-[4px] data-[side=top]:border-t data-[side=top]:border-l"
        />
      </button>
      <div
        ref={foodBox}
        aria-hidden
        className="pointer-events-none fixed top-0 left-0 z-40"
        style={{ visibility: "hidden", willChange: "transform" }}
      >
        <canvas
          ref={foodCanvas}
          width={food.frame[0].length}
          height={food.frame.length}
          className="block"
          style={{ imageRendering: "pixelated" }}
        />
      </div>
      <div
        ref={ballBox}
        aria-hidden
        className="pointer-events-none fixed top-0 left-0 z-40"
        style={{ visibility: "hidden", willChange: "transform" }}
      >
        <canvas
          ref={ballCanvas}
          width={BALL[0].length}
          height={BALL.length}
          className="pointer-events-auto -m-2 box-content block cursor-grab touch-none p-2"
          style={{ imageRendering: "pixelated" }}
        />
      </div>
      <div
        ref={box}
        aria-hidden
        className="pointer-events-none fixed top-0 left-0 z-40"
        style={{ transform: "translate(-200px, -200px)", willChange: "transform" }}
      >
        <canvas
          ref={canvas}
          width={SPRITE_SIZE}
          height={SPRITE_SIZE}
          className="pointer-events-auto block cursor-grab touch-none"
          style={{ imageRendering: "pixelated" }}
        />
      </div>
    </>
  );
}
