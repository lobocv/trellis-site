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
- **Soft, not sharp.** Glows and dots, no hard edges or wireframes.
- **Guidance is a lens, not an object.** Architecture, Rules, Vision and
  Explanations each have a view. When one is in focus, the dots inside every
  topic rearrange into the same formation and part of it lights up. Every
  topic changing together is what shows that guidance crosses the product,
  not just one topic. A small legend names the active view.
- **Topics have structure inside them.** Trellis doesn't only group code into
  topics; it organises each one. The resting formation is a soft spiral
  sphere, never a loose cloud.
- **Show concepts, not internals.** The graph is generated from a fictional
  codebase. Nothing on the page reveals prompts, schemas or real topic data.

## Visual vocabulary

| Element | Meaning |
|---|---|
| Particles | Code (files, symbols) |
| Soft glows around structured dot formations | Topics |
| Curved lines between topics | Refs between topics |
| Diamond lattice behind everything | The trellis |
| A lens: every topic re-forms the same way | A kind of guidance in focus |
| Rust-coloured dots falling away | Trimmed or cleaned up |
| White dots | New work (a proposal) |

## Lenses

| Lens | Formation in every topic | Highlight that crosses topics |
|---|---|---|
| (resting) | Soft spiral sphere | None |
| Architecture | Three stacked discs (layers) | The middle layer lights up and continues as a soft glowing band to neighbouring topics |
| Rules | An even lattice with a round silhouette | A scan band sweeps across the whole product |
| Vision | Parallel streams, all pointing the same way | A pulse flows along every stream toward the vision |
| Explanations | A branching tree | One path per topic lights up; the refs between topics glow |

## Hero

*Headline:* "Structure for code that grows."

*Visual:* A tangle of drifting particles, dim and unordered.

## Act 1: Mapped, not moved

*Narration:* "Trellis maps your codebase into topics. Not a single file moves."

*Visual:* Soft glows settle over the tangle and group it into labelled
regions. The particles keep their positions; only their colour changes.

## Act 2: Structure

*Narration:* "Define the architecture and rules. Agents bring the code into
line, inside every topic and across all of them."

*Visual:* The lattice fades in. Particles flow into place and each topic forms
a soft spiral sphere; stray particles turn rust-coloured and fall away. Then
the Architecture lens: every topic splits into the same three layers, linked
across topics. Then the Rules lens: every topic becomes a grid and a scan sweeps
across all of them. (This act gets twice the scroll length.)

## Act 3: A new idea, checked first

*Narration:* "Proposals are measured against the vision before any code is
written."

*Visual:* A loose white cloud drifts in. The Vision lens comes on: every topic
turns into parallel streams pointing the same way. The parts of the cloud that
fit line up the same way; the rest turn rust-coloured and fall away.

## Act 4: Built into the structure

*Narration:* "What survives is built, reviewed and merged across the topics it
touches, and its explanations update with it."

*Visual:* The surviving dots split across three topics and fill gaps in their
formations. The Rules lens checks them (an amber flash), they take on their
topics' colours, and new refs appear between those topics. Then the
Explanations lens: every topic becomes a branching tree with one path lit, and
the refs, new ones included, glow. (This act gets twice the scroll length.)

## Act 5: Tended

*Narration:* "Kept healthy, every day."

*Visual:* The camera pulls back on the whole product. The lenses cycle on
their own, and the reader can drag to orbit or click a lens in the legend.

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
