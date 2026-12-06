/* eslint-disable @next/next/no-img-element */
// Logo officiel RévisIA. variant="full" : marque + nom ; variant="mark" : marque seule.
export default function Logo({ variant = 'full', height = 36, className = '' }) {
  const mark = variant === 'mark';
  return (
    <img
      src={mark ? '/logo-mark.png' : '/logo.png'}
      alt="RévisIA"
      height={height}
      className={`logo ${mark ? 'logo-mark-img' : 'logo-full-img'} ${className}`.trim()}
      style={{ height, width: 'auto' }}
      decoding="async"
    />
  );
}
