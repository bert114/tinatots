/** Only an explicit Vite development build may expose developer diagnostics. */
export function isDevelopmentBuild(env = import.meta.env) {
  return env?.MODE === 'development' && env?.DEV === true && env?.PROD !== true;
}
