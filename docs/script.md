# Landing page script

The story the trellis.software landing page tells, act by act. The page is a
single 3D scene that the camera moves through as the reader scrolls, then a
short feature section in plain HTML.

## Principles

- **The metaphor lives in motion, not props.** A trellis is structure that
  guides growth. Particles grow, branch, get pruned and climb a lattice. No
  literal garden objects (leaves, suns, watering cans). Abstract light, lines
  and particles only.
- **Plain copy.** The garden image appears once, in the hero. Every other line
  says what Trellis does in software terms: topics, rules, proposal, merged.
- **Guidance is labelled, not decoded.** Vision, Architecture, Rules and
  Explanations are four simple planes at the edges of the scene, each with its
  real name. A beam from a plane to the work means that guidance was consulted.
- **Show concepts, not internals.** The graph is generated from a fictional
  codebase. Nothing on the page reveals prompts, schemas or real topic data.

## Visual vocabulary

| Element | Meaning |
|---|---|
| Particles | Code (files, symbols) |
| Glowing outlines and clusters | Topics |
| Lines between clusters | Refs between topics |
| Lattice | The architecture |
| The four labelled planes | Vision, Architecture, Rules, Explanations |
| Beam from a plane | That guidance was consulted |
| Particles falling away | Trimmed or cleaned up |

## Hero

*Headline:* "Structure for code that grows."

*Visual:* A tangle of drifting particles, dim and unordered.

## Act 1: Mapped, not moved

*Narration:* "Trellis maps your codebase into topics. Not a single file moves."

*Visual:* Glowing outlines settle over the tangle and group it into labelled
regions. The particles keep their positions; only their colour changes.

## Act 2: Structure

*Narration:* "Define the architecture and rules. Agents bring the code into
line."

*Visual:* The Architecture and Rules planes light up and the lattice rises.
Particles flow into place, regions tighten from clouds into sharp clusters,
and stray particles are pruned away.

## Act 3: A new idea, checked first

*Narration:* "Proposals are measured against the vision before any code is
written."

*Visual:* A new knot of growth drifts in. Beams from Vision and Rules hit it,
and the parts that don't fit are trimmed off and fall away.

## Act 4: Built into the structure

*Narration:* "What survives is built, reviewed and merged across the topics it
touches."

*Visual:* The trimmed growth branches into two or three existing clusters
along the lattice. Rule checks flash across it, then it brightens to full
colour as it merges.

## Act 5: Tended

*Narration:* "Kept healthy, every day."

*Visual:* The camera pulls back on the orderly structure with quiet activity
still moving through it. The reader can now orbit and explore.

## Features

Three cards below the scene, each with a small looping animation and literal
copy. No garden imagery.

- **Retroactive cleanup.** New guidance reaches existing code, not just what's
  written next.
- **Your risk tolerance.** Decide how much agents fix on their own and how much
  they flag for you. (Interactive slider.)
- **Self-improving guidance.** Findings feed back into the rules.

## Footer

"A personal project, built by agents, on itself." Links to the blog posts.

## Performance rules

- Layout computed ahead of time; no physics in the browser.
- All nodes in one draw call, all edges in one.
- Animation in shaders driven by a time uniform (from the fidelity pass on).
- Fake glow with additive sprites rather than full-screen bloom.
- Cap the device pixel ratio, pause when off-screen or hidden.
- Static poster first; the scene loads after first paint.
- Honour `prefers-reduced-motion`; fewer particles on mobile.
