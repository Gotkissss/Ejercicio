/**
 * ============================================================
 *  MI RUTINA — DATOS EDITABLES
 * ============================================================
 * Aquí está TODA la rutina. Puedes cambiar ejercicios, series, reps,
 * descansos, notas y la natación sin tocar ningún componente.
 *
 * Reglas rápidas:
 *  - `id` identifica el historial del ejercicio. Si el mismo ejercicio aparece
 *    en dos días (p. ej. elevaciones laterales), usa el MISMO id para que
 *    compartan historial y sugerencia de peso.
 *  - Tiempos siempre en SEGUNDOS (`restSec`, `durationSec`...).
 *  - `progression: 'upper'` → sube 1–2.5 kg; `'lower'` → sube 2.5–5 kg.
 * ============================================================
 */

import type { Muscle } from './muscles';

// ---------- Tipos ----------

export type ProgressionGroup = 'upper' | 'lower';

export interface RepRange {
  min: number;
  max: number;
}

/** Serie de aproximación (calentamiento) antes de las series de trabajo. */
export interface WarmupSet {
  /** Porcentaje del peso de trabajo (50 = 50 %). */
  percent: number;
  reps: number;
}

/** Ejercicio por tiempo (como la plancha). */
export interface TimedTarget {
  /** Segundos objetivo en la semana 1. */
  startSec: number;
  /** Máximo de segundos (tope del rango). */
  maxSec: number;
  /** Segundos que se suman cada semana. */
  weeklyIncrementSec: number;
}

export interface Exercise {
  id: string;
  nameEs: string;
  nameEn: string;
  /** Músculos que trabaja; el primero es el principal (etiqueta y miniatura). */
  muscles: Muscle[];
  sets: number;
  /** Rango de repeticiones (ejercicios por reps). */
  reps?: RepRange;
  /** Objetivo por tiempo (ejercicios por tiempo). Usa `reps` O `timed`. */
  timed?: TimedTarget;
  /** Las reps son por lado (una serie = ambos lados). */
  perSide?: boolean;
  /** Descanso entre series en segundos. */
  restSec: number;
  /** Aclaración del descanso, p. ej. "después de ambos lados". */
  restNote?: string;
  /** Si se omite, se usa `DEFAULT_TEMPO`. */
  tempo?: string;
  warmup?: WarmupSet[];
  /** Sin peso externo: no se pide peso, la progresión es por reps. */
  bodyweight?: boolean;
  progression: ProgressionGroup;
  instructions: string[];
  commonMistakes: string[];
}

export interface GymSession {
  id: string;
  title: string;
  durationMin: number;
  exercises: Exercise[];
  /** Pares de índices de ejercicios que pueden hacerse como superserie. */
  supersets?: [number, number][];
  /** Descanso tras completar el par en modo superserie. */
  supersetRestSec?: number;
  note?: string;
}

export type SwimIntensity = 'suave' | 'moderado' | 'fuerte' | 'máximo' | 'descanso' | 'técnica' | 'fuera';

/** Un tramo con tiempo fijo. */
export interface SwimInterval {
  type: 'interval';
  name: string;
  instruction: string;
  durationSec: number;
  intensity: SwimIntensity;
}

/** Repite `parts` N veces. `between` se inserta entre repeticiones (no al final). */
export interface SwimRepeat {
  type: 'repeat';
  times: number;
  /** Etiqueta del contador, p. ej. "Ronda" o "Rep". */
  label: string;
  parts: SwimPart[];
  between?: SwimInterval;
}

export type SwimPart = SwimInterval | SwimRepeat;

export interface VideoSearch {
  label: string;
  query: string;
}

export interface SwimBlock {
  id: string;
  name: string;
  summary: string;
  parts: SwimPart[];
  videos?: VideoSearch[];
}

export interface SwimSession {
  id: string;
  title: string;
  durationMin: number;
  blocks: SwimBlock[];
}

export interface DayPlan {
  /** 0 = domingo, 1 = lunes ... 6 = sábado (igual que Date.getDay()). */
  weekday: number;
  name: string;
  gym?: string;
  swim?: string;
  restNote?: string;
}

// ---------- Reglas generales ----------

