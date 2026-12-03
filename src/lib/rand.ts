/** The prototype's deterministic pseudo-random number in [0, 1) for an integer seed. */
export function rnd(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
