import type { ReactNode } from 'react';
import { Button, type ButtonProps } from './Button';

interface IconButtonProps extends Omit<ButtonProps, 'children' | 'aria-label' | 'icon' | 'square'> {
  label: string;
  icon: ReactNode;
}

export function IconButton({ label, icon, ...rest }: IconButtonProps) {
  return <Button {...rest} aria-label={label} title={label} icon={icon} square />;
}
