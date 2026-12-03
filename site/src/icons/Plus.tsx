// Lucide `plus` (ISC).
import { Icon, type IconProps } from './Icon.tsx';

export default function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </Icon>
  );
}
