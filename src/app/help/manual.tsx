// Content of the user manual (/help). One source for the online dashboard and the desktop app:
// the few places that differ read EDITION. Chapter ids are linked from the help button on each
// page (components/help-button.tsx); keep them stable.
import type { ReactNode } from "react";
import { EDITION } from "@/lib/edition";

export type Topic = { id: string; title: string; body: ReactNode };
export type Chapter = { id: string; title: string; summary: string; topics: Topic[] };
export type Part = { title: string; chapters: Chapter[] };

const desktop = EDITION === "desktop";

// ---------------------------------------------------------------- building blocks

export function P({ children }: { children: ReactNode }) {
  return <p className="text-copy-14 text-gray-1000">{children}</p>;
}

/** Name of something on screen (button, field, menu item). */
export function Ui({ children }: { children: ReactNode }) {
  return <span className="font-medium text-gray-1000">{children}</span>;
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="flex flex-col gap-2">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3 text-copy-14">
          <span className="grid size-5 shrink-0 translate-y-px place-items-center rounded-full bg-blue-100 text-label-12 font-semibold text-blue-900 tabular-nums">
            {i + 1}
          </span>
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ol>
  );
}

function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="flex flex-col gap-1.5 pl-5 text-copy-14 marker:text-gray-700 [list-style:disc]">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

