/**
 * Physics Copilot task modes — decoupled from provider/model selection.
 */

export const ASSISTANT_MODES = {
  normal: {
    id: 'normal',
    label: 'TUTOR',
    description: 'Clear, intuitive physics guidance grounded in the live simulation',
    defaultStyle: 'balanced',
    includeSimulation: true,
  },
  quick: {
    id: 'quick',
    label: 'QUICK',
    description: 'Short, direct answers with minimal preamble',
    defaultStyle: 'concise',
    includeSimulation: true,
  },
  learn: {
    id: 'learn',
    label: 'LEARN',
    description: 'Step-by-step conceptual explanations with intuition',
    defaultStyle: 'balanced',
    includeSimulation: true,
  },
  math: {
    id: 'math',
    label: 'MATH',
    description: 'Hamiltonian, Lagrangian, and numerical derivations in LaTeX',
    defaultStyle: 'detailed',
    includeSimulation: true,
  },
  research: {
    id: 'research',
    label: 'RESEARCH',
    description: 'Rigorous scientific analysis, invariants, and model caveats',
    defaultStyle: 'detailed',
    includeSimulation: true,
  },
  code: {
    id: 'code',
    label: 'CODE',
    description: 'Numerical integrators (RK4, Verlet, Yoshida4) and algorithms',
    defaultStyle: 'detailed',
    includeSimulation: false,
  },
  experiment: {
    id: 'experiment',
    label: 'EXPERIMENT',
    description: 'Structured hypothesis, variables, method, and expected outcome',
    defaultStyle: 'detailed',
    includeSimulation: true,
  },
  report: {
    id: 'report',
    label: 'REPORT',
    description: 'Structured scientific summary of telemetry and stability',
    defaultStyle: 'detailed',
    includeSimulation: true,
  },
  quiz: {
    id: 'quiz',
    label: 'QUIZ',
    description: 'One diagnostic physics question at a time',
    defaultStyle: 'concise',
    includeSimulation: true,
  },
  judge: {
    id: 'judge',
    label: 'JUDGE',
    description: 'Challenging viva/defense question to test physical understanding',
    defaultStyle: 'concise',
    includeSimulation: true,
  },
  narrate: {
    id: 'narrate',
    label: 'NARRATE',
    description: 'Concise live commentary on orbital evolution',
    defaultStyle: 'concise',
    includeSimulation: true,
  },
};

export const ASSISTANT_MODE_LIST = Object.values(ASSISTANT_MODES);

export function isModeAllowed(modeId) {
  return Boolean(modeId && Object.prototype.hasOwnProperty.call(ASSISTANT_MODES, modeId));
}
