'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactElement;
  placement?: TooltipPlacement;
  delay?: number;
  disabled?: boolean;
  className?: string;
  id?: string;
}

export function Tooltip({
  content,
  children,
  placement = 'top',
  delay = 150,
  disabled = false,
  className = '',
  id,
}: TooltipProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLElement | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const tooltipId = id || React.useId();

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const scrollX = window.scrollX || window.pageXOffset;
    const scrollY = window.scrollY || window.pageYOffset;

    let top = 0;
    let left = 0;
    const offset = 8;

    switch (placement) {
      case 'bottom':
        top = rect.bottom + scrollY + offset;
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
      case 'top':
      default:
        top = rect.top + scrollY - offset;
        left = rect.left + scrollX + rect.width / 2;
        break;
    }

    setCoords({ top, left });
  }, [placement]);

  const showTooltip = () => {
    if (disabled || !content) return;
    timeoutRef.current = setTimeout(() => {
      updatePosition();
      setIsVisible(true);
    }, delay);
  };

  const hideTooltip = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    setIsVisible(false);
  };

  useEffect(() => {
    if (isVisible) {
      const handleScrollOrResize = () => updatePosition();
      window.addEventListener('scroll', handleScrollOrResize, true);
      window.addEventListener('resize', handleScrollOrResize);
      return () => {
        window.removeEventListener('scroll', handleScrollOrResize, true);
        window.removeEventListener('resize', handleScrollOrResize);
      };
    }
  }, [isVisible, updatePosition]);

  const childElement = children as React.ReactElement<React.HTMLAttributes<HTMLElement> & { ref?: React.Ref<any> }>;
  const child = React.isValidElement(children)
    ? React.cloneElement(childElement, {
        ref: (node: HTMLElement | null) => {
          triggerRef.current = node;
          const { ref } = children as any;
          if (typeof ref === 'function') ref(node);
          else if (ref && typeof ref === 'object') ref.current = node;
        },
        onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
          showTooltip();
          childElement.props.onMouseEnter?.(e);
        },
        onMouseLeave: (e: React.MouseEvent<HTMLElement>) => {
          hideTooltip();
          childElement.props.onMouseLeave?.(e);
        },
        onFocus: (e: React.FocusEvent<HTMLElement>) => {
          showTooltip();
          childElement.props.onFocus?.(e);
        },
        onBlur: (e: React.FocusEvent<HTMLElement>) => {
          hideTooltip();
          childElement.props.onBlur?.(e);
        },
        'aria-describedby': isVisible ? tooltipId : undefined,
      })
    : children;

  const tooltipElement = isVisible && content ? (
    <div
      id={tooltipId}
      role="tooltip"
      className={`ds-tooltip-popup is-${placement} ${className}`.trim()}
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
        pointerEvents: 'none',
      }}
    >
      <div className="ds-tooltip-content">{content}</div>
    </div>
  ) : null;

  return (
    <>
      {child}
      {mounted && tooltipElement && typeof document !== 'undefined'
        ? createPortal(tooltipElement, document.body)
        : null}
    </>
  );
}