export const DEFAULT_TEMPO = 'Bajar en 2–3 s controlado, subir con fuerza en 1 s';
export const WARMUP_SET_REST_SEC = 60;
export const TRANSITION_SEC = 120;
export const RIR_REMINDER = 'Deja 1–2 reps en reserva (RIR 1–2) en cada serie.';

export const PROGRESSION = {
  /** Incrementos sugeridos en kg al completar el tope del rango en TODAS las series. */
  increments: {
    upper: { min: 1, max: 2.5 },
    lower: { min: 2.5, max: 5 },
  } satisfies Record<ProgressionGroup, { min: number; max: number }>,
  /** Semanas con banner de adaptación. */
  adaptationWeeks: 2,
  /** Tras estas semanas de entrenamiento se sugiere 1 semana de descarga. */
  trainingWeeksBeforeDeload: 8,
};

export const GYM_WARMUP = {
  treadmill: {
    title: 'Caminadora',
    durationSec: 5 * 60,
    detail: '5–5.5 km/h con 8–10 % de inclinación.',
  },
  mobility: {
    title: 'Movilidad',
    durationSec: 2 * 60,
    items: ['10 círculos de brazos', '10 sentadillas sin peso', '10 rotaciones de cadera'],
  },
};

const STD_WARMUP: WarmupSet[] = [
  { percent: 50, reps: 10 },
  { percent: 75, reps: 5 },
];

// ---------- Ejercicios reutilizados ----------

const lateralRaise = (sets: number): Exercise => ({
  id: 'dumbbell-lateral-raise',
  nameEs: 'Elevaciones laterales',
  nameEn: 'Dumbbell Lateral Raise',
  muscles: ['shoulders'],
  sets,
  reps: { min: 12, max: 20 },
  restSec: 60,
  tempo: 'Subir en 1 s sin balanceo, bajar en 3 s',
  progression: 'upper',
  instructions: [
    'De pie, una mancuerna en cada mano a los lados.',
    'Codos levemente flexionados.',
    'Sube los brazos hacia los lados hasta la altura de los hombros.',
    'Baja en 3 s, controlado.',
  ],
  commonMistakes: ['Balancear el cuerpo para subir el peso.', 'Subir por encima de los hombros o encoger el cuello.'],
});

const tricepPushdown = (reps: RepRange): Exercise => ({
  id: 'cable-tricep-pushdown',
  nameEs: 'Extensión de tríceps en polea',
  nameEn: 'Cable Tricep Pushdown',
  muscles: ['triceps'],
  sets: 3,
  reps,
  restSec: 60,
  progression: 'upper',
  instructions: [
    'Polea alta con la barra recta, agarre prono (palmas hacia abajo).',
    'Codos pegados a las costillas.',
    'Extiende los brazos por completo hacia abajo.',
    'Regresa controlado sin mover los codos.',
  ],
  commonMistakes: ['Despegar los codos del cuerpo.', 'Inclinarse encima de la barra para empujar con el peso del cuerpo.'],
});

const cableCrunch: Exercise = {
  id: 'cable-crunch',
  nameEs: 'Crunch en polea arrodillado',
  nameEn: 'Cable Crunch',
  muscles: ['abs'],
  sets: 3,
  reps: { min: 12, max: 15 },
  restSec: 60,
  progression: 'upper',
  instructions: [
    'Polea alta, barra sujeta detrás de la nuca, de rodillas frente a la polea.',
    'Enrolla el tronco llevando los codos hacia las rodillas.',
    'La cadera no se mueve: solo se flexiona la columna.',
    'Exhala al bajar.',
  ],
  commonMistakes: ['Sentarse sobre los talones moviendo la cadera.', 'Jalar con los brazos en vez de con el abdomen.'],
};

const inclinePress: Exercise = {
  id: 'incline-dumbbell-press',
  nameEs: 'Press inclinado con mancuernas',
  nameEn: 'Incline Dumbbell Press',
  muscles: ['chest', 'shoulders'],
  sets: 3,
  reps: { min: 8, max: 12 },
  restSec: 120,
  progression: 'upper',
  instructions: [
    'Banco a 30°.',
    'Igual que el press plano: omóplatos juntos, codos a ~45°.',
    'Enfoque en la parte alta del pecho.',
  ],
  commonMistakes: ['Banco demasiado inclinado (se vuelve press de hombro).', 'Rebotar en el pecho.'],
};

