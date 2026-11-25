---
title: Motion
section: Product
---
{{asset motion-video/pagesplice-join-mp4}}

**The join.** The Page card arrives (0 to 0.45 s). The Splice card arrives level with it (0.15 to 0.6 s), then steps up a little past its place and settles (0.6 to 0.85 s). Use it for the launch screen and the About box, once.

{{asset motion-video/symbol-join-mp4}}

**The symbol.** It joins the same way, then six holes punch through, 120 ms apart.

{{asset motion/loader}}

**Busy.** Three holes punched in turn, a 1.2 s loop. It shows beside the status text, and in Pages only as a chip.

## Rules

- Motion answers something the user did. Nothing moves on its own except the busy indicator.
- Ease: `cubic-bezier(.2, .8, .2, 1)`. Things that land (pages, holes) use `cubic-bezier(.3, 1.6, .5, 1)`, a small overshoot.
- **Reduced motion:** show the end state at once. Keep toasts and the busy text.

{{asset motion/motion-spec}}
