import { TopNav } from "@/components/top-nav";
import { RepoConnector } from "@/components/repo-connector";
import { RepoList } from "@/components/repo-list";

export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <main className="min-h-screen">
      <TopNav activeRepoId={null} subtitle="Answers about a repo's review process, not a dashboard" />

      <section className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-6">
        <div id="github-connection">
          <RepoConnector />
        </div>

        <div>
          <h2 className="text-lg font-semibold text-[var(--dp-text)]">Your repositories</h2>
          <p className="mt-1 text-sm text-[var(--dp-text-3)]">
            Pick one to chat with its code, get verdicts on its review process, or explore its structure.
          </p>
        </div>

        <RepoList />

        <footer className="border-t border-[var(--dp-border)] pb-6 pt-4 text-center">
          <p className="text-xs text-[var(--dp-text-3)]">
            DevPulse — answers operational questions about a repo&apos;s review process from its GitHub event stream.
          </p>
        </footer>
      </section>
    </main>
  );
}
