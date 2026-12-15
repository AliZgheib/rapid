import type { Metadata } from "next";
import { team } from "@/lib/team";

export const metadata: Metadata = { title: "Team" };

export default function TeamPage() {
  return (
    <main className="stage-wrap screen team-screen">
      <header className="banner">
        <p className="eyebrow">Team T02</p>
        <h1>The team</h1>
        <p className="banner-lead">
          Five students in COMP 8700 Introduction to Artificial Intelligence, University of Windsor.
        </p>
      </header>

      <div className="team-grid">
        {team.map((m) => (
          <article key={m.name} className="card member">
            <div className="monogram" aria-hidden="true">
              {m.initials}
            </div>
            <h3>{m.name}</h3>
            {m.focus && m.focus.length > 0 && (
              <ul className="tags">
                {m.focus.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
    </main>
  );
}
