import {
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';

export function useDropdownMenu(
  initialOpen = false,
  options?: {
    isOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    outsideRef?: RefObject<HTMLElement>;
  },
) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [localOpen, setLocalOpen] = useState(initialOpen);
  const isOpen = options?.isOpen ?? localOpen;
  const onOpenChange = options?.onOpenChange;
  const outsideRef = options?.outsideRef;
  const setIsOpen = (open: boolean) => {
    setLocalOpen(open);
    onOpenChange?.(open);
  };

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const handleOutside = (event: Event) => {
      const target = event.target as Node;

      if (
        !menuRef.current?.contains(target) &&
        !outsideRef?.current?.contains(target)
      ) {
        setLocalOpen(false);
        onOpenChange?.(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLocalOpen(false);
        onOpenChange?.(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('focusin', handleOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener(
        'mousedown',
        handleOutside,
      );
      document.removeEventListener(
        'focusin',
        handleOutside,
      );
      document.removeEventListener(
        'keydown',
        handleKeyDown,
      );
    };
  }, [isOpen, onOpenChange, outsideRef]);

  return {
    menuRef,
    isOpen,
    setIsOpen,
    openMenu: () => setIsOpen(true),
    closeMenu: () => setIsOpen(false),
    toggleMenu: () => setIsOpen(!isOpen),
  };
}