const hammerCurl: Exercise = {
  id: 'dumbbell-hammer-curl',
  nameEs: 'Curl martillo',
  nameEn: 'Dumbbell Hammer Curl',
  muscles: ['biceps'],
  sets: 3,
  reps: { min: 10, max: 12 },
  restSec: 60,
  progression: 'upper',
  instructions: ['Palmas enfrentadas (agarre neutro).', 'Codos pegados.', 'Sube sin balanceo y baja controlado.'],
  commonMistakes: ['Balanceo del cuerpo.', 'Girar las muñecas.'],
};

const seatedRow: Exercise = {
  id: 'seated-cable-row',
  nameEs: 'Remo en polea sentado',
  nameEn: 'Seated Cable Row',
  muscles: ['back'],
  sets: 3,
  reps: { min: 10, max: 12 },
  restSec: 90,
  tempo: 'Jalar en 1 s, 1 s de pausa, regresar en 2–3 s',
  progression: 'upper',
  instructions: [
    'Polea baja, sentado en el suelo o en el banco.',
    'Jala la barra hacia el ombligo.',
    'Junta los omóplatos al final y haz 1 s de pausa.',
  ],
  commonMistakes: ['Balancear el torso hacia atrás.', 'Encoger los hombros.'],
};

const rearDeltFly: Exercise = {
  id: 'dumbbell-rear-delt-fly',
  nameEs: 'Pájaros',
  nameEn: 'Dumbbell Rear Delt Fly',
  muscles: ['rear-delts'],
  sets: 3,
  reps: { min: 12, max: 15 },
  restSec: 60,
  progression: 'upper',
  instructions: [
    'Inclinado a ~45° o boca abajo en banco inclinado. Peso ligero.',
    'Codos levemente flexionados.',
    'Abre los brazos hacia los lados.',
  ],
  commonMistakes: ['Usar demasiado peso y balancear.', 'Juntar omóplatos en vez de abrir los brazos.'],
};

// ---------- Sesiones de gimnasio ----------

