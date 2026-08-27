"use client";

export function HeroActions() {
  function handleSmoothScroll(e: React.MouseEvent<HTMLAnchorElement>, targetId: string) {
    e.preventDefault();
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      window.history.pushState(null, "", `#${targetId}`);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <a
        className="btn-primary"
        href="#github-connection"
        onClick={(e) => handleSmoothScroll(e, "github-connection")}
      >
        Connect repository ↗
      </a>
      <a
        className="btn-secondary"
        href="#repositories"
        onClick={(e) => handleSmoothScroll(e, "repositories")}
      >
        View workspaces ↗
      </a>
    </div>
  );
}
