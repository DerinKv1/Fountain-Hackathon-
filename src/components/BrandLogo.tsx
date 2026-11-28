import logo from '../branding/voltshield-logo.png';

export function BrandLogo({ className = '' }: { className?: string }) {
  return <img src={logo} alt="VoltShield" width={1254} height={1254}
    className={'aspect-[3.2] shrink-0 rounded-lg bg-white object-cover object-center ' + className} />;
}