/** Field reference: what each input on the page means. */
function Fields({ rows }: { rows: [string, ReactNode, string?][] }) {
  return (
    <div className="overflow-x-auto rounded-md shadow-border">
      <table className="w-full min-w-[520px] text-label-13">
        <thead className="bg-background-200 text-gray-900">
          <tr>
            <th className="w-[34%] px-3 py-2 text-left font-medium">Field</th>
            <th className="px-3 py-2 text-left font-medium">Meaning</th>
            <th className="w-20 px-3 py-2 text-left font-medium">Unit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, meaning, unit]) => (
            <tr key={name} className="border-t border-gray-alpha-400 align-top">
              <td className="px-3 py-2 font-medium">{name}</td>
              <td className="px-3 py-2 text-copy-13 text-gray-1000">{meaning}</td>
              <td className="px-3 py-2 text-gray-900">{unit ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Callout({ tone = "note", children }: { tone?: "note" | "tip" | "warning"; children: ReactNode }) {
  const style = {
    note: ["Note", "bg-blue-100 text-blue-1000 shadow-[inset_3px_0_0_var(--color-blue-700)]"],
    tip: ["Tip", "bg-green-100 text-green-1000 shadow-[inset_3px_0_0_var(--color-green-700)]"],
    warning: ["Important", "bg-amber-100 text-amber-1000 shadow-[inset_3px_0_0_var(--color-amber-700)]"],
  }[tone];
  return (
    <div className={`rounded-sm px-4 py-3 text-copy-13 ${style[1]}`}>
      <span className="font-semibold">{style[0]}. </span>
      {children}
    </div>
  );
}

function Formula({ children }: { children: ReactNode }) {
  return <p className="rounded-sm bg-background-200 px-4 py-2.5 font-mono text-[13px] text-gray-1000 shadow-border">{children}</p>;
}

// ---------------------------------------------------------------- content

export const MANUAL: Part[] = [
  {
    title: "Getting started",
    chapters: [
      {
        id: "getting-started",
        title: "Introduction",
        summary: "What the application does and how a study is organized.",
        topics: [
          {
            id: "about",
            title: "About this application",
            body: (
              <>
                <P>
                  BESS Optimization for the Flexibility of Coal PP finds the battery energy storage system (BESS) size and the hourly
                  dispatch that serve the load at the lowest total cost, given the limits of each generator. A second module checks the
                  financial feasibility of the BESS (NPV, IRR, payback).
                </P>
                <P>
                  You describe the system on the input pages, run the optimization model, and read the results. Every number on the
                  result pages comes from a real model run; before a run, values show as —.
                </P>
                {desktop ? (
                  <Callout>
                    This is the desktop edition. The model runs on this computer with the open-source solvers HiGHS and SCIP. No
                    internet connection, account or sign-in is needed, and all runs are saved on this computer.
                  </Callout>
                ) : (
                  <Callout>
                    This is the online edition. Runs are queued and computed on the model computer (HiGHS, SCIP) or a licensed Gurobi
                    worker, and results are stored in the cloud so anyone signed in can open them.
                  </Callout>
                )}
              </>
            ),
          },
          {
            id: "workflow",
            title: "Workflow at a glance",
            body: (
              <>
                <P>A study follows the numbered steps in the sidebar, top to bottom:</P>
                <Steps
                  items={[
                    <>
                      <Ui>Load Profile</Ui>: pick the load file and the time range.
                    </>,
                    <>
                      <Ui>Generator Data</Ui>: enter each unit’s limits and cost.
                    </>,
                    <>
                      <Ui>Solar PV Data</Ui> (optional): add a PV unit.
                    </>,
                    <>
                      <Ui>BESS Data</Ui>: set the battery limits, efficiency and costs.
                    </>,
                    <>
                      <Ui>Sensitivity & Scenario</Ui>: the unserved-load penalty, how the BESS works with its paired plant, exact
                      capacity factors and (optional) extra scenarios.
                    </>,
                    <>
                      <Ui>Run model</Ui>: check <Ui>Simulation control</Ui> and press <Ui>Run model</Ui>.
                    </>,
                    <>
                      Read the outcome in <Ui>Run results</Ui>, where each case is screened as technically feasible or not. Send the
                      feasible cases to <Ui>Feasibility analysis</Ui> for the business case, and compare earlier runs in{" "}
                      <Ui>Run history</Ui>.
                    </>,
                  ]}
                />
                <Callout tone="tip">
                  The fastest start is <Ui>Settings → Load project defaults</Ui> (bottom of the sidebar). It fills every page with
                  the project’s reference inputs, which you can then adjust.
                </Callout>
              </>
            ),
          },
          {
            id: "screen-layout",
            title: "Screen layout",
            body: (
              <>
                <List
                  items={[
                    <>
                      <Ui>Sidebar</Ui> (left): the pages, grouped into Model input, Run and Results. Collapse it with the round button
                      on its edge; the choice is remembered.
                    </>,
                    <>
                      <Ui>Step badges</Ui>: the small number on each input page icon shows its state. Green = complete, amber = inputs
                      missing (hover the item to see which), grey = optional page switched off.
                    </>,
                    <>
                      <Ui>Model status</Ui> (bottom of the sidebar): the state of the latest run: no runs yet, queued, running,
                      completed, stopped or failed.
                    </>,
                    <>
                      <Ui>Settings</Ui> (bottom of the sidebar): the menu for defaults, export, import and restore.
                    </>,
                    <>
                      <Ui>Manual</Ui> (turquoise button, bottom right of every page): opens this manual at the chapter for the
                      current page. The <Ui>Glossary</Ui> tab at the top of the manual explains every term, abbreviation and
                      formula (CF, EAF, SOC, NPV and more).
                    </>,
                    <>
                      <Ui>Page header</Ui> (top): page title and short description. The button on the right collapses or expands all
                      sections of the page at once. On Run model, <Ui>Simulation control</Ui> and the <Ui>Run model</Ui> button sit
                      here too.
                    </>,
                    <>
                      <Ui>Sections</Ui>: every card can be collapsed with the arrow at its top right. Collapsed sections keep their
                      values; each page opens with all sections expanded.
                    </>,
                  ]}
                />
                <P>
                  Inputs are kept as you type and stay when you move between pages{desktop ? " or close the app" : ""}. Hover a field
                  label to see the name of the model parameter it sets; labels with a dotted underline (for example P<sub>max</sub>)
                  also explain the field.
                </P>
              </>
            ),
          },
          ...(desktop
            ? [{
                id: "starting",
                title: "Starting and closing the app",
                body: (
                  <>
                    <P>
                      Open <Ui>BESS IP Desktop</Ui> from the Start menu or the desktop shortcut. A start screen shows while the model
                      engine starts (usually 5–15 seconds); the dashboard then opens. There is no sign-in.
                    </P>
                    <P>
                      Closing the window stops the engine. If a run is still in progress, the app asks first, because closing stops
                      that run.
                    </P>
                    <Callout>
                      Only one copy of the app runs at a time. Opening it again brings the open window to the front.
                    </Callout>
                  </>
                ),
              }]
            : []),
        ],
      },
    ],
  },
  {
    title: "Model inputs",
    chapters: [
      {
        id: "load-data",
        title: "Load Profile",
        summary: "Load file, columns and time range.",
        topics: [
          {
            id: "load-file",
            title: "Load file",
            body: (
              <>
                <P>
                  The load file is a CSV with one row per time step: a timestamp column and a load column in MW. Extra columns (for
                  example a PV availability profile) can stay in the file.
                </P>
                <List
                  items={[
                    <>
                      <Ui>Model folder</Ui>: pick one of the load files that come with the model.
                    </>,
                    <>
                      <Ui>Upload CSV</Ui>: use your own file. The column separator (comma, semicolon or tab) is detected
                      automatically.
                    </>,
                  ]}
                />
                <P>
                  The page has three sections, top to bottom: <Ui>Load data source</Ui>, <Ui>Load profile</Ui> and{" "}
                  <Ui>Simulation period</Ui>. The check box under the file shows whether it was read, the separator found and the
                  number of rows and columns. A preview of the first rows and a chart of the selected load appear at the bottom.
                </P>
              </>
            ),
          },
          {
            id: "load-profile",
            title: "Load profile",
            body: (
              <Fields
                rows={[
                  ["Profile type", <>
                    <Ui>Chronological</Ui> uses the time series as it is. <Ui>Ordered Base</Ui> builds one representative day: for
                    each hour, the loads of all days are sorted from low to high and the chosen percentile is taken (P50 = median, P90 = a high-load day).{" "}
                    <Ui>Occurrence Base</Ui> also builds one representative day, using for each hour the most frequently occurring load (mode).
                  </>],
                  ["Timestamp column", "Column with the date and time. Only date columns are offered."],
                  ["Load column", "Column with the load. Only numeric columns are offered.", "MW"],
                  ["Data interval", "Time between rows. Filled in from the file when it is opened.", "min"],
                  ["Load percentile", "Ordered Base only: which percentile to use, 0–100.", "P%"],
                ]}
              />
            ),
          },
          {
            id: "period",
            title: "Simulation period",
            body: (
              <>
                <Fields
                  rows={[
                    ["Start", "First day to model; the period starts at 00:00 of that day. Empty = first row of the file. Chronological only."],
                    ["Duration", "Length of the period. Empty = to the end of the file. Ordered Base and Occurrence Base always model 24 hours.", "hours"],
                  ]}
                />
                <P>
                  Costs are reported per year. The model scales the modeled period to one year automatically; there is nothing to
                  enter:
                </P>
                <Formula>Annualization factor = 365 × 24 ÷ duration (hours)</Formula>
                <Callout tone="tip">
                  Long periods solve slowly. Test a setup with a few days first, then run the full period.
                </Callout>
              </>
            ),
          },
        ],
      },
      {
        id: "generators",
        title: "Generator Data",
        summary: "Unit limits and generation cost.",
        topics: [
          {
            id: "units",
            title: "Adding units",
            body: (
              <>
                <P>
                  Each generator is a full-width card with three sections: <Ui>Technical</Ui>, <Ui>Commercial</Ui> and{" "}
                  <Ui>Operational</Ui>. There are three ways to fill them:
                </P>
                <List
                  items={[
                    <>
                      <Ui>Template</Ui>: load a generator set from the model files.
                    </>,
                    <>
                      <Ui>Import CSV</Ui>: read units from a CSV on this computer. It replaces the current units.
                    </>,
                    <>
                      <Ui>Add unit</Ui>: add an empty card and type the values.
                    </>,
                  ]}
                />
                <P>
                  Set <Ui>Status</Ui> to <Ui>Off</Ui> to leave a unit out of the run without deleting it. Unit names must be unique.
                </P>
              </>
            ),
          },
          {
            id: "technical",
            title: "Technical",
            body: (
              <Fields
                rows={[
                  ["Status", <>
                    <Ui>On</Ui>: the unit takes part in the run. <Ui>Off</Ui>: it is left out (its values are kept).
                  </>],
                  ["Initial status", <>
                    <Ui>Optimized</Ui>: the model decides whether the unit starts ON or OFF. <Ui>On</Ui> / <Ui>Off</Ui>: fixed at the start.
                  </>],
                  ["Pmax", "Maximum output power that can be delivered.", "MW"],
                  ["Pmin", "Minimum produced power. The share of Pmax is shown below the field.", "MW"],
                  ["Ramp up / down", "Largest change of output per minute. Empty = no limit.", "MW/min"],
                  ["Min UP / DOWN", "Shortest time the unit must stay ON / OFF after switching. Empty = 24 hours.", "hours"],
                ]}
              />
            ),
          },
          {
            id: "cost",
            title: "Commercial: cost method and curve",
            body: (
              <>
                <P>The hourly generation cost of a unit producing P MW is:</P>
                <Formula>C(P) = α·P² + β·P + γ</Formula>
                <Fields
                  rows={[
                    ["Manual", "You enter α (quadratic), β (linear) and γ (no-load cost)."],
                    ["Fitted", "The model fits α and β to the unit's marginal cost points (γ = 0). The fitted values are shown on the card."],
                    ["Piecewise", "The model uses the unit's marginal cost points directly: straight lines between the points, held flat beyond the first and last point."],
                  ]}
                />
                <P>
                  For Fitted and Piecewise, the card shows the unit’s own <Ui>Marginal cost points</Ui> (output in MW, marginal cost
                  in $/MWh): add, edit or delete them right there. Next to them, the <Ui>Marginal cost curve</Ui> shows the cost the
                  model will use as a line, the points as dots and the P<sub>min</sub>–P<sub>max</sub> range shaded. It updates as
                  you type.
                </P>
                <P>
                  For Manual and Fitted, the quadratic cost is split into straight-line segments (15 by default) so that every solver
                  can handle it.
                </P>
              </>
            ),
          },
          {
            id: "capacity-factor",
            title: "Operational: capacity factor limits",
            body: (
              <Fields
                rows={[
                  ["Capacity factor (min)", "Lowest average output over the run, as a share of Pmax.", "%"],
                  ["EAF (max)", "Equivalent availability factor: highest average output over the run.", "%"],
                ]}
              />
            ),
          },
          {
            id: "marginal-cost-points",
            title: "Marginal cost points",
            body: (
              <P>
                The table at the bottom lists the points of all units in one place, for importing and bulk edits: loading (MW) and
                marginal cost ($/MWh) pairs, each belonging to the unit named in its first column (the name must match the unit card
                exactly). Load the points from the model file, import a CSV, or add rows by hand. It is the same data the unit cards
                show. Only units with the Fitted or Piecewise cost method use them.
              </P>
            ),
          },
        ],
      },
      {
        id: "solar-pv",
        title: "Solar PV Data",
        summary: "Optional PV unit and its availability profile.",
        topics: [
          {
            id: "pv-setup",
            title: "Setting up PV",
            body: (
              <>
                <P>
                  Switch on <Ui>Include in run</Ui> to add one PV unit. Its output each hour is:
                </P>
                <Formula>PV output = installed capacity × availability (0–1)</Formula>
                <Fields
                  rows={[
                    ["PV unit name", "Name used in the results."],
                    ["Installed capacity", "Nameplate capacity.", "MW"],
                    ["Marginal cost", "Cost per MWh produced.", "$/MWh"],
                    ["Availability column", "Column of the load file with values 0–1 (0 = no output, 1 = full capacity)."],
                    ["PV percentile", "Ordered Base profiles only.", "P%"],
                    ["Allow PV curtailment", "On: the model may use less PV than available. Off: all available PV must be used (must-take)."],
                  ]}
                />
                <Callout>The availability column is read from the load file, so select the load file first.</Callout>
              </>
            ),
          },
        ],
      },
      {
        id: "bess",
        title: "BESS Data",
        summary: "Battery limits, efficiency and costs.",
        topics: [
          {
            id: "bess-spec",
            title: "BESS specification",
            body: (
              <>
                <P>
                  Switch on <Ui>Include in run</Ui> to model a BESS. You can type the values or load a BESS template.
                </P>
                <Fields
                  rows={[
                    ["Maximum power", "Upper limit for the BESS power. When sizing, the model picks any value up to this.", "MW"],
                    ["Duration", "Energy-to-power ratio.", "hours"],
                    ["Maximum energy", "Shown for reference: maximum power × duration.", "MWh"],
                    ["Charge / discharge efficiency", "Share of energy kept when charging / discharging. Round-trip = product of both.", "%"],
                  ]}
                />
              </>
            ),
          },
          {
            id: "soc",
            title: "State of charge",
            body: (
              <Fields
                rows={[
                  ["Minimum / maximum SOC", "Usable range of the battery.", "%"],
                  ["Initial SOC", "Charge level at the first time step. Must lie between minimum and maximum.", "%"],
                  ["Cyclic SOC", "On: the battery must end the period at the same level it started. Prevents the model from emptying it for free."],
                ]}
              />
            ),
          },
          {
            id: "bess-costs",
            title: "Costs",
            body: (
              <>
                <Fields
                  rows={[
                    ["Overnight capital cost", "Investment per unit of energy capacity.", "$/kWh"],
                    ["Fixed O&M", "Yearly fixed cost per unit of power capacity.", "$/kW·yr"],
                    ["Discount rate", "Used to turn the investment into an equal yearly cost.", "%"],
                    ["Economic lifetime", "Years over which the investment is recovered.", "years"],
                  ]}
                />
                <P>The investment is converted to a yearly cost with the capital recovery factor of the discount rate and lifetime.</P>
              </>
            ),
          },
        ],
      },
      {
        id: "sensitivity",
        title: "Sensitivity & Scenario",
        summary: "Base-case settings, the paired plant, exact capacity factors and extra scenarios.",
        topics: [
          {
            id: "base-case",
            title: "Base case",
            body: (
              <>
                <Fields
                  rows={[
                    ["Unserved-load penalty", "Cost of each MWh of load that is not served. Set it high so the model sheds load only when there is no other way.", "$/MWh"],
                  ]}
                />
                <Callout>
                  This card and the next two apply to the base case and every scenario, also when <Ui>Run sensitivity analysis</Ui> is
                  off. Problems in them show on step 5 in the sidebar.
                </Callout>
              </>
            ),
          },
          {
            id: "paired-plant",
            title: "BESS operation and paired thermal plant",
            body: (
              <>
                <Fields
                  rows={[
                    ["Dedicated", "The BESS charges only from the paired thermal plant, and plant output + discharge − charge never exceeds that plant's Pmax."],
                    ["Standalone", "The BESS charges from any generator. The paired-plant rules do not apply."],
                    ["Paired thermal plant", "The thermal unit the BESS works with (Dedicated mode). Only active units are offered."],
                    [
                      "Delivered Pmin",
                      "Overrides the combined PLTU + BESS TML: while the plant is ON, plant output + discharge − charge must stay at or above this value.",
                      "MW",
                    ],
                    [
                      "Hybrid ramp rate",
                      "Enforces a combined PLTU + BESS ramp rate: limit on how fast plant output + discharge − charge may change. The plant's own ramp limits still apply; the BESS supplies the difference.",
                      "MW/min",
                    ],
                  ]}
                />
                <Callout tone="warning">
                  Delivered Pmin and Hybrid ramp rate need the BESS included in the run (BESS Data). If the BESS is switched off,
                  switch these rules off too.
                </Callout>
              </>
            ),
          },
          {
            id: "exact-cf",
            title: "Exact capacity factors",
            body: (
              <>
                <P>Fix the energy a unit must produce over the run:</P>
                <Formula>Energy = CF ÷ 100 × Pmax × modeled hours</Formula>
                <List
                  items={[
                    <>
                      <Ui>Fix CF</Ui>: one switch per active unit.
                    </>,
                    <>
                      <Ui>Target CF with BESS</Ui>: an exact CF for one unit, counting the energy it sends to charge the BESS. It
                      replaces that unit’s fixed CF.
                    </>,
                  ]}
                />
              </>
            ),
          },
          {
            id: "scenarios",
            title: "Defining scenarios",
            body: (
              <>
                <Steps
                  items={[
                    <>
                      Switch on <Ui>Run sensitivity analysis</Ui>.
                    </>,
                    <>Set the number of scenarios (1–12) and give each a unique name (max. 40 characters).</>,
                    <>
                      In the <Ui>Scenario matrix</Ui>, type only the values that change. Empty cells keep the base value.
                    </>,
                  ]}
                />
                <P>
                  The matrix rows follow your inputs: unit limits and capacity factors, Delivered P<sub>min</sub> and the hybrid ramp
                  rate, BESS power and cost, and the price of other generators. The base case runs first, then each scenario as a
                  separate model run, so run time grows with the number of scenarios.
                </P>
                <Callout>The names Base, Parameter, Generator and Unit are reserved. Each scenario needs at least one value.</Callout>
              </>
            ),
          },
        ],
      },
    ],
  },
  {
    title: "Running the model",
    chapters: [
      {
        id: "run-model",
        title: "Run model",
        summary: "Simulation control, starting and stopping a run, run progress.",
        topics: [
          {
            id: "solvers",
            title: "Simulation control",
            body: (
              <>
                <P>
                  The solver settings sit behind the <Ui>Simulation control</Ui> button next to <Ui>Run model</Ui> (top right). The
                  button itself shows the current choice, for example “HiGHS · no time limit · gap 0.05 %”; an amber dot means the
                  chosen solver is not ready. Click it to change:
                </P>
                <Fields
                  rows={[
                    ["HiGHS", "Open source, no license. Handles every cost method. Recommended default."],
                    ["SCIP", "Open source, no license. Usually slower than HiGHS on these models."],
                    [
                      "Gurobi",
                      desktop
                        ? "Commercial, fastest. Only available when Gurobi with a full license is installed on this computer."
                        : "Commercial, fastest. Runs on a licensed worker; refused while none is online (never switched to another solver).",
                    ],
                    ["Time limit", "The solver stops after this time and keeps the best solution found. 0 = no limit.", "s"],
                    ["Relative MIP gap", "The solver stops when the best solution is proven within this distance of the optimum. Default 0.05 %.", "%"],
                  ]}
                />
                <P>The unserved-load penalty is set on Sensitivity & Scenario.</P>
              </>
            ),
          },
          {
            id: "running",
            title: "Starting and stopping a run",
            body: (
              <>
                <Steps
                  items={[
                    <>Make sure every step badge in the sidebar is green or grey.</>,
                    <>
                      Press <Ui>Run model</Ui> at the top right of the Run model page.
                    </>,
                    <>
                      Follow the progress in <Ui>Run status</Ui>: preparing data, building the model, solving, (sensitivity), writing
                      and saving results.
                    </>,
                    <>
                      When it is done, press <Ui>View results</Ui>.
                    </>,
                  ]}
                />
                <P>
                  <Ui>Run status</Ui> shows a progress bar with a percentage, the current step and the elapsed time, and a row of
                  steps that are ticked off as they finish. While solving, the percentage follows the solver itself: how close the{" "}
                  <Ui>Gap</Ui> is to the MIP gap, or how much of the time limit is used. It stays below 100 % until the run is
                  finished. Four figures show how the search is going: <Ui>Best solution so far</Ui>, <Ui>Lower bound</Ui>, the{" "}
                  <Ui>Gap</Ui> between them and the <Ui>Solver time</Ui>. When the run is done, <Ui>Results are ready</Ui> appears
                  with a <Ui>View results</Ui> button.
                </P>
                <P>
                  To stop, press the red button (same place) and confirm. The inputs stay as they are, so you can change them and run
                  again.
                </P>
              </>
            ),
          },
          {
            id: "solver-outcomes",
            title: "Solver outcomes",
            body: (
              <Fields
                rows={[
                  ["Optimal", "Best possible solution within the MIP gap."],
                  ["Feasible", "A valid solution, not proven optimal."],
                  ["Time limit · best solution found", "Stopped at the time limit; results are valid but may improve with more time."],
                  ["Time limit · no solution", "No valid solution found in time. Raise the time limit or shorten the period."],
                  ["Infeasible", "The inputs contradict each other (for example a minimum output that cannot be met). See Troubleshooting."],
                ]}
              />
            ),
          },
        ],
      },
    ],
  },
  {
    title: "Results",
    chapters: [
      {
        id: "run-results",
        title: "Run results",
        summary: "Summary, dispatch chart and result tables of a run.",
        topics: [
          {
            id: "summary",
            title: "Summary",
            body: (
              <>
                <P>
                  The newest finished run opens automatically; pick another run in the list at the top right. The four figures are:
                </P>
                <Fields
                  rows={[
                    ["Optimal BESS power / energy", "BESS size chosen by the model.", "MW / MWh"],
                    ["Total system cost", "Generation, BESS and penalty costs, including no-load cost, per modeled year.", "USD/yr"],
                    ["Unserved load", "Energy the system could not supply. Should be 0.", "MWh"],
                  ]}
                />
              </>
            ),
          },
          {
            id: "screening",
            title: "Scenario screening (technical feasibility)",
            body: (
              <>
                <P>
                  Right under the summary, every case of the run (Base and each scenario) is marked <Ui>Feasible</Ui> or{" "}
                  <Ui>TNF</Ui> (technically not feasible), with the reason and its key figures. A case is TNF when:
                </P>
                <List
                  items={[
                    <>the solver found no solution, or the model is infeasible or unbounded;</>,
                    <>load is left unserved (more than 0.001 MWh).</>,
                  ]}
                />
                <P>
                  Tick the feasible cases you want to evaluate and press <Ui>Continue to financial feasibility</Ui>. TNF cases cannot
                  be sent on, and neither can a feasible case in which the model built no BESS (0 MWh).
                </P>
              </>
            ),
          },
          {
            id: "dispatch-chart",
            title: "Dispatch chart",
            body: (
              <List
                items={[
                  <>Stacked output of each unit, PV and BESS discharge, with the load as a line. BESS charging shows below zero.</>,
                  <>
                    <Ui>Day</Ui>: one day of the run, or <Ui>Whole horizon</Ui>. <Ui>Show</Ui>: <Ui>Power (MW)</Ui> or{" "}
                    <Ui>Share of supply (%)</Ui>.
                  </>,
                  <>
                    Switch to <Ui>Table</Ui> to read the numbers, or use <Ui>Export</Ui> to save the chart as PNG, SVG or JPG.
                  </>,
                  <>
                    With sensitivity scenarios, <Ui>Scenario</Ui> picks the case to show.
                  </>,
                ]}
              />
            ),
          },
          {
            id: "result-tables",
            title: "Result tables",
            body: (
              <Fields
                rows={[
                  ["Technical comparison", "Technical figures per unit (output, capacity factor, ramping and more), one column per case."],
                  ["Cost comparison", "Annual costs, LCOE and BESS cost breakdown, one column per case."],
                  ["Optimization results", "Key inputs and outputs of the base case, grouped as Run, Input, Output and Cost."],
                ]}
              />
            ),
          },
        ],
      },
      {
        id: "run-history",
        title: "Run history",
        summary: "Every saved run.",
        topics: [
          {
            id: "history-list",
            title: "Using the history",
            body: (
              <>
                <P>
                  The table lists every run with its time, load source, method, solver outcome and status. <Ui>View results</Ui>{" "}
                  opens a finished run without solving again.
                </P>
                {desktop ? (
                  <P>
                    All runs are kept on this computer. <Ui>Open runs folder</Ui> in the sidebar (or <Ui>File → Open runs folder</Ui>)
                    shows the files.
                  </P>
                ) : (
                  <P>
                    <Ui>Stored</Ui> shows where a run is kept: <Ui>Cloud</Ui> (available to everyone signed in) or <Ui>Local</Ui>{" "}
                    (only on the model computer). Use <Ui>Save to cloud</Ui> to upload a local run.
                  </P>
                )}
                <Callout tone="tip">
                  To repeat a past run with small changes, use <Ui>Settings → Restore from a past run</Ui>: it refills every page
                  with that run’s inputs.
                </Callout>
              </>
            ),
          },
        ],
      },
      {
        id: "feasibility",
        title: "Feasibility analysis",
        summary: "NPV, IRR and payback of the BESS, from the feasibility workbook and the cases of a run.",
        topics: [
          {
            id: "feasibility-cases",
            title: "Scenarios from run results",
            body: (
              <>
                <P>
                  The cases sent from Run results appear at the top, one row each, with their BESS size and NPV, IRR, discounted
                  payback and benefit-cost ratio. For every case these workbook inputs come from the run:
                </P>
                <List
                  items={[
                    <>BESS capacity (MWh) and installed PCS power (MW);</>,
                    <>round-trip efficiency (charge × discharge efficiency);</>,
                    <>
                      target CF of each plant (Suralaya 3, Labuan 1, Labuan 2, Cilegon) = the CF its unit reached in the run; plants
                      not in the run get no extra energy.
                    </>,
                  ]}
                />
                <P>
                  <Ui>Show below</Ui> applies a case to the Results, inputs and cash flow further down. <Ui>Clear</Ui> removes the
                  cases and goes back to the workbook’s own values.
                </P>
              </>
            ),
          },
          {
            id: "feasibility-cf-cap",
            title: "Extra plant energy credited to the BESS",
            body: (
              <>
                <P>
                  The workbook credits the BESS with the extra energy the plants sell when their CF rises with the BESS:
                </P>
                <Formula>Extra energy = Pmax × (CF with BESS − existing CF) × 8,760 h</Formula>
                <P>
                  Left as it is, this ignores the BESS size: a 3.6 MWh battery could be credited with hundreds of thousands of MWh a
                  year. A BESS cannot enable more extra energy than it absorbs, so the dashboard limits it to the BESS charging energy
                  per year from the run’s dispatch (without a run: BESS capacity × DoD × operating days, one cycle a day). Each
                  plant’s CF with BESS is scaled down by the same factor; the workbook’s other formulas are unchanged.
                </P>
                <Callout>
                  The cap is applied while the page calculates; the workbook file itself is not changed.
                </Callout>
              </>
            ),
          },
          {
            id: "feasibility-results",
            title: "Results",
            body: (
              <>
                <P>
                  The page opens the project’s feasibility workbook (layout of 16 November 2026; the 30 October layout also works)
                  and recalculates its formulas here, so the figures match Excel. The header of the Results card shows how many
                  formulas match; cells linked to another workbook keep the value Excel saved.
                </P>
                <Fields
                  rows={[
                    ["Status", "Feasible (NPV > 0), Break-even (NPV ≈ 0) or Not feasible (NPV < 0)."],
                    ["NPV", "Net present value of the BESS cash flows at the discount rate.", "USD"],
                    ["IRR", "Discount rate at which NPV = 0. “Does not converge” when the cash flows have no IRR.", "%"],
                    ["Discounted payback", "Years until discounted cash flows repay the investment.", "years"],
                    ["Benefit-cost ratio", "Present value of benefits ÷ present value of costs."],
                  ]}
                />
                <P>
                  <Ui>Other workbook</Ui> opens a different .xlsx with one of the two layouts. <Ui>Show all summary rows</Ui> lists
                  every row of the summary sheet.
                </P>
              </>
            ),
          },
          {
            id: "feasibility-inputs",
            title: "Changing inputs",
            body: (
              <>
                <P>
                  Pick a section on the left of <Ui>Inputs</Ui> and type new values; results update at once. Sections 1–3 come from
                  the workbook’s input sheet, S1–S5 from its scenario sheet (implementation mode, BESS functions, target CF and
                  more). Changed values are highlighted and counted per section. Calculated values are shown read-only next to the
                  inputs they come from.
                </P>
                <P>
                  Reset one value with its reset icon, or all with <Ui>Reset all</Ui>. Changes are kept in this{" "}
                  {desktop ? "app" : "browser"} only; the workbook file itself is never changed.
                </P>
              </>
            ),
          },
          {
            id: "target-irr",
            title: "Target IRR",
            body: (
              <>
              <P>Available for workbooks of the 30 October layout, which have tariff inputs per scenario.</P>
              <Steps
                items={[
                  <>Enter the IRR you want (the discount rate is filled in by default).</>,
                  <>Choose the tariff to change and the scenario (or all).</>,
                  <>
                    Press <Ui>Solve</Ui>. The tariff that gives that IRR is written into the inputs and can be reset like any
                    other change.
                  </>,
                ]}
              />
              </>
            ),
          },
          {
            id: "cash-flow",
            title: "Cash flow",
            body: (
              <P>
                The chart shows the cumulative net cash flow; the year a line crosses zero is the payback year. The table lists the
                cash flow per year (key rows or all rows) and can be saved with <Ui>CSV</Ui>. Negative values show in brackets; a row
                repeated per plant carries the plant’s name.
              </P>
            ),
          },
        ],
      },
    ],
  },
  {
    title: "Reference",
    chapters: [
      {
        id: "settings",
        title: "Settings and saving inputs",
        summary: "The Settings menu: defaults, export, import and restore.",
        topics: [
          {
            id: "settings-menu",
            title: "Settings menu",
            body: (
              <>
              <P>
                Open it with <Ui>Settings</Ui> at the bottom of the sidebar.
              </P>
              <Fields
                rows={[
                  ["Load project defaults", "Fills every page with the project's reference inputs."],
                  ["Clear project defaults", "Empties only the fields the defaults filled."],
                  ["Clear form", "Empties every input on every page (asks first)."],
                  ["Export settings", "Downloads all inputs as a .json file, to keep or share."],
                  ["Import settings", "Loads a .json file exported earlier."],
                  ["Restore from a past run", "Refills the form with the inputs of a finished run."],
                ]}
              />
              </>
            ),
          },
          {
            id: "storage",
            title: "Where data is stored",
            body: desktop ? (
              <>
                <P>Everything stays on this computer, in the folder:</P>
                <Formula>%LOCALAPPDATA%\BESS-IP Desktop\</Formula>
                <List
                  items={[
                    <>
                      <Ui>runs\</Ui>: one folder per run with inputs, results and solver log. Delete a folder to remove a run.
                    </>,
                    <>
                      <Ui>uploads\</Ui>: uploaded load files.
                    </>,
                    <>
                      <Ui>logs\engine.log</Ui>: the engine log, useful when reporting a problem.
                    </>,
                  ]}
                />
                <P>Uninstalling the app keeps this folder. To back up runs, copy it.</P>
              </>
            ) : (
              <>
                <List
                  items={[
                    <>Form inputs: in this browser, until you clear them.</>,
                    <>Runs and results: in the cloud (Supabase), shared by everyone signed in.</>,
                    <>Feasibility input changes and the cases sent from Run results: in this browser only.</>,
                  ]}
                />
              </>
            ),
          },
          {
            id: "exports",
            title: "Charts and exports",
            body: (
              <List
                items={[
                  <>
                    <Ui>Export</Ui> on a chart saves it with its title, legend and footer as <Ui>PNG</Ui> (sharp, 2× resolution),{" "}
                    <Ui>SVG</Ui> (vector, scales without blur) or <Ui>JPG</Ui> (smaller file). The last format used is ticked.
                  </>,
                  <>
                    <Ui>CSV</Ui> on the cash-flow table saves the selected scenario.
                  </>,
                  <>
                    <Ui>Export settings</Ui> saves the inputs as JSON.
                  </>,
                ]}
              />
            ),
          },
        ],
      },
      {
        id: "troubleshooting",
        title: "Troubleshooting",
        summary: "Common messages and what to do.",
        topics: [
          {
            id: "common-problems",
            title: "Common problems",
            body: (
              <Fields
                rows={[
                  ["A step badge is amber", "Hover the sidebar item to see what is missing, then fill it in on that page."],
                  ["Run fails at Preparing data", "An input is invalid. The message in Run status names it."],
                  ["Infeasible", "Limits cannot all be met. Check that minimum outputs, min CF and exact CF are reachable, Delivered Pmin is below Pmax, and the unserved-load penalty is set."],
                  ["Time limit · no solution", "Raise the time limit, shorten the period, or loosen the MIP gap."],
                  ["Unserved load above 0", "Generation is too small for the peak load. Check Pmax, EAF and availability, or raise the penalty. The case is marked TNF on Run results."],
                  ["A case cannot be sent to Feasibility", "It is TNF, or the model built no BESS (0 MWh). The reason shows under its status on Run results."],
                  ["Feasibility shows a reduced extra energy", "The workbook’s CF increase needs more energy than the BESS absorbs; it is capped. See “Extra plant energy credited to the BESS”."],
                  ["Gurobi is not available", desktop ? "Gurobi is not installed with a license here. Choose HiGHS or SCIP." : "No licensed worker is online. Choose HiGHS or SCIP, or try later."],
                  ...(desktop
                    ? ([["The app does not start", "Restart the computer and try again. If it still fails, send logs\\engine.log (File → Open logs folder)."]] as [string, string][])
                    : ([["Run stays Queued", "The computer for that solver is offline. It starts when the computer comes online, or stop it and pick another solver."]] as [string, string][])),
                ]}
              />
            ),
          },
        ],
      },
    ],
  },
];
