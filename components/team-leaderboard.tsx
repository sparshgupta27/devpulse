"use client";

export type TeamMemberStats = {
  login: string;
  commits: number;
  prsOpened: number;
  prsMerged: number;
  linesChanged: number;
};

type TeamLeaderboardProps = {
  members: TeamMemberStats[];
};

const avatarColors = ["#3b82f6", "#64748b", "#2563eb", "#94a3b8", "#1d4ed8", "#475569"];

function getInitials(login: string): string {
  return login.slice(0, 2).toUpperCase();
}

export function TeamLeaderboard({ members }: TeamLeaderboardProps) {
  const maxCommits = Math.max(...members.map((m) => m.commits), 1);

  if (members.length === 0) {
    return (
      <div className="surface-card p-5 anim-slide-up anim-delay-5">
        <h2 className="section-title">Team Leaderboard</h2>
        <p className="section-subtitle">No contributor data yet</p>
      </div>
    );
  }

  return (
    <div className="surface-card p-5 anim-slide-up anim-delay-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="section-title">Team Leaderboard</h2>
          <p className="section-subtitle">Top contributors by activity</p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        {members.map((member, idx) => {
          const color = avatarColors[idx % avatarColors.length];
          const pct = (member.commits / maxCommits) * 100;

          return (
            <div
              className="anim-slide-left group flex items-center gap-3"
              key={member.login}
              style={{ animationDelay: `${idx * 0.08 + 0.3}s` }}
            >
              {/* Rank */}
              <span className="w-5 text-right text-xs font-bold text-[var(--dp-text-3)]">
                {idx + 1}
              </span>

              {/* Avatar */}
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                style={{ backgroundColor: color }}
              >
                {getInitials(member.login)}
              </div>

              {/* Info */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <p className="truncate text-sm font-medium text-[var(--dp-text)] transition-colors group-hover:text-[var(--dp-accent)]">
                    {member.login}
                  </p>
                  <div className="flex items-center gap-3 text-[10px] text-[var(--dp-text-3)]">
                    <span title="Commits">{member.commits} commits</span>
                    <span title="PRs merged">{member.prsMerged} merged</span>
                  </div>
                </div>

                {/* Activity bar */}
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--dp-surface-2)]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: color,
                      animation: "barGrow 0.8s ease-out both",
                      animationDelay: `${idx * 0.1 + 0.5}s`,
                      transformOrigin: "left"
                    }}
                  />
                </div>

                {/* Stats row */}
                <div className="mt-1 flex items-center gap-3 text-[9px] text-[var(--dp-text-3)]">
                  <span>{member.prsOpened} PRs opened</span>
                  <span>·</span>
                  <span>{member.linesChanged.toLocaleString()} lines changed</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
