/** 見本の画面の左上に出す小さな印（作りもののシステムの印。実在の会社のロゴは使わない） */
export function LogoSymbol({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="6" fill="#ffd85a" />
      <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#16334d" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
