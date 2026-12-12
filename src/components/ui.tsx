import React, { ReactNode, useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, Inbox, Loader2, X } from "lucide-react";
import { toPersianDigits } from "utils/format";
import "./ui.css";

export const inputClass = "form-input";
export const selectClass = "form-select";

type Variant = "primary" | "secondary" | "danger" | "success" | "warning" | "ghost";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  loading?: boolean;
  size?: "sm" | "md";
  icon?: ReactNode;
}
export function Button({ variant = "primary", loading, size = "md", icon, className = "", children, disabled, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} disabled={disabled || loading} className={`btn btn-${variant} ${size === "sm" ? "btn-sm" : ""} ${className}`}>
      {loading ? <Loader2 size={15} className="spin" /> : icon}
      {children}
    </button>
  );
}

export function Spinner({ text = "در حال بارگذاری..." }: { text?: string }) {
  return (
    <div className="ui-spinner" role="status">
      <Loader2 size={18} className="spin" />
      <span>{text}</span>
    </div>
  );
}

export function EmptyState({ text = "موردی برای نمایش وجود ندارد", children }: { text?: string; children?: ReactNode }) {
  return (
    <div className="ui-empty">
      <Inbox size={34} />
      <p>{text}</p>
      {children}
    </div>
  );
}

export function Alert({ type = "info", children }: { type?: "info" | "error" | "warning" | "success"; children: ReactNode }) {
  return <div className={`ui-alert ui-alert-${type}`}>{children}</div>;
}

export type BadgeColor = "green" | "red" | "yellow" | "sky" | "slate" | "orange" | "custom" | "purple";
export function Badge({ color = "slate", children }: { color?: BadgeColor; children: ReactNode }) {
  return <span className={`badge badge-${color}`}>{children}</span>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="ui-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className={`ui-modal ui-modal-${size}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="ui-modal-head">
          <h3>{title}</h3>
          <button type="button" className="ui-modal-close" onClick={onClose} aria-label="بستن">
            <X size={18} />
          </button>
        </div>
        <div className="ui-modal-body">{children}</div>
        {footer && <div className="ui-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmText = "تأیید",
  variant = "danger",
  loading,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmText?: string;
  variant?: Variant;
  loading?: boolean;
  error?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            انصراف
          </Button>
          <Button variant={variant} onClick={onConfirm} loading={loading}>
            {confirmText}
          </Button>
        </>
      }
    >
      <div className="ui-confirm">{message}</div>
      {error && <div className="login-error">{error}</div>}
    </Modal>
  );
}

export function Pagination({ page, pages, total, onChange }: { page: number; pages: number; total: number; onChange: (page: number) => void }) {
  if (total === 0) return null;
  const numbers: number[] = [];
  for (let i = Math.max(1, page - 2); i <= Math.min(pages, page + 2); i += 1) numbers.push(i);
  return (
    <div className="ui-pagination">
      <span>
        مجموع {toPersianDigits(total)} مورد — صفحه {toPersianDigits(page)} از {toPersianDigits(pages)}
      </span>
      {pages > 1 && (
        <div>
          <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="صفحه قبل">
            <ChevronRight size={15} />
          </button>
          {numbers.map((number) => (
            <button key={number} type="button" className={number === page ? "active" : ""} onClick={() => onChange(number)}>
              {toPersianDigits(number)}
            </button>
          ))}
          <button type="button" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="صفحه بعد">
            <ChevronLeft size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

export function FormRow({ label, required, hint, error, children }: { label: ReactNode; required?: boolean; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div className="ui-field">
      <label>
        {label} {required && <span className="ui-required">*</span>}
      </label>
      {children}
      {hint && !error && <small>{hint}</small>}
      {error && <small className="ui-field-error">{error}</small>}
    </div>
  );
}

// سربرگ صفحه با همان ساختار طرح (welcome-row)
export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow: string; title: string; subtitle?: string; actions?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | دام‌یار`;
  }, [title]);
  return (
    <div className="welcome-row">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="welcome-meta">{actions}</div>}
    </div>
  );
}
