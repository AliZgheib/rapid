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

      <section className="about-block">
        <div className="container">
          <header className="section-head">
            <p className="section-label" data-n="01">Method</p>
            <h2>Algorithms</h2>
            <p className="lede">Two standard search algorithms, run on the same street graph and the same cost.</p>
          </header>
          <div className="tiles two">
            <div className="tile">
              <h3>Dijkstra (uniform-cost search)</h3>
              <p className="muted">
                Always expands the cheapest route so far, so it finds the lowest-cost route.
              </p>
            </div>
            <div className="tile">
              <h3>A* search</h3>
              <p className="muted">
                Adds a straight-line distance estimate to guide the search, so it heads toward the
                goal and examines fewer intersections.
              </p>
            </div>
          </div>

          <h3 className="sub-title">What we measure</h3>
          <div className="tiles four">
            {metrics.map((m) => (
              <div className="tile" key={m.title}>
                <h3>{m.title}</h3>
                <p className="muted">{m.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="about-block alt">
        <div className="container">
          <header className="section-head">
            <p className="section-label" data-n="02">Results</p>
            <h2>Experiment</h2>
            <p className="lede">
              We ran Dijkstra and A* on 15 Windsor routes (5 short, 5 medium, 5 long) at 5 risk
              weights, 30 runs each, 4,500 runs in total.
            </p>
          </header>
          <div className="tiles three">
            <div className="tile tone-blue">
              <p className="stat blue">62%</p>
              <h3>fewer nodes examined</h3>
              <p className="muted">
                A* reached the same cost as Dijkstra, our baseline, on every route and risk weight,
                with far less searching. It was also about 32% faster.
              </p>
            </div>
            <div className="tile tone-green">
              <p className="stat green">22%</p>
              <h3>less risk exposure</h3>
              <p className="muted">
                At the default risk weight, the safer route added only about 0.4% to the distance,
                roughly 11 m on average.
              </p>
            </div>
            <div className="tile tone-amber">
              <p className="stat amber">0.9%</p>
              <h3>longer, up to risk weight 2</h3>
              <p className="muted">
                Past risk weight 2, a safer route can add much more distance, depending on the route.
                A* still searches less than Dijkstra, but its lead shrinks, because its heuristic
                only measures distance, not risk.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="about-block">
        <div className="container">
          <header className="section-head">
            <p className="section-label" data-n="03">Honesty</p>
            <h2>Limitations</h2>
            <p className="lede">What these results do and do not tell you.</p>
          </header>
          <ol className="limit-list">
            <li>
              Our street map is built for cars, so routes follow one-way rules that do not apply to
              people walking.
            </li>
            <li>
              Risk scores are estimates from police-reported incidents, so a score of zero does not
              guarantee a street is safe.
            </li>
            <li>
              The incident locations are anonymized to a block, so some incidents may be matched to
              the wrong street.
            </li>
            <li>
              The incident data is historical and should be treated as approximate, not a guarantee
              of present safety.
            </li>
          </ol>
        </div>
      </section>

      <section className="about-block alt">
        <div className="container">
          <header className="section-head">
            <p className="section-label" data-n="04">Background</p>
            <h2>Data and status</h2>
          </header>
          <div className="tiles two">
            <div className="tile">
              <h3>Data</h3>
              <p className="muted">
                The Windsor map uses streets from OpenStreetMap and incidents from the Windsor Police
                Service Incident Dashboard (December 2024 to December 2026). The police data is
                anonymized to the block, so locations are approximate. The Home page animates a
                search on a small example map. The Windsor map runs both algorithms on the real
                street network.
              </p>
            </div>
            <div className="tile">
              <h3>Built with</h3>
              <p className="muted">
                Python and FastAPI for the back end, and Next.js, React and TypeScript for this
                website. A group project for COMP 8700 Introduction to Artificial Intelligence at
                the University of Windsor, taught by Dr. Dan Wu.
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
