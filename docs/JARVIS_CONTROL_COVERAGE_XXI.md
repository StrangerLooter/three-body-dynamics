# Project JARVIS Control Coverage Matrix (Master Prompt XXI)

All mutations execute strictly through the **70 allowlisted tools** in `src/features/agent-control/tools/toolRegistry.js` and `appAdapter.js` (no arbitrary DOM clicking, no arbitrary JS/shell).

| Domain | Example Controls | English / Hindi / Hinglish Aliases | Risk & Verification |
|---|---|---|---|
| **App & Panel Navigation** | Copilot, Analysis Drawer, Left/Right panels, Workspace windows | `open analysis` / `एनालिसिस खोलो` / `analysis kholo`, `close chatbot` / `चैटबॉट बंद करो` / `chatbot band karo` | Low; verified via `ui` state read-back |
| **Simulation Transport** | Play, Pause, Step, Reverse time, Speed, Reset | `run` / `chalao` / `चलाओ`, `pause` / `rok do` / `रोको`, `double speed` / `speed dugna karo` | Reset is High-Risk (bound confirmation) |
| **Orbit Presets** | Figure-8, Lagrange Triangle, Sun–Earth–Jupiter, JPL J2000.0, Hierarchical, Chaos, CR3BP | `load figure eight` / `figure eight wala orbit load karo` / `फिगर एट लोड करो` | Medium; entity-resolved & verified |
| **Integrators & Timestep** | RK4, Velocity Verlet, Yoshida4, Euler, Adaptive, `dt` | `switch to yoshida`, `rk4 lagao`, `timestep half karo` | Medium; schema-bounded |
| **Body Selection & Params** | Body 1/2/3 select, mass, position, velocity | `body two` / `doosra body` / `दूसरा बॉडी` | Validated numeric bounds |
| **Camera & Visuals** | Free/Auto/Follow/Top/Front/Side, Trails, Vectors, Grid, SpaceGrid, Lagrange, FTLE, Audio | `top view` / `upar se dekho` / `ऊपर से देखो`, `trails off karo` | Low; verified |
| **Analysis & Research** | Energy, Phase Space, Poincaré, Momentum, Distances, Error, Chaos Lab, Validation Lab | `energy graph dikhao`, `poincare section kholo`, `chaos lab open karo` | Low; lazy-loaded chunks |
| **Destructive / Export** | CSV/JSON export, Reset, Clear trails/data | `reset simulation`, `export csv` | High-risk reset requires confirmation |

*Unsupported outside browser scope:* OS/desktop control, background wake word while tab is closed/suspended, and silent file overwrites.
