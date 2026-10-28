# Rive Avatar Character

Drop your `.riv` file here as `character.riv`.

## State Machine Contract

The `InterviewerAvatar` component expects a state machine named `Interviewer`
(or configured via `RIVE_STATE_MACHINE` in `src/config.ts`) with these inputs:

| Input Name   | Type    | Values / Range | Purpose                                        |
|-------------|---------|----------------|------------------------------------------------|
| `mouthShape` | Number  | 0–6            | Viseme shape driven during speech               |
| `state`      | Number  | 0 = idle, 1 = speaking, 2 = listening | Avatar behavior mode |
| `blink`      | Trigger | —              | Fire to trigger a blink animation               |
| `nod`        | Trigger | —              | Fire to trigger a nod animation                 |

### Viseme Shape Reference (mouthShape)

| Value | Shape       | Phonetic approximation |
|-------|-------------|------------------------|
| 0     | Closed      | Rest / silence         |
| 1     | Neutral     | Slight smile           |
| 2     | Slight open | "eh"                   |
| 3     | Open        | "ah"                   |
| 4     | Wide        | "ee"                   |
| 5     | Round       | "oh"                   |
| 6     | Wide-round  | "oo"                   |

### Artboard

- Recommended size: 400×400
- Character should face forward
- Leave space on the right for a small state indicator (optional)

## How to Create in Rive Editor

1. Open [app.rive.app](https://app.rive.app)
2. Create a new file, set artboard to 400×400
3. Draw your character with separate layers for: head, eyes, mouth, body
4. Create a State Machine named `Interviewer`
5. Add inputs:
   - `mouthShape` (Number, default 0) — bind to mouth shape keyframes
   - `state` (Number, default 0) — create 3 states: idle/speaking/listening
   - `blink` (Trigger) — create blink animation and wire to trigger
   - `nod` (Trigger) — create nod animation and wire to trigger
6. Export as `.riv` and drop in this directory as `character.riv`

## Fallback

If `character.riv` is missing or fails to load, the component automatically
renders an animated SVG interviewer character with the same behavior.
