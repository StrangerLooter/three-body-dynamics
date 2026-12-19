# Project JARVIS — User Guide

Open **Physics Copilot (`◈`)** inside `/app` and click **`JARVIS`** in the Copilot header (or type commands directly in the composer).

## Quick Voice & Text Commands

- **Playback:** `"play"`, `"pause"`, `"step forward 3 steps"`, `"reset the experiment"` (always confirms first!)
- **Presets & compound:** `"JARVIS, load the Figure-8 orbit and start it."`, `"load JPL J2000"`, `"load sun earth jupiter"`
- **Numerical setup:** `"Switch to Velocity Verlet, set the timestep to 0.002"`, `"set speed to 2"`
- **Bodies & context:** `"Select body two, reduce its mass to half"`
- **Chaos Lab:** `"Enable the chaos comparison, increase the initial perturbation to one times ten to the minus six"`, `"flip velocities"`
- **Visuals & camera:** `"show Lagrange points"`, `"hide axes"`, `"enable potential relief"`, `"follow body 2"`, `"reset camera"`
- **Analysis & workspace:** `"Pause. Show me the energy diagnostics."`, `"Open the Poincaré section."`, `"Open the workspace, create a graph of total energy against simulation time, and maximise it."`, `"tile windows"`, `"hide the left controls"`
- **Read-only queries:** `"What is the current energy error? Do not change anything."`
- **Guidance:** `"Highlight the chaos lab"`, `"Highlight the integrator selector"`
- **Safety & control:** `"Undo that"`, `"Stop speaking"`, **Take Control** button, **Mute**, **Stop**

## Execution Modes

- **OBSERVE:** Read-only. Blocks all state mutations.
- **GUIDED:** Asks for explicit confirmation before every mutation.
- **ASSIST (default):** Auto-executes low-risk UI and explicit reversible changes; always confirms high-risk actions (`reset_simulation`, `reset_workspace_layout`, `copy_share_url`).
- **FAST:** Same safety rules and confirmation gates as Assist, with concise receipts.

## Privacy & Browser Support

- **TTS:** Reuses local Kokoro-82M neural Web Worker (`bm_george`) with browser `speechSynthesis` fallback.
- **STT:** Uses browser `SpeechRecognition` / `webkitSpeechRecognition` (`en-IN` default) which may use browser/OS cloud services. Raw audio is never logged or stored.
- **Scope:** Controls Three-Body Dynamics in this tab only; whole-desktop/OS control is outside browser web app capabilities.
