import { useState } from 'react';

// Shows the doctor's photo when a URL exists, otherwise their initials.
export default function Avatar({ name = '', src, size = 72 }) {
  const [broken, setBroken] = useState(false);
  const initials = name.replace(/^Dr\.?\s*/i, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const style = { width: size, height: size, fontSize: size * 0.36 };
  if (src && !broken) {
    return <img className="avatar" style={style} src={src} alt={name} onError={() => setBroken(true)} />;
  }
  return <span className="avatar" style={style} aria-label={name}>{initials || '?'}</span>;
}
