import React from "react";

const APP_NAME = "Biblioteca digital";

function AuthSplitLayout({ title, description, children }) {
  return (
    <div className="page-shell flex min-h-screen items-center justify-center px-4 py-8">
      <div className="w-full max-w-[420px]">
        <header className="mb-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.32em] text-[var(--text-soft)]">
            {APP_NAME}
          </p>
        </header>

        <section className="glass-panel rounded-[24px] border border-white/60 p-6 shadow-sm sm:p-7">
          <h1 className="text-[1.4rem] font-semibold text-[var(--text-main)] sm:text-[1.55rem]">
            {title}
          </h1>
          {description ? (
            <p className="mt-1.5 text-sm leading-6 text-[var(--text-muted)]">
              {description}
            </p>
          ) : null}
          <div className="mt-6">{children}</div>
        </section>
      </div>
    </div>
  );
}

export default AuthSplitLayout;
