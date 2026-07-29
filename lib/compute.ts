import type { Activity, GoalType, Pace, Sex } from './types';

export interface ComputeInput {
  sex: Sex;
  activity: Activity;
  age: number;
  weightKg: number;
  heightCm: number;
  pace: Pace;
  goalType: GoalType;
}

export interface ComputedGoals {
  goalType: GoalType;
  title: string;
  target: number;        // daily net kcal
  proteinTarget: number; // g
  carbTarget: number;    // g
  fatTarget: number;     // g
  fiberTarget: number;   // g
  water: number;         // L / day
  steps: number;         // steps / day
}

const ACTIVITY_FACTOR: Record<Activity, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very: 1.9,
};

/** kcal/day below TDEE when losing. */
const PACE_DEFICIT: Record<Pace, number> = {
  relaxed: 275,
  steady: 500,
  ambitious: 750,
};

/** kcal/day above TDEE when gaining — deliberately smaller than the deficits,
 *  since a lean gain tops out around 0.5 kg/wk before it turns to fat. */
const PACE_SURPLUS: Record<Pace, number> = {
  relaxed: 200,
  steady: 350,
  ambitious: 500,
};

/** g protein per kg bodyweight. Highest when building, still high when cutting
 *  (muscle retention in a deficit), moderate at maintenance. */
const PROTEIN_PER_KG: Record<GoalType, number> = {
  gain: 2.0,
  lose: 1.6,
  maintain: 1.4,
};

const GOAL_TITLE: Record<GoalType, string> = {
  lose: 'Weight loss',
  gain: 'Muscle gain',
  maintain: 'Maintain',
};

const ACTIVITY_STEPS: Record<Activity, number> = {
  sedentary: 6000,
  light: 8000,
  moderate: 10000,
  active: 12000,
  very: 14000,
};

/**
 * Derive calorie + macro + water + step targets from body metrics and the
 * chosen goal. Mifflin-St Jeor BMR → TDEE → deficit (lose) / surplus (gain) /
 * unchanged (maintain). All outputs are DEFAULTS the user can edit afterward.
 */
export function computeGoals(input: ComputeInput): ComputedGoals {
  const { sex, activity, age, weightKg, heightCm, pace, goalType } = input;

  const bmr =
    sex === 'male'
      ? 10 * weightKg + 6.25 * heightCm - 5 * age + 5
      : 10 * weightKg + 6.25 * heightCm - 5 * age - 161;

  const tdee = bmr * (ACTIVITY_FACTOR[activity] ?? 1.55);

  let target = tdee;
  if (goalType === 'lose') target -= PACE_DEFICIT[pace] ?? 500;
  else if (goalType === 'gain') target += PACE_SURPLUS[pace] ?? 350;
  target = Math.max(1200, Math.round(target / 10) * 10);

  const proteinTarget = Math.round(weightKg * (PROTEIN_PER_KG[goalType] ?? 1.6));
  const fatTarget = Math.round((target * 0.25) / 9);
  const carbTarget = Math.max(
    0,
    Math.round((target - proteinTarget * 4 - fatTarget * 9) / 4),
  );

  // USDA baseline: ~14 g fiber per 1000 kcal, so the target scales with intake.
  const fiberTarget = Math.round((target * 14) / 1000);

  const water = Math.round(weightKg * 0.035 * 10) / 10;
  const steps = ACTIVITY_STEPS[activity] ?? 10000;

  return {
    goalType,
    title: GOAL_TITLE[goalType] ?? 'Maintain',
    target,
    proteinTarget,
    carbTarget,
    fatTarget,
    fiberTarget,
    water,
    steps,
  };
}

/** TDEE only — for the onboarding/Settings focus card timeline, which needs to
 *  recalculate live as the user edits their daily kcal target. */
export function tdeeFor(input: Omit<ComputeInput, 'pace' | 'goalType'>): number {
  const { sex, activity, age, weightKg, heightCm } = input;
  const bmr =
    sex === 'male'
      ? 10 * weightKg + 6.25 * heightCm - 5 * age + 5
      : 10 * weightKg + 6.25 * heightCm - 5 * age - 161;
  return bmr * (ACTIVITY_FACTOR[activity] ?? 1.55);
}

/**
 * Weeks to close a weight gap at a given daily energy gap.
 * 7700 kcal ≈ 1 kg of body mass. Direction-agnostic: works for deficit and
 * surplus alike, which is why it takes the absolute gap.
 */
export function weeksToGoal(weightDeltaKg: number, dailyGapKcal: number): number {
  const gap = Math.abs(dailyGapKcal);
  if (gap < 1 || weightDeltaKg <= 0) return 0;
  return Math.max(1, Math.round((weightDeltaKg * 7700) / (gap * 7)));
}
