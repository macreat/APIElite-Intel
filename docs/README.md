# docs

The "why" and the "what" of the platform, outside of source code.

```
docs/
├── demo.html                   # Immersive client proposal
├── prdElite.tex / prdElite.pdf # Product Requirements Document (source and compiled)
├── architecture/architecture.md
├── diagrams/                   # Mermaid: architecture, states, top-up flow, reconnection
└── mds/spec.md                 # Original SPEC v0.1 from the client conversation
```

## The proposal

`demo.html` is one self-contained file: open it in any browser.
It is not a scrolling page.
One button starts a guided journey where you play the customer, watch the order cross the cloud, and confirm it as the operator on the shop PC.
After that, a platform map unlocks every other point (printing, catalog, admin console, architecture, security, Elite Intel sync, phases, investment, open questions) to explore in any order.
A control dock at the bottom always offers the next step, so the whole journey can also be completed with one button or the Enter key.

## Rebuilding the PRD

```bash
cd docs
pdflatex -interaction=nonstopmode prdElite.tex
pdflatex -interaction=nonstopmode prdElite.tex   # second pass for the table of contents
```

Diagrams inside the PRD are TikZ, so the PDF needs no external renderer.
