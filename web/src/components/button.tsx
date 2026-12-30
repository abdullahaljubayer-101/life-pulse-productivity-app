import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router";
import { buttonClass, type ButtonLook } from "./button-look.ts";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  look?: ButtonLook;
}

/** Does something on this page. To go to another page, use `ButtonLink`. */
export function Button({ look = "primary", className, ...props }: ButtonProps) {
  return <button type="button" {...props} className={buttonClass(look, className)} />;
}

interface ButtonLinkProps {
  to: string;
  look?: ButtonLook;
  className?: string;
  children: ReactNode;
}

export function ButtonLink({ to, look = "primary", className, children }: ButtonLinkProps) {
  return (
    <Link to={to} className={buttonClass(look, className)}>
      {children}
    </Link>
  );
}
