import type { Metadata } from "next";

export const metadata: Metadata = { title: "About" };

const steps = [
  { title: "Street map", text: "Intersections are nodes. Streets are edges with a length." },
  { title: "Risk score", text: "Each street gets a risk score based on nearby incidents." },
  { title: "Cost rule", text: "A street's cost combines its length and its risk." },
  { title: "Search", text: "A search algorithm finds the lowest-cost route from A to B." },
  { title: "Compare", text: "We compare routes and how hard each algorithm had to work." },
];

const metrics = [
  { title: "Nodes examined", text: "How much searching the algorithm did." },
  { title: "Run time", text: "How fast it ran." },
  { title: "Route length", text: "How much extra distance the route adds." },
  { title: "Route risk", text: "The average risk along the route." },
];

export default function AboutPage() {
  return (
    <main>
      <section className="stage-wrap fold">
        <header className="banner">
          <p className="eyebrow">About the project</p>
          <h1>Finding routes that balance distance and risk.</h1>
          <div className="grid two">
            <div className="card">
              <h3>The problem</h3>
              <p>
                A map gives street lengths, not street safety. A route planner that only counts
                distance can send people along streets with a lot of nearby incidents.
              </p>
            </div>
            <div className="card">
              <h3>Our idea</h3>
              <p>
                Give every street a risk score based on nearby incidents, then search for a route
                that considers both length and risk. The question is how much extra distance buys
                how much safety.
              </p>
            </div>
          </div>
        </header>

        <div>
          <h2>How it works</h2>
          <ol className="steps">
            {steps.map((s) => (
              <li key={s.title}>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2>Algorithms</h2>
          <div className="grid two">
            <div className="card">
              <h3>Dijkstra (uniform-cost search)</h3>
              <p className="muted">
                Always expands the cheapest route so far, so it finds the lowest-cost route.
              </p>
            </div>
            <div className="card">
              <h3>A* search</h3>
              <p className="muted">
                Adds a straight-line distance estimate to guide the search, so it heads toward the
                goal and examines fewer intersections.
              </p>
            </div>
          </div>
          <h2 className="gap-top">What we measure</h2>
          <div className="grid four">
            {metrics.map((m) => (
              <div className="card" key={m.title}>
                <h3>{m.title}</h3>
                <p className="muted">{m.text}</p>
              </div>
            ))}
          </div>

          <h2 className="gap-top">Limitations</h2>
          <ul className="limits">
            <li>
              We use the driving network as a stand-in for a walking network, so one-way rules for
              cars also apply to walkers.
            </li>
            <li>
              Risk scores are estimates from police-reported incidents, so a score of zero does not
              guarantee a street is safe.
            </li>
            <li>
              Incident locations are anonymized to a block, so some incidents may be matched to the
              wrong street.
            </li>
            <li>Five routes in each distance group is a small sample.</li>
            <li>
              On 2,145 of the 5,319 edges, the straight-line distance is slightly longer than the
              stored length, so A* is not guaranteed to be optimal. It matched Dijkstra in all 75
              cases we tested, which is evidence, not proof.
            </li>
          </ul>

          <h2 className="gap-top">Data and status</h2>
          <p className="muted note">
            The Windsor map uses streets from OpenStreetMap and incidents from the Windsor Police
            Service Incident Dashboard (December 2024 to December 2026). The police data is
            anonymized to the block, so locations are approximate. The Home page animates a search
            on a small example map. The Windsor map runs both algorithms on the real
            street network.
          </p>

          <p className="muted note">
            Built with Python and FastAPI for the back end, and Next.js, React and TypeScript for
            this website. A group project for COMP 8700 Introduction to Artificial Intelligence at
            the University of Windsor, taught by Dr. Dan Wu.
          </p>
        </div>
      </section>
    </main>
  );
}
