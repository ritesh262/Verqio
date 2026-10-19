'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

export type PopoverPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface PopoverProps {
  content: React.ReactNode | ((close: () => void) => React.ReactNode);
  children: React.ReactElement;
  placement?: PopoverPlacement;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  id?: string;
  closeOnClickOutside?: boolean;
}

export function Popover({
  content,
  children,
  placement = 'bottom',
  isOpen: controlledIsOpen,
  onOpenChange,
  className = '',
  id,
  closeOnClickOutside = true,
}: PopoverProps) {
  const [uncontrolledIsOpen, setUncontrolledIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const isControlled = controlledIsOpen !== undefined;
  const open = isControlled ? controlledIsOpen : uncontrolledIsOpen;

  const triggerRef = useRef<HTMLElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const popoverId = id || React.useId();

  useEffect(() => {
    setMounted(true);
  }, []);

  const setOpen = useCallback(
    (newOpen: boolean) => {
      if (!isControlled) {
        setUncontrolledIsOpen(newOpen);
      }
      onOpenChange?.(newOpen);
    },
    [isControlled, onOpenChange]
  );

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const scrollX = window.scrollX || window.pageXOffset;
    const scrollY = window.scrollY || window.pageYOffset;

    let top = 0;
    let left = 0;
    const offset = 8;

    switch (placement) {
      case 'top':
        top = rect.top + scrollY - offset;
        left = rect.left + scrollX + rect.width / 2;
        break;
      case 'left':
        top = rect.top + scrollY + rect.height / 2;
        left = rect.left + scrollX - offset;
        break;
      case 'right':
        top = rect.top + scrollY + rect.height / 2;
        left = rect.right + scrollX + offset;
        break;
      case 'bottom':
      default:
        top = rect.bottom + scrollY + offset;
        left = rect.left + scrollX + rect.width / 2;
        break;
    }

    setCoords({ top, left });
  }, [placement]);

  useEffect(() => {
    if (open) {
      updatePosition();
      const handleScrollOrResize = () => updatePosition();
      window.addEventListener('scroll', handleScrollOrResize, true);
      window.addEventListener('resize', handleScrollOrResize);

      const handleClickOutside = (e: MouseEvent) => {
        if (!closeOnClickOutside) return;
        const target = e.target as Node;
        if (
          triggerRef.current &&
          !triggerRef.current.contains(target) &&
          popoverRef.current &&
          !popoverRef.current.contains(target)
        ) {
          setOpen(false);
        }
      };

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setOpen(false);
        }
      };

      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);

      return () => {
        window.removeEventListener('scroll', handleScrollOrResize, true);
        window.removeEventListener('resize', handleScrollOrResize);
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [open, closeOnClickOutside, setOpen, updatePosition]);

  const childElement = children as React.ReactElement<React.HTMLAttributes<HTMLElement> & { ref?: React.Ref<any> }>;
  const child = React.isValidElement(children)
    ? React.cloneElement(childElement, {
        ref: (node: HTMLElement | null) => {
          triggerRef.current = node;
          const { ref } = children as any;
          if (typeof ref === 'function') ref(node);
          else if (ref && typeof ref === 'object') ref.current = node;
        },
        onClick: (e: React.MouseEvent<HTMLElement>) => {
          setOpen(!open);
          childElement.props.onClick?.(e);
        },
        'aria-expanded': open,
        'aria-haspopup': 'dialog',
      })
    : children;

  const renderedContent = typeof content === 'function' ? content(() => setOpen(false)) : content;

  const popoverElement = open && renderedContent ? (
    <div
      ref={popoverRef}
      id={popoverId}
      role="dialog"
      aria-modal="false"
      className={`ds-popover-panel is-${placement} ${className}`.trim()}
      style={{
        position: 'absolute',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        transform:
          placement === 'top'
            ? 'translate(-50%, -100%)'
            : placement === 'bottom'
            ? 'translate(-50%, 0)'
            : placement === 'left'
            ? 'translate(-100%, -50%)'
            : 'translate(0, -50%)',
        zIndex: 'var(--ds-z-tooltip, 1300)',
      }}
    >
      {renderedContent}
    </div>
  ) : null;

  return (
    <>
      {child}
      {mounted && popoverElement && typeof document !== 'undefined'
        ? createPortal(popoverElement, document.body)
        : null}
    </>
  );
}
