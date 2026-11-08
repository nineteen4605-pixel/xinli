import React from 'react';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface PageHeaderProps {
  title: React.ReactNode | string;
  subtitle?: React.ReactNode | string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  extra?: React.ReactNode;
  className?: string;
  id?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  icon,
  badge,
  breadcrumbs,
  extra,
  className = '',
  id = 'page-header'
}) => {
  return (
    <div
      id={id}
      className={`bg-gradient-to-r from-slate-900/90 via-indigo-950/60 to-slate-900/90 text-white p-5 sm:p-6 rounded-2xl sm:rounded-3xl shadow-lg border border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 transition-all ${className}`}
    >
      <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
        {icon && (
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-cyan-500/15 text-cyan-400 flex items-center justify-center border border-cyan-500/30 shrink-0 shadow-[0_0_15px_rgba(0,229,255,0.15)]">
            {icon}
          </div>
        )}
        <div className="min-w-0 space-y-1">
          {breadcrumbs && breadcrumbs.length > 0 && (
            <div className="flex items-center gap-2 text-xs text-slate-400 font-medium mb-1">
              {breadcrumbs.map((b, i) => (
                <React.Fragment key={i}>
                  {i > 0 && <span className="text-slate-600">/</span>}
                  {b.href ? (
                    <a href={b.href} className="hover:text-cyan-400 transition-colors">
                      {b.label}
                    </a>
                  ) : (
                    <span>{b.label}</span>
                  )}
                </React.Fragment>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <h1 className="text-lg sm:text-xl font-black tracking-tight text-white m-0 truncate">
              {title}
            </h1>
            {badge && <div>{badge}</div>}
          </div>
          {subtitle && (
            <p className="text-slate-400 text-xs mt-1 mb-0 leading-relaxed max-w-2xl font-normal">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {extra && (
        <div className="flex items-center flex-wrap gap-2.5 sm:gap-3 w-full md:w-auto justify-start md:justify-end shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-white/5">
          {extra}
        </div>
      )}
    </div>
  );
};

export default PageHeader;