export const GYM_SESSIONS: Record<string, GymSession> = {
  'legs-a': {
    id: 'legs-a',
    title: 'Piernas A + abdomen',
    durationMin: 45,
    exercises: [
      {
        id: 'dumbbell-goblet-squat',
        nameEs: 'Sentadilla goblet',
        nameEn: 'Dumbbell Goblet Squat',
        muscles: ['quads', 'glutes'],
        sets: 4,
        reps: { min: 8, max: 12 },
        restSec: 120,
        warmup: STD_WARMUP,
        progression: 'lower',
        instructions: [
          'Mancuerna vertical pegada al pecho.',
          'Pies al ancho de los hombros.',
          'Baja entre los talones con la espalda recta y el pecho arriba.',
          'Rodillas en dirección de las puntas de los pies.',
          'Sube empujando el suelo.',
        ],
        commonMistakes: ['Talones que se levantan.', 'Espalda que se redondea.'],
      },
      {
        id: 'dumbbell-romanian-deadlift',
        nameEs: 'Peso muerto rumano con mancuernas',
        nameEn: 'Dumbbell Romanian Deadlift',
        muscles: ['hamstrings', 'glutes'],
        sets: 3,
        reps: { min: 8, max: 12 },
        restSec: 120,
        progression: 'lower',
        instructions: [
          'Rodillas levemente flexionadas.',
          'Lleva la cadera hacia atrás.',
          'Mancuernas rozando las piernas hasta media espinilla o hasta sentir el estiramiento de los isquios.',
          'Espalda neutra todo el tiempo.',
          'Sube apretando glúteos.',
        ],
        commonMistakes: ['Convertirlo en sentadilla (doblar mucho las rodillas).', 'Redondear la espalda.'],
      },
      {
        id: 'dumbbell-standing-calf-raise',
        nameEs: 'Elevación de talones de pie',
        nameEn: 'Dumbbell Standing Calf Raise',
        muscles: ['calves'],
        sets: 4,
        reps: { min: 12, max: 20 },
        restSec: 60,
        tempo: '2 s de estiramiento abajo, subir en puntas y 1 s de pausa arriba',
        progression: 'lower',
        instructions: [
          'Puntas sobre un escalón o disco, una mancuerna en cada mano.',
          'Baja el talón al máximo y mantén 2 s el estiramiento.',
          'Sube en puntas y haz una pausa de 1 s arriba.',
          'Trabaja las pantorrillas (gemelos y sóleo).',
        ],
        commonMistakes: ['Rebotar abajo sin pausa.', 'Rango corto: no bajar ni subir del todo.'],
      },
      cableCrunch,
      {
        id: 'plank',
        nameEs: 'Plancha',
        nameEn: 'Plank',
        muscles: ['abs'],
        sets: 3,
        timed: { startSec: 30, maxSec: 60, weeklyIncrementSec: 5 },
        restSec: 45,
        tempo: 'Isométrico: mantener la posición',
        bodyweight: true,
        progression: 'upper',
        instructions: [
          'Apoyo en antebrazos y puntas de los pies.',
          'Cuerpo recto de la cabeza a los talones.',
          'Abdomen y glúteos apretados.',
          'Respira de forma continua.',
        ],
        commonMistakes: ['Cadera caída (se arquea la zona lumbar).', 'Cadera muy alta.'],
      },
    ],
  },

  'chest-shoulders': {
    id: 'chest-shoulders',
    title: 'Pecho y hombro',
    durationMin: 60,
    exercises: [
      {
        id: 'dumbbell-bench-press',
        nameEs: 'Press de pecho con mancuernas',
        nameEn: 'Dumbbell Bench Press',
        muscles: ['chest', 'triceps'],
        sets: 4,
        reps: { min: 8, max: 12 },
        restSec: 120,
        warmup: STD_WARMUP,
        progression: 'upper',
        instructions: [
          'Banco plano.',
          'Omóplatos juntos y hacia abajo.',
          'Codos a ~45° del torso.',
          'Baja hasta la altura del pecho y empuja.',
        ],
        commonMistakes: ['Codos abiertos a 90° (estresa el hombro).', 'Despegar los glúteos del banco.'],
      },
      inclinePress,
      {
        id: 'seated-dumbbell-shoulder-press',
        nameEs: 'Press de hombro sentado',
        nameEn: 'Seated Dumbbell Shoulder Press',
        muscles: ['shoulders', 'triceps'],
        sets: 3,
        reps: { min: 8, max: 12 },
        restSec: 90,
        progression: 'upper',
        instructions: [
          'Respaldo casi vertical (75–90°).',
          'Mancuernas a la altura de las orejas.',
          'Empuja hacia arriba sin arquear la zona lumbar.',
        ],
        commonMistakes: ['Arquear la espalda baja.', 'Bajar poco (rango corto).'],
      },
      {
        id: 'dumbbell-fly',
        nameEs: 'Aperturas con mancuernas',
        nameEn: 'Dumbbell Fly',
        muscles: ['chest'],
        sets: 3,
        reps: { min: 12, max: 15 },
        restSec: 75,
        progression: 'upper',
        instructions: [
          'Banco plano, peso ligero.',
          'Brazos casi rectos con codos levemente flexionados.',
          'Abre en arco hasta sentir el estiramiento del pecho.',
          'Cierra como "abrazando un árbol".',
        ],
        commonMistakes: ['Doblar los codos y convertirlo en press.', 'Bajar demasiado con peso pesado.'],
      },
      lateralRaise(4),
      tricepPushdown({ min: 10, max: 15 }),
    ],
  },

  arms: {
    id: 'arms',
    title: 'Brazos + hombro lateral',
    durationMin: 40,
    note: 'Sesión corta: hoy también toca piscina.',
    supersets: [
      [0, 1],
      [2, 3],
    ],
    supersetRestSec: 75,
    exercises: [
      {
        id: 'cable-bicep-curl',
        nameEs: 'Curl en polea con barra',
        nameEn: 'Cable Bicep Curl',
        muscles: ['biceps'],
        sets: 3,
        reps: { min: 10, max: 12 },
        restSec: 60,
        tempo: 'Subir en 1 s, bajar en 3 s',
        progression: 'upper',
        instructions: ['Polea baja, agarre supino (palmas arriba).', 'Codos pegados al cuerpo.', 'Sube hacia el pecho.', 'Baja en 3 s.'],
        commonMistakes: ['Mover los codos hacia adelante.', 'Balancear el torso.'],
      },
      {
        id: 'seated-dumbbell-overhead-tricep-extension',
        nameEs: 'Extensión de tríceps sobre la cabeza',
        nameEn: 'Seated Dumbbell Overhead Tricep Extension',
        muscles: ['triceps'],
        sets: 3,
        reps: { min: 10, max: 12 },
        restSec: 60,
        progression: 'upper',
        instructions: [
          'Sentado en banco con respaldo.',
          'Una mancuerna con ambas manos detrás de la nuca.',
          'Codos apuntando al techo.',
          'Extiende los brazos hacia arriba.',
        ],
        commonMistakes: ['Abrir los codos hacia los lados.', 'Arquear la espalda baja.'],
      },
      hammerCurl,
      tricepPushdown({ min: 12, max: 15 }),
      lateralRaise(3),
    ],
  },

  back: {
    id: 'back',
    title: 'Espalda + hombro posterior',
    durationMin: 60,
    exercises: [
      {
        id: 'cable-lat-pulldown',
        nameEs: 'Jalón al pecho',
        nameEn: 'Cable Lat Pulldown',
        muscles: ['back', 'biceps'],
        sets: 4,
        reps: { min: 8, max: 12 },
        restSec: 120,
        warmup: [{ percent: 50, reps: 10 }],
        progression: 'upper',
        instructions: [
          'Polea alta, sentado o de rodillas.',
          'Agarre prono más ancho que los hombros.',
          'Saca el pecho.',
          'Jala hacia la parte alta del pecho llevando los codos abajo y atrás.',
        ],
        commonMistakes: ['Balancearse hacia atrás.', 'Jalar detrás de la nuca.'],
      },
      {
        id: 'one-arm-dumbbell-row',
        nameEs: 'Remo con mancuerna a una mano',
        nameEn: 'One Arm Dumbbell Row',
        muscles: ['back'],
        sets: 3,
        reps: { min: 8, max: 12 },
        perSide: true,
        restSec: 90,
        restNote: 'después de hacer ambos lados',
        progression: 'upper',
        instructions: ['Rodilla y mano del mismo lado sobre el banco.', 'Espalda plana.', 'Jala la mancuerna hacia la cadera.'],
        commonMistakes: ['Girar el torso para subir el peso.', 'Jalar hacia el pecho en vez de hacia la cadera.'],
      },
      seatedRow,
      rearDeltFly,
      {
        id: 'dumbbell-pullover',
        nameEs: 'Pullover con mancuerna',
        nameEn: 'Dumbbell Pullover',
        muscles: ['back', 'chest'],
        sets: 3,
        reps: { min: 12, max: 12 },
        restSec: 60,
        progression: 'upper',
        instructions: [
          'Acostado en el banco.',
          'Mancuerna con ambas manos sobre el pecho.',
          'Baja detrás de la cabeza con los brazos casi rectos.',
          'Regresa a la posición inicial.',
        ],
        commonMistakes: ['Doblar mucho los codos.', 'Arquear la espalda baja al bajar.'],
      },
    ],
  },

  'legs-b': {
    id: 'legs-b',
    title: 'Piernas B + abdomen',
    durationMin: 45,
    exercises: [
      {
        id: 'dumbbell-bulgarian-split-squat',
        nameEs: 'Sentadilla búlgara',
        nameEn: 'Dumbbell Bulgarian Split Squat',
        muscles: ['quads', 'glutes'],
        sets: 3,
        reps: { min: 10, max: 10 },
        perSide: true,
        restSec: 90,
        restNote: 'después de ambas piernas',
        progression: 'lower',
        instructions: [
          'Pie trasero sobre el banco.',
          'Baja la rodilla de atrás hacia el suelo.',
          'Torso levemente inclinado hacia adelante.',
        ],
        commonMistakes: ['Pie delantero demasiado cerca del banco.', 'Rodilla delantera que se va hacia adentro.'],
      },
      {
        id: 'dumbbell-hip-thrust',
        nameEs: 'Hip thrust con mancuerna',
        nameEn: 'Dumbbell Hip Thrust',
        muscles: ['glutes', 'hamstrings'],
        sets: 3,
        reps: { min: 10, max: 12 },
        restSec: 90,
        tempo: 'Subir en 1 s, 1 s apretando glúteos arriba, bajar en 2–3 s',
        progression: 'lower',
        instructions: [
          'Espalda alta apoyada en el banco.',
          'Mancuerna sobre la cadera.',
          'Sube hasta quedar recto como una mesa.',
          'Aprieta glúteos 1 s arriba.',
        ],
        commonMistakes: ['Arquear la zona lumbar arriba.', 'Empujar con la punta de los pies.'],
      },
      {
        id: 'paused-goblet-squat',
        nameEs: 'Sentadilla goblet con pausa',
        nameEn: 'Paused Goblet Squat',
        muscles: ['quads', 'glutes'],
        sets: 3,
        reps: { min: 10, max: 10 },
        restSec: 90,
        tempo: 'Bajar en 2–3 s, 2 s de pausa abajo, subir con fuerza',
        progression: 'lower',
        instructions: ['Igual que la sentadilla goblet.', 'Haz 2 s de pausa abajo en cada repetición.'],
        commonMistakes: ['Relajarse en la pausa (perder la tensión).', 'Talones que se levantan.'],
      },
      {
        id: 'lying-leg-raise',
        nameEs: 'Elevación de piernas acostado',
        nameEn: 'Lying Leg Raise',
        muscles: ['abs'],
        sets: 3,
        reps: { min: 12, max: 15 },
        restSec: 60,
        tempo: 'Subir controlado, bajar en 3 s',
        bodyweight: true,
        progression: 'upper',
        instructions: [
          'Boca arriba, manos bajo los glúteos.',
          'Piernas rectas hasta 90°.',
          'Baja en 3 s sin tocar el suelo.',
        ],
        commonMistakes: ['Arquear la zona lumbar.', 'Dejar caer las piernas.'],
      },
      cableCrunch,
    ],
  },

  // Sábado: segundo estímulo de la semana para pecho, espalda, hombro posterior y brazos.
  // Sin piernas a propósito: descansan entre el viernes (Piernas B) y el lunes (Piernas A).
  upper: {
    id: 'upper',
    title: 'Torso completo',
    durationMin: 50,
    supersets: [[3, 4]],
    supersetRestSec: 75,
    exercises: [{ ...inclinePress, warmup: STD_WARMUP }, seatedRow, rearDeltFly, hammerCurl, tricepPushdown({ min: 12, max: 15 })],
  },
};

