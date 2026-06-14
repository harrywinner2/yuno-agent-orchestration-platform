# Yuno Orchestrator — Style Guide

No client website URL was provided in the PRD and no headless browser was available to capture
one, so this palette is derived from the PRD document's own visual language (deep navy accents on
white) and translated into a modern, dark, developer-tooling aesthetic appropriate for an agent
control plane. The mockup and the built app both consume these tokens.

## Personality
Calm control-room. Dark surface, restrained color, one electric accent for "live/active" state.
Dense but legible — this is a monitoring tool, so information density beats whitespace drama.
Monospace for IDs, tokens, logs, and code; humanist sans for everything else.

## Tokens (`:root`)

```css
:root {
  /* Surfaces — layered dark slate */
  --bg:          #0b0f17;   /* app background */
  --surface-1:   #111722;   /* cards, sidebar */
  --surface-2:   #182030;   /* raised panels, inputs */
  --surface-3:   #1f2937;   /* hover, active rows */
  --border:      #26303f;   /* hairlines */
  --border-soft: #1a2230;

  /* Text */
  --text:        #e8edf4;   /* primary */
  --text-dim:    #9aa7b8;   /* secondary */
  --text-faint:  #5f6c7d;   /* tertiary / placeholders */

  /* Brand — deep navy → electric blue accent (carries the PRD's navy) */
  --navy:        #1d2942;
  --accent:      #4f8cff;   /* primary action, links, active */
  --accent-2:    #6ee7ff;   /* live / streaming highlight */
  --accent-dim:  rgba(79,140,255,0.14);

  /* Status */
  --ok:          #34d399;   /* online / approved / done */
  --warn:        #fbbf24;   /* needs approval / rate */
  --err:         #f87171;   /* error / rejected / blocked */
  --idle:        #64748b;   /* idle */

  /* Role accents (agents) */
  --role-coder:    #a78bfa;
  --role-reviewer: #f59e0b;
  --role-deployer: #34d399;
  --role-research: #38bdf8;

  /* Type */
  --font-sans: "Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --font-mono: "JetBrains Mono", "SF Mono", ui-monospace, "Cascadia Code", Menlo, monospace;

  /* Scale */
  --fs-xs: 11px; --fs-sm: 12px; --fs-base: 14px; --fs-md: 15px;
  --fs-lg: 18px; --fs-xl: 24px; --fs-2xl: 32px;

  /* Shape & depth */
  --radius:    10px;
  --radius-sm: 6px;
  --radius-lg: 16px;
  --shadow:    0 1px 2px rgba(0,0,0,.4), 0 8px 24px rgba(0,0,0,.32);
  --shadow-sm: 0 1px 2px rgba(0,0,0,.4);

  /* Spacing step = 4px */
  --sp-1:4px; --sp-2:8px; --sp-3:12px; --sp-4:16px; --sp-5:20px; --sp-6:24px; --sp-8:32px;

  /* Motion */
  --ease: cubic-bezier(.2,.7,.2,1);
  --dur:  160ms;
}
```

## Components
- **Buttons.** Primary: `--accent` bg, white text, `--radius-sm`, 8/14 padding, subtle lift on hover.
  Secondary: `--surface-2` bg, `--border` ring. Ghost: transparent → `--surface-3` on hover. Danger: `--err`.
- **Cards/panels.** `--surface-1`, 1px `--border`, `--radius`, `--shadow-sm`. Section headers in `--text-dim`, uppercase `--fs-xs`, letter-spacing .06em.
- **Inputs.** `--surface-2`, 1px `--border`, focus ring `--accent` at 40%. Mono for IDs/keys/prompts.
- **Status dots.** 8px circle in status color + soft glow when "live" (`--accent-2`). Pulse animation on running.
- **Badges.** Pill, `--fs-xs`, tinted bg of the relevant status/role color at ~14% with solid text.
- **Tables.** Zebra via `--surface-1`/transparent, row hover `--surface-3`, sticky header.
- **Graph (workflow).** Nodes = rounded cards tinted by role accent, status ring; edges = 2px,
  approve edges `--ok`, reject/feedback edges `--err` dashed, default `--text-faint`.
- **Logs / transcripts.** Mono, `--fs-sm`, line-numbered gutter optional, level color on the left rail.
- **Live feed.** Newest on top, fade-in on arrival, monospace timestamps in `--text-faint`.

## Layout
- Fixed left sidebar 232px (`--surface-1`, `--border` right). Top bar 56px with live-connection dot + cost-today.
- Content max-width 1280px, padded `--sp-6`; dashboards go full-bleed grid.
- Density: 14px base, 1.5 line-height for prose, 1.35 for dense tables/logs.

## Don'ts
No gradients-as-decoration, no glassmorphism blur, no heavy drop shadows, no emoji as UI icons
(inline SVG only), no lorem ipsum — use realistic agent/run/message data.
