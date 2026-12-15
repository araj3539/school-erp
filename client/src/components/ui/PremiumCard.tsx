import { cn } from "../../utils";

interface CardProps {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
  glass?: boolean;
  gradient?: boolean;
}

export function PremiumCard({
  children,
  className,
  hover = true,
  glass = false,
  gradient = false,
}: CardProps) {
  return (
    <div
      className={cn(
        "surface relative overflow-hidden transition-all duration-200",
        hover && "group hover:border-primary-400/50 hover:shadow-lift",
        glass && "backdrop-blur-2xl",
        gradient && "bg-gradient-to-br from-white/90 via-primary-50/30 to-indigo-50/20",
        className,
      )}
    >
      {children}
    </div>
  );
}

interface CardHeaderProps {
  children: React.ReactNode;
  className?: string;
}

export function PremiumCardHeader({ children, className }: CardHeaderProps) {
  return <div className={cn("border-b border-slate-200/70 px-6 py-4", className)}>{children}</div>;
}

interface CardContentProps {
  children: React.ReactNode;
  className?: string;
}

export function PremiumCardContent({ children, className }: CardContentProps) {
  return <div className={cn("p-6", className)}>{children}</div>;
}

interface CardFooterProps {
  children: React.ReactNode;
  className?: string;
}

export function PremiumCardFooter({ children, className }: CardFooterProps) {
  return <div className={cn("border-t border-slate-200/70 px-6 py-4", className)}>{children}</div>;
}