// ---------- Natación ----------

export const SWIM_FIXED_NOTE =
  'Nada en óvalo continuo alrededor de la piscina sin tocar paredes; no de esquina a esquina. Con cinturón de nado estático, nada atado en el lugar.';

export const SWIM_DEFINITIONS = [
  {
    term: 'Patada en el borde',
    text: 'Agarrado del borde con los brazos estirados, cuerpo horizontal, patada fuerte.',
  },
  {
    term: 'Patada vertical',
    text: 'En la parte honda, cuerpo vertical, brazos cruzados, mantener la cabeza fuera solo con la patada. Si la piscina no es honda, sustitúyela por patada en el borde.',
  },
];

const min = (m: number) => Math.round(m * 60);

const iv = (name: string, instruction: string, durationSec: number, intensity: SwimIntensity): SwimInterval => ({
  type: 'interval',
  name,
  instruction,
  durationSec,
  intensity,
});

const stretch = (m: number) => iv('Estiramientos', 'Fuera del agua: estira hombros, pecho, espalda y piernas.', min(m), 'fuera');

const VIDEOS = {
  bilateral: { label: 'Respiración bilateral', query: 'respiración bilateral crol' },
  catchUp: { label: 'Catch-up drill', query: 'catch up drill natación' },
  dolphin: { label: 'Patada de delfín', query: 'patada de delfín principiantes' },
  oneArmFly: { label: 'Mariposa a un brazo', query: 'mariposa a un brazo ejercicio' },
} satisfies Record<string, VideoSearch>;

