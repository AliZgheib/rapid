import type { Metadata } from "next";
import { team } from "@/lib/team";

export const metadata: Metadata = { title: "Team" };

export default function TeamPage() {
  return (
    <main className="stage-wrap screen team-screen">
      <div className="team-split">
        <section>
          <p className="eyebrow">Team T02</p>
          <h1>The team</h1>
          <dl className="team-facts">
            <div>
              <dt>Course</dt>
              <dd>COMP 8700 Introduction to Artificial Intelligence</dd>
            </div>
            <div>
              <dt>Instructor</dt>
              <dd>Dr. Dan Wu</dd>
            </div>
            <div>
              <dt>Project</dt>
              <dd>RAPID: Risk-Aware Pedestrian Routing Integrating Distance</dd>
            </div>
            <div>
              <dt>Term</dt>
              <dd>Fall 2026, University of Windsor</dd>
            </div>
          </dl>
        </section>

        <section className="card team-list">
          <h3>Members</h3>
          <ul>
            {team.map((m) => (
              <li key={m.name}>
                <span className="team-dot" aria-hidden="true">
                  {m.initials}
                </span>
                {m.name}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
