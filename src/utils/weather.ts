export function weatherLabel(code: number): string {
  if (code === 0) return 'Klarer Himmel';
  if (code <= 3) return 'Wolkig';
  if (code <= 48) return 'Neblig';
  if (code <= 67) return 'Regen';
  if (code <= 77) return 'Schnee';
  if (code <= 82) return 'Regenschauer';
  if (code <= 86) return 'Schneeschauer';
  return 'Gewitter';
}
