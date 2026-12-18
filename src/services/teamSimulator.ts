import type { EmotionState, StressLevel, TeamMemberStatus } from '../types/stress';

function getLevel(score: number): StressLevel {
  if (score >= 65) return 'high';
  if (score >= 35) return 'moderate';
  return 'low';
}

export function createInitialTeamMembers(): TeamMemberStatus[] {
  const now = Date.now();
  return [
    {
      id: 'sim-priya',
      name: 'Priya S.',
      role: 'On-Call SRE / DevOps',
      isLive: false,
      stressScore: 71,
      level: 'high',
      emotion: 'Strained / Tense',
      activeSignals: ['Hand on Forehead', 'Brow Furrow'],
      history: [44, 49, 55, 62, 66, 68, 72, 71],
      lastUpdated: now,
    },
    {
      id: 'sim-arjun',
      name: 'Arjun M.',
      role: 'Backend Engineer',
      isLive: false,
      stressScore: 46,
      level: 'moderate',
      emotion: 'Concentrating',
      activeSignals: ['Forward Hunch'],
      history: [28, 31, 35, 39, 43, 45, 48, 46],
      lastUpdated: now,
    },
    {
      id: 'sim-elena',
      name: 'Elena K.',
      role: 'QA Automation Lead',
      isLive: false,
      stressScore: 22,
      level: 'low',
      emotion: 'Calm / Focused',
      activeSignals: [],
      history: [24, 21, 19, 23, 25, 22, 20, 22],
      lastUpdated: now,
    },
    {
      id: 'sim-marcus',
      name: 'Marcus T.',
      role: 'Frontend Engineer',
      isLive: false,
      stressScore: 58,
      level: 'moderate',
      emotion: 'Fatigued / Overwhelmed',
      activeSignals: ['Desk Slump', 'Eye Fatigue'],
      history: [34, 38, 42, 47, 51, 55, 57, 58],
      lastUpdated: now,
    },
  ];
}

export function stepSimulatedTeam(members: TeamMemberStatus[]): TeamMemberStatus[] {
  const now = Date.now();
  return members.map((m, idx) => {
    // Gentle deterministic-ish random walk bounded around realistic baselines
    const anchor = [68, 44, 22, 56][idx % 4];
    const drift = (anchor - m.stressScore) * 0.15 + (Math.random() - 0.5) * 7;
    const nextScore = Math.max(10, Math.min(92, Math.round(m.stressScore + drift)));
    const level = getLevel(nextScore);

    let emotion: EmotionState = 'Calm / Focused';
    let signals: string[] = [];
    if (level === 'high') {
      emotion = idx === 3 ? 'Fatigued / Overwhelmed' : 'Strained / Tense';
      signals = idx === 0 ? ['Hand on Forehead', 'Brow Furrow'] : ['Desk Slump', 'Head in Hands'];
    } else if (level === 'moderate') {
      emotion = idx === 3 ? 'Fatigued / Overwhelmed' : 'Concentrating';
      signals = idx === 1 ? ['Forward Hunch'] : ['Shoulder Tension', 'Eye Fatigue'];
    }

    return {
      ...m,
      stressScore: nextScore,
      level,
      emotion,
      activeSignals: signals,
      history: [...m.history.slice(-15), nextScore],
      lastUpdated: now,
    };
  });
}
