import { useEffect, useState } from "react";
import axios from "axios";

function App() {
  const [apiStatus, setApiStatus] = useState("Checking API...");

  useEffect(() => {
    axios
      .get("http://localhost:3000/api/health")
      .then(() => setApiStatus("Connected"))
      .catch(() => setApiStatus("Disconnected"));
  }, []);

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="flex min-h-screen">
        <aside className="w-64 border-r border-zinc-800 bg-zinc-900 p-6">
          <h1 className="text-2xl font-bold text-emerald-400">
            Tixora Shield
          </h1>

          <p className="mt-2 text-sm text-zinc-500">
            Security Assessment Platform
          </p>

          <nav className="mt-10 space-y-4 text-sm text-zinc-400">
            <div className="text-emerald-400">Dashboard</div>
            <div>Targets</div>
            <div>Assessments</div>
            <div>Reconnaissance</div>
            <div>Findings</div>
            <div>AI Analysis</div>
            <div>Reports</div>
            <div>Audit Logs</div>
          </nav>
        </aside>

        <section className="flex-1 p-8">
          <header className="mb-8">
            <h2 className="text-3xl font-bold">Dashboard</h2>
            <p className="mt-2 text-zinc-500">
              Security assessment overview
            </p>
          </header>

          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            {[
              ["Assessments", "0"],
              ["Total Findings", "0"],
              ["Confirmed", "0"],
              ["Pending Review", "0"],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-zinc-800 bg-zinc-900 p-6"
              >
                <p className="text-sm text-zinc-500">{label}</p>
                <p className="mt-4 text-3xl font-bold">{value}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 rounded-xl border border-zinc-800 bg-zinc-900 p-6">
            <h3 className="font-semibold">System Status</h3>

            <div className="mt-4 flex items-center gap-3">
              <span
                className={`h-3 w-3 rounded-full ${
                  apiStatus === "Connected"
                    ? "bg-emerald-400"
                    : apiStatus === "Disconnected"
                      ? "bg-red-400"
                      : "bg-yellow-400"
                }`}
              />

              <span className="text-sm text-zinc-400">
                API: {apiStatus}
              </span>
            </div>

            <p className="mt-4 text-sm text-zinc-500">
              Tixora Shield development environment
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}

export default App;