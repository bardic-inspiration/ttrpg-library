// Lucide `lock` and `lock-open` (ISC).
import { Icon, type IconProps } from './Icon.tsx';

export default function LockIcon({ open, ...props }: IconProps & { open?: boolean }) {
  return (
    <Icon {...props}>
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d={open ? 'M7 11V7a5 5 0 0 1 9.9-1' : 'M7 11V7a5 5 0 0 1 10 0v4'} />
    </Icon>
  );
}
