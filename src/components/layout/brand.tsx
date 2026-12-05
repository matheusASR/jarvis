import { Orbit } from 'lucide-react';
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Orbit size={23} strokeWidth={2} aria-hidden="true" />
      </span>
      <div>
        <strong>Jarvis</strong>
        <small>Body. Wallet. Mind.</small>
      </div>
    </div>
  );
}
