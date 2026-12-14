/** Uniform in [0, 1) from the platform's secure random source. */
export function u01() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}
