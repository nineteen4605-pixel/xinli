import React from 'react';

export interface PageShellProps {
  children: React.ReactNode;
  className?: string;
  maxWidth?: string;
  id?: string;
}

export const PageShell: React.FC<PageShellProps> = ({
  children,
  className = '',
  maxWidth = 'max-w-7xl',
  id = 'page-shell'
}) => {
  return (
    <div
      id={id}
      className={`w-full ${maxWidth} mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 text-[var(--text-primary)] transition-all ${className}`}
    >
      {children}
    </div>
  );
};

export default PageShell;
