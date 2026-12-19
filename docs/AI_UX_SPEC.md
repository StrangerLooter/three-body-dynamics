# AI Copilot UX Specification

## 1. Conversation-First Workspace
- **Header:** Copilot identity (`◈ PHYSICS COPILOT`), active conversation title, Model selector pill, Temporary Chat badge/toggle, History drawer toggle, Settings popover toggle, Close button.
- **Collapsible History Drawer / Sidebar:** Searchable local conversations (title + message text), New Chat button, Temporary Chat toggle, Pin/Unpin, Rename, Archive/Delete, Import/Export (`.txt`, `.md`, `.json`).
- **Message Transcript:**
  - Stable IDs (`id`), role (`user | assistant`), timestamp, model badge, turn status (`pending | streaming | complete | cancelled | error`).
  - Streaming indicator while waiting/streaming; preserves partial text on Stop/Cancel.
  - Inline per-message error card with Retry action (preserves user prompt, no duplicate user message).
  - Per-message actions: Copy, Regenerate, Edit & Resend (for user messages), Read Aloud, Copy Code Block.
  - Tool Confirmation Card for high-impact simulation actions (Approve / Cancel).
- **Composer:**
  - Multiline textarea with Enter-to-send / Shift+Enter newline, Send / Stop button.
  - Context freshness pill (`Live context ON (t = ...)` / `Context OFF` toggle).
  - Compact Mode & Style selector (`Tutor`, `Quick`, `Math`, `Research`, `Code`, `Experiment`, `Report`, `Quiz`, `Judge`, `Narration`) + `+` Tools/Quick-Prompts menu.
  - Generation Settings popover: Response Style (`Concise | Balanced | Detailed`), capability-aware `Temperature` slider (hidden if unsupported), `Max Tokens` control, `Reset to recommended`, and Privacy/BYOK status.

## 2. Responsive Behavior
- **Mobile (`< 640px`):** Full-screen overlay above safe areas and virtual keyboard; history & settings open as slide-over/sheet drawers.
- **Tablet (`640px–1023px`):** Bounded side drawer with collapsible history.
- **Desktop (`>= 1024px`):** Floating or docked side workspace (`30rem` default, `42rem` wide mode with optional history sidebar).
