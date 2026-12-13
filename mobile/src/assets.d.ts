// The app's sounds (assets/sounds), bundled by Metro: importing one gives its asset number.
declare module "*.m4a" {
  const asset: number;
  export default asset;
}
declare module "*.wav" {
  const asset: number;
  export default asset;
}