export const SWIM_SESSIONS: Record<string, SwimSession> = {
  endurance: {
    id: 'endurance',
    title: 'Resistencia',
    durationMin: 90,
    blocks: [
      {
        id: 'warmup',
        name: 'Calentamiento',
        summary: 'Óvalo suave alternando libre y pecho',
        parts: [iv('Calentamiento', 'Nado suave en óvalo alternando libre y pecho.', min(10), 'suave')],
      },
      {
        id: 'technique',
        name: 'Técnica',
        summary: 'Libre respirando cada 3 brazadas (bilateral)',
        videos: [VIDEOS.bilateral, VIDEOS.catchUp],
        parts: [iv('Técnica: respiración bilateral', 'Libre en óvalo respirando cada 3 brazadas, alternando lados.', min(10), 'técnica')],
      },
      {
        id: 'main',
        name: 'Principal',
        summary: '3 × 12 min de libre continuo, 2 min de pecho suave entre bloques',
        parts: [
          {
            type: 'repeat',
            times: 3,
            label: 'Bloque',
            parts: [iv('Libre continuo', 'Libre en óvalo a ritmo moderado: puedes hablar entrecortado.', min(12), 'moderado')],
            between: iv('Pecho suave', 'Recupera nadando pecho suave en óvalo.', min(2), 'suave'),
          },
        ],
      },
      {
        id: 'legs',
        name: 'Piernas',
        summary: '6 × (1 min patada en el borde + 30 s descanso)',
        parts: [
          {
            type: 'repeat',
            times: 6,
            label: 'Rep',
            parts: [
              iv('Patada en el borde', 'Agarrado del borde, brazos estirados, cuerpo horizontal, patada fuerte.', 60, 'fuerte'),
              iv('Descanso', 'Respira y suelta las piernas.', 30, 'descanso'),
            ],
          },
        ],
      },
      {
        id: 'extra',
        name: 'Extra',
        summary: 'Pecho continuo a ritmo cómodo',
        parts: [iv('Pecho continuo', 'Pecho en óvalo a ritmo cómodo.', min(11), 'moderado')],
      },
      {
        id: 'cooldown',
        name: 'Calma',
        summary: 'Muy suave de espalda o pecho 5 min + estiramientos 5 min',
        parts: [iv('Calma', 'Muy suave de espalda o pecho en óvalo.', min(5), 'suave'), stretch(5)],
      },
    ],
  },

  intervals: {
    id: 'intervals',
    title: 'Intervalos',
    durationMin: 90,
    blocks: [
      {
        id: 'warmup',
        name: 'Calentamiento',
        summary: 'Óvalo suave',
        parts: [iv('Calentamiento', 'Nado suave en óvalo.', min(10), 'suave')],
      },
      {
        id: 'technique',
        name: 'Técnica',
        summary: 'Patada de delfín boca abajo con brazos estirados',
        videos: [VIDEOS.dolphin],
        parts: [
          iv('Técnica: patada de delfín', 'Boca abajo, brazos estirados al frente, patada de delfín en óvalo. Respira cuando haga falta.', min(10), 'técnica'),
        ],
      },
      {
        id: 'main',
        name: 'Principal',
        summary: '3 rondas de 8 × (30 s libre a tope + 30 s suave), 3 min suaves entre rondas',
        parts: [
          {
            type: 'repeat',
            times: 3,
            label: 'Ronda',
            between: iv('Recuperación entre rondas', 'Nado muy suave en óvalo.', min(3), 'suave'),
            parts: [
              {
                type: 'repeat',
                times: 8,
                label: 'Rep',
                parts: [
                  iv('¡Fuerte!', 'Libre a máxima intensidad en óvalo.', 30, 'máximo'),
                  iv('Suave', 'Nado suave en óvalo para recuperar.', 30, 'suave'),
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'legs',
        name: 'Piernas',
        summary: '10 × (20 s patada en el borde a tope + 20 s descanso)',
        parts: [
          {
            type: 'repeat',
            times: 10,
            label: 'Rep',
            parts: [
              iv('Patada en el borde a tope', 'Agarrado del borde, cuerpo horizontal, patada a máxima intensidad.', 20, 'máximo'),
              iv('Descanso', 'Respira.', 20, 'descanso'),
            ],
          },
        ],
      },
      {
        id: 'second',
        name: 'Segundo bloque',
        summary: '4 × (4 min pecho fuerte + 1 min suave)',
        parts: [
          {
            type: 'repeat',
            times: 4,
            label: 'Rep',
            parts: [
              iv('Pecho fuerte', 'Pecho en óvalo a ritmo fuerte.', min(4), 'fuerte'),
              iv('Suave', 'Nado suave en óvalo.', min(1), 'suave'),
            ],
          },
        ],
      },
      {
        id: 'cooldown',
        name: 'Calma',
        summary: 'Muy suave 8 min + estiramientos 5 min',
        parts: [iv('Calma', 'Nado muy suave en óvalo.', min(8), 'suave'), stretch(5)],
      },
    ],
  },

  'technique-pyramid': {
    id: 'technique-pyramid',
    title: 'Técnica y pirámide',
    durationMin: 90,
    blocks: [
      {
        id: 'warmup',
        name: 'Calentamiento',
        summary: 'Óvalo suave',
        parts: [iv('Calentamiento', 'Nado suave en óvalo.', min(10), 'suave')],
      },
      {
        id: 'butterfly',
        name: 'Mariposa',
        summary: 'Patada de delfín 5 min + mariposa a un brazo 10 min',
        videos: [VIDEOS.dolphin, VIDEOS.oneArmFly],
        parts: [
          iv('Patada de delfín', 'Boca abajo, brazos estirados, patada de delfín en óvalo.', min(5), 'técnica'),
          iv('Mariposa a un brazo', 'Mariposa con un solo brazo en óvalo, cambiando de brazo en cada lado de la piscina.', min(10), 'técnica'),
        ],
      },
      {
        id: 'pyramid',
        name: 'Pirámide',
        summary: '2-4-6-8-6-4-2 min alternando libre y pecho, 1 min de descanso entre cada uno',
        parts: pyramid([2, 4, 6, 8, 6, 4, 2]),
      },
      {
        id: 'legs',
        name: 'Piernas',
        summary: '5 × (1 min patada vertical o en el borde + 30 s descanso)',
        parts: [
          {
            type: 'repeat',
            times: 5,
            label: 'Rep',
            parts: [
              iv('Patada vertical o en el borde', 'Vertical en lo hondo con brazos cruzados y cabeza fuera; si no es honda, patada en el borde.', 60, 'fuerte'),
              iv('Descanso', 'Respira.', 30, 'descanso'),
            ],
          },
        ],
      },
      {
        id: 'free',
        name: 'Libre elección',
        summary: 'Suave: perrito, espalda o pecho',
        parts: [iv('Libre elección suave', 'Perrito, espalda o pecho, suave, en óvalo.', min(9), 'suave')],
      },
      {
        id: 'cooldown',
        name: 'Calma',
        summary: 'Calma y estiramientos',
        parts: [iv('Calma', 'Nado muy suave en óvalo.', min(5), 'suave'), stretch(5)],
      },
    ],
  },
};

/** Pirámide alternando libre y pecho con 1 min de descanso entre tramos. */
function pyramid(minutes: number[]): SwimInterval[] {
  const out: SwimInterval[] = [];
  minutes.forEach((m, i) => {
    const stroke = i % 2 === 0 ? 'Libre' : 'Pecho';
    out.push(iv(`${stroke} ${m} min`, `${stroke} continuo en óvalo (tramo ${i + 1} de ${minutes.length} de la pirámide).`, min(m), 'moderado'));
    if (i < minutes.length - 1) out.push(iv('Descanso', 'Descansa 1 min.', 60, 'descanso'));
  });
  return out;
}

// ---------- Calendario semanal ----------

export const WEEK: DayPlan[] = [
  { weekday: 1, name: 'Lunes', gym: 'legs-a' },
  { weekday: 2, name: 'Martes', gym: 'chest-shoulders', swim: 'endurance' },
  { weekday: 3, name: 'Miércoles', gym: 'arms', swim: 'intervals' },
  { weekday: 4, name: 'Jueves', gym: 'back' },
  { weekday: 5, name: 'Viernes', gym: 'legs-b', swim: 'technique-pyramid' },
  { weekday: 6, name: 'Sábado', gym: 'upper' },
  { weekday: 0, name: 'Domingo', restNote: 'Descanso (caminar ligero opcional)' },
];

export function dayPlan(weekday: number): DayPlan {
  return WEEK.find((d) => d.weekday === weekday) ?? WEEK[0];
}

/** Todos los ejercicios únicos (por id), para la pantalla de progreso. */
export function allExercises(): Exercise[] {
  const map = new Map<string, Exercise>();
  for (const s of Object.values(GYM_SESSIONS)) for (const e of s.exercises) if (!map.has(e.id)) map.set(e.id, e);
  return [...map.values()];
}
