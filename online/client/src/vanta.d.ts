declare module 'vanta/src/vanta.fog.js' {
  const FOG: (opts: Record<string, unknown>) => { destroy: () => void };
  export default FOG;
}
declare module 'three' {
  const THREE: unknown;
  export = THREE;
}
