# AI Test Plan

1. **Unit & Security Suite (`scripts/test-assistant-architecture.js`):**
   - Model allowlist (`MODEL_REGISTRY`) & capability-bounded `resolveGenerationParams`.
   - Server `validateChatRequest` (forged `system`/`tool` roles, unallowlisted models returning `404 MODEL_UNAVAILABLE`, payload limits, trusted server-side system prompt assembly).
   - Sliding-window `checkRateLimit`.
   - `parseSSEStream` split-chunk, UTF-8, and `[DONE]` handling.
   - `transitionTurnStatus` state machine & stable IDs.
   - `classifyToolRisk` & `validateToolProposal`.
   - `conversationRepository` temporary-chat isolation, search, export, and schema-validated import.
2. **Legacy AI Facade & Command Parser (`scripts/test-ai-service.js`):**
   - `stripThinkTags`, `SYSTEM_PROMPTS` + `TEAM_LINE`, `buildSimSnapshot`, `parseNaturalLanguageCommand`, `getLocalPhysicsAnswer`.
3. **Scientific & Build Checks (`npm test && npm run build`):**
   - All physics, SpaceGrid, benchmarks, simulation clock, roadmap, advanced math, quality manager, and export suites remain green.
