import * as Dialog from "@radix-ui/react-dialog";
import { useRef, type ReactNode } from "react";

export default function ModalFrame({
  children,
  className,
  title,
  onClose,
}: {
  children: ReactNode;
  className: string;
  title: string;
  onClose: () => void;
}) {
  const previousFocus = useRef<HTMLElement | null>(
    typeof document === "undefined"
      ? null
      : (document.activeElement as HTMLElement)
  );
  const contentRef = useRef<HTMLDivElement>(null);
  return (
    <Dialog.Root
      open
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="modal-backdrop">
          <Dialog.Content
            ref={contentRef}
            className={className}
            aria-describedby={undefined}
            onOpenAutoFocus={event => {
              const initial = contentRef.current?.querySelector<HTMLElement>(
                "[autofocus], [data-safe-cancel]"
              );
              if (initial) {
                event.preventDefault();
                initial.focus();
              }
            }}
            onCloseAutoFocus={event => {
              event.preventDefault();
              if (previousFocus.current?.isConnected)
                previousFocus.current.focus();
            }}
          >
            <Dialog.Title className="sr-only">{title}</Dialog.Title>
            {children}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
