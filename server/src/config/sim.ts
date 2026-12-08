/**
 * Demo simulator settings.
 *
 * SIM_SPEED scales every simulated duration (prep, travel, acceptance). 1 = real time, so the
 * ETA shown matches the quote ("36–46 min"). For a faster class demo set SIM_SPEED=10; ETAs
 * stay consistent with what happens, they're just shorter than the quote.
 * Customer-facing windows (free-cancel grace, 3-minute branch decision) are always real time.
 */
const speed = Number(process.env.SIM_SPEED ?? 1);

export const sim = {
  speed: Number.isFinite(speed) && speed > 0 ? speed : 1,
  /** How often the simulator moves orders along. */
  tickMs: Number(process.env.SIM_TICK_MS ?? 3000),
  /** Restaurant accepts this many (simulated) minutes after the order is placed. */
  acceptAfterMinutes: 1,
  /** …and starts preparing this long after accepting. */
  startPreparingAfterMinutes: 0.5,
  /** Status becomes "arriving" when the courier is this close to the customer. */
  arrivingWithinKm: 0.5,
  /** ETA is pushed to clients at least this often while an order is active (FR-1.5: ≤ 60 s). */
  etaEmitEverySeconds: 30,
  enabled: process.env.SIM_ENABLED !== 'false',
};

/** Simulated minutes → real milliseconds. */
export function simMs(minutes: number): number {
  return (minutes * 60_000) / sim.speed;
}
