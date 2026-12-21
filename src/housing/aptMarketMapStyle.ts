export const aptMarketMapCenter = [37.505648,126.996732] as const;
export const aptMarketMapKakaoLevel = 7; // Kakao's road map labels this scale 1 km.

export function aptMarketMapColor(strength: number) {
  const position = Math.min(1,Math.max(0,strength));
  const hue = Math.round(220 + position * 140) % 360;
  return {
    bg:`hsl(${hue} 82% 89%)`,
    fg:`hsl(${hue} 78% 23%)`,
    stroke:`hsl(${hue} 66% 46%)`,
    fill:`hsl(${hue} 76% 48%)`,
  };
}
