# Landing page script

The story the trellis.technology landing page tells, act by act. The page is a
single 3D scene that the camera moves through as the reader scrolls, then a
short feature section in plain HTML.

## Principles

- **The metaphor lives in motion, not props.** A trellis is structure that
  guides growth. Particles grow, branch and climb a lattice. No
  literal garden objects (leaves, suns, watering cans). Abstract light, lines
  and particles only.
- **Plain copy.** The garden image appears once, in the hero. Every other line
  says what Trellis does in software terms: topics, rules, proposal, merged.
- **Soft, not sharp.** Glows and dots, no hard edges or wireframes.
- **Guidance is a lens, not an object.** Architecture, Rules, Vision and
  Explanations each have a view. When one is in focus, the dots inside every
  topic rearrange into the same formation and part of it lights up. Every
  topic changing together is what shows that guidance crosses the product,
  not just one topic. A small caption names the active view.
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
| Red dots flaring and burning away as a scan passes | Parts of a proposal that don't fit the vision |
| White dots | New work (a proposal) |
| Sparks running between topics, green flash where they land | Agents fixing drift on their own |

## Lenses

| Lens | Formation in every topic | Highlight that crosses topics |
|---|---|---|
| (resting) | Soft spiral sphere | None |
| Architecture | Three stacked discs (layers) | The middle layer lights up and continues as a soft glowing band to neighbouring topics |
| Rules | An even lattice with a round silhouette | A scan band sweeps across the whole product |
| Vision | Parallel streams, all pointing the same way | A pulse flows along every stream toward the vision |
| Explanations | One network: each topic keeps a glowing, lumpy core (a neuron body) and streams its other dots out along paths to every topic it links to, meeting halfway. Dead-end branches reach well out from each core and fork, so each topic reads as reaching broadly | Signals pulse along every path, so the whole system reads as one network. The network doesn't rotate, so the paths stay joined |

## Hero

*Headline:* "Structure for code that grows."

*Sub-line:* "You bring the vision. Trellis brings the engineering expertise to
make it real."

*CTA:* "See how it works", scrolls to Act 1. Every act after the hero
explains how Trellis delivers on this line.

*Visual:* A tangle of drifting particles, dim and unordered.

## Act 1: Product to code

*Narration:* "Translate between your product and your code. It maps
your codebase and everything it relies on, so you can steer in product terms."

*Visual:* Soft glows settle over the tangle and group it into labelled
regions. The particles keep their positions; only their colour changes.
(This act gets one and a half times the scroll length: enough to hold the
card, short because little moves.)

## Act 2: Structure

*Narration:* "You set the direction. Trellis turns it into reality. Capture
your expertise in the system once. Agents put it into practice across the
whole product."

*Visual:* The lattice fades in. Particles flow into place and each topic forms
a soft spiral sphere. Every particle finds a place; nothing is removed,
because Trellis organises the codebase without deleting from it. Then
the Architecture lens: every topic splits into the same three layers, linked
across topics. Then the Rules lens: every topic becomes a grid and a scan sweeps
across all of them. (This act gets twice the scroll length.)

## Act 3: Checked before it's built

*Narration:* "Keep your product moving towards your vision. Every change is
checked against it, from user experience to engineering, before any code is
written."

*Visual:* Rules morphs straight into the Vision lens: every topic turns into
parallel streams pointing the same way. A loose white cloud drifts in, and the
vision pulse sweeps through it as a scan. Where the scan passes, the parts that
fit light up and line up the same way, turning with the topics so their
streams always point the same direction; the rest flare red, tremble and burn
away like embers. The act holds its card still for a second screen of scroll
while the scan runs.

## Act 4: Built into the structure

*Narration:* "Only what fits gets built. Work is verified against your rules
and shipped, and the system's understanding of your product updates with it."

*Visual:* The surviving dots split across three topics and fill gaps in their
formations. Vision morphs straight into the Rules lens, which checks them (an amber flash), they take on their
topics' colours, and new refs appear between those topics. Then the
Explanations lens: dots reach out of every topic and join halfway into one
network, new refs included, with signals pulsing along the paths. Rules morphs straight into it. (This act gets twice the scroll length.)

## Act 5: Tended

*Narration:* "Kept healthy as it grows. Agents keep improving the codebase on
their own, so you ship fast without losing quality or control."

*Visual:* The camera pulls back on the whole product, still in the
Explanations network, to show how connected the topics are. Agents tend it
on their own: every second or so, a patch of dots in one topic
slips out of formation and dims, a spark runs along a ref to it, and the patch
snaps back into place with a green flash. This keeps running under every lens.
Only now do the
lens buttons appear: the reader picks a lens, the formation morphs straight to
it and stays there, and they can drag to orbit. Before this point the legend is
only a caption naming the active lens. The act holds for a second screen of
scroll so the reader can stop and click.

## Features

Six sections below the scene, separate from it. Each has copy on one side and a
small interactive widget on the other, alternating sides. Literal software
examples, no garden imagery. Widgets animate only while visible and show a
still end state under `prefers-reduced-motion`.

1. **Guidance, not prompts: "You define the guidance. Trellis briefs the
   agents."** Pick an agent task. The guidance you wrote that applies lights
   up, Trellis turns it into numbered instructions in the agent's panel, and
   the system context arrives with it (the topics it touches, related topics,
   refs and explanations). Shows that you never write agent instructions and
   that agents see the whole system.
2. **Less to hold in your head: "Review changes, not code."** A toggle between
   a scrolling wall of raw diff and three rows in product terms. A row opens to
   a summary, the key changes and where each lives, the guidance it follows,
   checks, risk, and Approve / Request changes. One low-risk row is already
   approved by the risk setting.
3. **Your risk tolerance: "Decide what reaches you."** Findings stream into
   "Fixed by agents" or "Sent to your Inbox"; a slider moves the line.
4. **Retroactive cleanup: "New guidance reaches old code."** Pick a rule; a
   wave sweeps existing files, matches flag amber, then turn green.
5. **Self-improving: "Guidance that learns from its findings."** A loop of
   Rule, Agents work, Findings, Reflect; each lap the rule sharpens and repeat
   findings fall.
6. **Still yours: "Agents build. You keep the map."** A small topic map. Each
   topic opens to a plain explanation, where it lives, what it connects to and
   when the explanation was last checked against the source. Shows you keep
   your understanding and can work in the code without AI.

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
