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
                      <Ui>Load data & period</Ui>: pick the simulation method, the load file and the time range.
                    </>,
                    <>
                      <Ui>Generators & costs</Ui>: enter each unit’s limits and cost.
                    </>,
                    <>
                      <Ui>Solar PV</Ui> (optional): add a PV unit.
                    </>,
                    <>
                      <Ui>BESS & paired plant</Ui>: set the battery limits, costs and the plant it works with.
                    </>,
                    <>
                      <Ui>Sensitivity</Ui> (optional): define extra scenarios.
                    </>,
                    <>
                      <Ui>Run model</Ui>: choose the solver and press <Ui>Run model</Ui>.
                    </>,
                    <>
                      Read the outcome in <Ui>Run results</Ui>, compare earlier runs in <Ui>Run history</Ui>, and test the business
                      case in <Ui>Feasibility analysis</Ui>.
                    </>,
                  ]}
                />
                <Callout tone="tip">
                  The fastest start is <Ui>Settings → Load project defaults</Ui> (gear icon, top right). It fills every page with the
                  project’s reference inputs, which you can then adjust.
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
                      <Ui>Page header</Ui> (top): page title and short description. On the right: <Ui>?</Ui> opens this manual at the
                      chapter for the current page, and the gear opens <Ui>Settings</Ui>. On Run model, the <Ui>Run model</Ui> button
                      sits here too.
                    </>,
                  ]}
                />
                <P>
                  Inputs are kept as you type and stay when you move between pages{desktop ? " or close the app" : ""}. Hover a field
                  label to see the name of the model parameter it sets.
                </P>
              </>
            ),
          },
          desktop
            ? {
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
              }
            : {
                id: "starting",
                title: "Signing in",
                body: (
                  <>
                    <P>
                      Sign in with the username and password you were given. The session stays signed in on this browser until you
                      press <Ui>Sign out</Ui> at the bottom of the sidebar.
                    </P>
                    <Callout>Accounts are created by the project administrator; there is no self sign-up.</Callout>
                  </>
                ),
              },
        ],
      },
    ],
  },
  {
    title: "Model inputs",
    chapters: [
      {
        id: "load-data",
        title: "Load data & period",
        summary: "Simulation method, load file, columns and time range.",
        topics: [
          {
            id: "simulation-method",
            title: "Simulation method",
            body: (
              <>
                <P>Choose how the model treats the BESS:</P>
                <Fields
                  rows={[
                    ["Optimize BESS capacity", "One solve over the whole period. The model chooses the best BESS power and energy, up to the limits on the BESS page. Use this for sizing studies."],
                    ["Fixed BESS capacity", "You give the BESS size (on Run model); the model only decides the dispatch. The period is solved in windows (rolling horizon), which is faster for long periods. BESS investment cost is not part of the objective."],
                    ["Warm start without BESS", "First solves without a BESS, then uses that answer as a starting point for the sizing solve. Can speed up hard cases. Needs Gurobi and the BESS switched on."],
                  ]}
                />
              </>
            ),
          },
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
                  The check box under the file shows whether it was read, the separator found and the number of rows and columns. A
                  preview of the first rows and a chart of the selected load appear at the bottom of the page.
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
                    <Ui>Chronological</Ui> uses the time series as it is. <Ui>Daily percentile</Ui> builds one representative day: for
                    each hour, the chosen percentile of all days (P90 = a high-load day).
                  </>],
                  ["Timestamp column", "Column with the date and time. Only date columns are offered."],
                  ["Load column", "Column with the load. Only numeric columns are offered.", "MW"],
                  ["Data interval", "Time between rows. Filled in from the file when it is opened.", "min"],
                  ["Load percentile", "Daily percentile only: which percentile to use, 0–100.", "P%"],
                ]}
              />
            ),
          },
          {
            id: "period",
            title: "Simulation period and annualization",
            body: (
              <>
                <Fields
                  rows={[
                    ["Start", "First time step to model. Empty = first row of the file."],
                    ["Duration", "Length of the period. Empty = to the end of the file. Daily percentile always models 24 hours.", "hours"],
                    ["Annualization factor", "Scales the modeled period to one year, so costs read per year. Automatic unless you type a value.", "×"],
                  ]}
                />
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
        title: "Generators & costs",
        summary: "Unit limits and generation cost.",
        topics: [
          {
            id: "units",
            title: "Adding units",
            body: (
              <>
                <P>Each generator is a card. There are three ways to fill them:</P>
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
                  Untick <Ui>Active</Ui> to leave a unit out of the run without deleting it. Unit names must be unique.
                </P>
              </>
            ),
          },
          {
            id: "technical",
            title: "Technical limits",
            body: (
              <Fields
                rows={[
                  ["Initial status", <>
                    <Ui>Free</Ui>: the model decides whether the unit starts ON or OFF. <Ui>ON</Ui> / <Ui>OFF</Ui>: fixed at the start.
                  </>],
                  ["DMN · maximum output", "Net dependable capacity (Pmax).", "MW"],
                  ["TML · minimum output while ON", "Technical minimum load (Pmin). The share of DMN is shown below the field.", "MW"],
                  ["Ramp up / down", "Largest change of output per minute. Empty = no limit.", "MW/min"],
                  ["Min UP / DOWN", "Shortest time the unit must stay ON / OFF after switching. Empty = 24 hours.", "hours"],
                ]}
              />
            ),
          },
          {
            id: "cost",
            title: "Cost methods",
            body: (
              <>
                <P>The hourly generation cost of a unit producing P MW is:</P>
                <Formula>C(P) = α·P² + β·P + γ</Formula>
                <Fields
                  rows={[
                    ["Manual", "You enter α (quadratic), β (linear) and γ (no-load cost)."],
                    ["Fitted", "The model fits α and β to the unit's marginal cost points (γ = 0). The fitted values are shown on the card."],
                    ["Piecewise", "The model uses the unit's marginal cost points directly as the cost curve."],
                  ]}
                />
                <P>
                  For Manual and Fitted, the quadratic cost is split into straight-line segments (15 by default) so that every solver
                  can handle it.
                </P>
              </>
            ),
          },
          {
            id: "capacity-factor",
            title: "Capacity factor limits",
            body: (
              <Fields
                rows={[
                  ["Capacity factor (min)", "Lowest average output over the run, as a share of DMN.", "%"],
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
                The table at the bottom lists loading (MW) and marginal cost ($/MWh) pairs. Each row belongs to the unit named in
                its first column, so the name must match the unit card exactly. Load the points from the model file, import a CSV,
                or add rows by hand. Only units with the Fitted or Piecewise cost method use them.
              </P>
            ),
          },
        ],
      },
      {
        id: "solar-pv",
        title: "Solar PV",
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
                    ["PV percentile", "Daily percentile profiles only.", "P%"],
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
        title: "BESS & paired plant",
        summary: "Battery limits, efficiency, costs and joint rules with a thermal plant.",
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
          {
            id: "paired-plant",
            title: "Operation mode and paired plant",
            body: (
              <>
                <Fields
                  rows={[
                    ["Dedicated", "The BESS charges only from the paired thermal plant, and plant output + discharge − charge never exceeds that plant's DMN."],
                    ["Standalone", "The BESS charges from any generator. The paired-plant rules do not apply."],
                    ["Paired thermal plant", "The thermal unit the BESS works with (Dedicated mode). Only active units are offered."],
                    ["Joint TML", "While the plant is ON, plant output + discharge − charge must stay at or above this value.", "MW"],
                    ["Joint ramping limit", "Limit on how fast plant output + discharge − charge may change. The plant's own ramp limits still apply; the BESS supplies the difference.", "MW/min"],
                  ]}
                />
                <Callout tone="warning">
                  The joint rules need the BESS included in the run. If the BESS is switched off, switch these rules off too.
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
                <Formula>Energy = CF ÷ 100 × DMN × modeled hours</Formula>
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
                <Callout>Exact capacity factors work only with full-horizon methods (not Fixed BESS capacity).</Callout>
              </>
            ),
          },
        ],
      },
      {
        id: "sensitivity",
        title: "Sensitivity",
        summary: "Extra runs that change selected inputs.",
        topics: [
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
                  The matrix rows follow your inputs: unit limits and capacity factors, the joint TML and ramp, BESS power and cost,
                  and the price of other generators. The base case runs first, then each scenario as a separate model run, so run
                  time grows with the number of scenarios.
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
        summary: "Solver choice, limits, starting and stopping a run.",
        topics: [
          {
            id: "solvers",
            title: "Choosing a solver",
            body: (
              <>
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
                  ]}
                />
                {!desktop && (
                  <P>
                    <Ui>Runs on</Ui> shows which computer will compute the run and whether it is online. A run for an offline
                    computer waits in the queue until it comes online.
                  </P>
                )}
              </>
            ),
          },
          {
            id: "solver-settings",
            title: "Solver settings",
            body: (
              <Fields
                rows={[
                  ["Unserved-load penalty", "Cost of load that cannot be served. Set it high so the model sheds load only when there is no other way.", "$/MWh"],
                  ["Time limit", "The solver stops after this time and keeps the best solution found. 0 = no limit.", "s"],
                  ["Relative MIP gap", "The solver stops when the best solution is proven within this fraction of the optimum. 0.0005 = 0.05 %.", "fraction"],
                  ["Fixed BESS power", "Fixed BESS capacity only. Energy follows from the BESS duration.", "MW"],
                  ["Number of windows / look-ahead overlap", "Fixed BESS capacity only: how the period is split, and how many hours each window looks past its end.", "— / h"],
                ]}
              />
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
                  While solving, four figures show how the search is going: <Ui>Best solution so far</Ui>, <Ui>Lower bound</Ui>,
                  the <Ui>Gap</Ui> between them (the run stops when it reaches the MIP gap) and the <Ui>Solver time</Ui>.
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
                    Switch to <Ui>Table</Ui> to read the numbers, or press <Ui>PNG</Ui> to save the chart as an image.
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
                  ["Sensitivity results", "Key outputs of every scenario next to the base case."],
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
        summary: "NPV, IRR and payback per scenario, from the feasibility workbook.",
        topics: [
          {
            id: "feasibility-results",
            title: "Results",
            body: (
              <>
                <P>
                  The page opens the project’s feasibility workbook and recalculates all of its formulas here, so the figures match
                  Excel. The header of the Results card confirms how many formulas match.
                </P>
                <Fields
                  rows={[
                    ["Status", "Feasible (NPV > 0), Break-even (NPV ≈ 0) or Not feasible (NPV < 0)."],
                    ["NPV", "Net present value of the BESS cash flows at the discount rate.", "USD"],
                    ["IRR", "Discount rate at which NPV = 0.", "%"],
                    ["Discounted payback", "Years until discounted cash flows repay the investment.", "years"],
                    ["Benefit-cost ratio", "Present value of benefits ÷ present value of costs."],
                    ["Cost of energy (A–E)", "Total cost per kWh delivered.", "USD/kWh"],
                  ]}
                />
                <P>
                  <Ui>Other workbook</Ui> opens a different .xlsx with the same layout. <Ui>Show all summary rows</Ui> lists every
                  row of the summary sheet.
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
                  Pick a section on the left of <Ui>Inputs</Ui> and type new values; results update at once. Changed values are
                  highlighted and counted per section. Calculated values are shown read-only next to the inputs they come from.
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
            ),
          },
          {
            id: "cash-flow",
            title: "Cash flow",
            body: (
              <P>
                The chart shows the cumulative net cash flow of each scenario; the year a line crosses zero is the payback year. The
                table lists the cash flow per year (key rows or all rows) and can be saved with <Ui>CSV</Ui>. Negative values show
                in brackets.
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
        summary: "The gear menu: defaults, export, import and restore.",
        topics: [
          {
            id: "settings-menu",
            title: "Settings menu",
            body: (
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
                    <>Feasibility input changes: in this browser only.</>,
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
                    <Ui>PNG</Ui> on a chart saves it as an image with its title, legend and footer.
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
                  ["Infeasible", "Limits cannot all be met. Check that minimum outputs, min CF and exact CF are reachable, the joint TML is below DMN, and the unserved-load penalty is set."],
                  ["Time limit · no solution", "Raise the time limit, shorten the period, or loosen the MIP gap."],
                  ["Unserved load above 0", "Generation is too small for the peak load. Check DMN, EAF and availability, or raise the penalty."],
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
      {
        id: "glossary",
        title: "Glossary",
        summary: "Terms and abbreviations.",
        topics: [
          {
            id: "terms",
            title: "Terms",
            body: (
              <Fields
                rows={[
                  ["BESS", "Battery energy storage system."],
                  ["CF", "Capacity factor: average output ÷ DMN over the period."],
                  ["DMN", "Daya Mampu Netto, net dependable capacity (Pmax)."],
                  ["EAF", "Equivalent availability factor: upper limit on CF."],
                  ["IRR", "Internal rate of return."],
                  ["LCOE", "Levelized cost of energy."],
                  ["MIP gap", "Relative distance between the best solution found and the lower bound."],
                  ["NPV", "Net present value."],
                  ["O&M", "Operation and maintenance."],
                  ["PV", "Photovoltaic (solar)."],
                  ["Rolling horizon", "Solving a long period in shorter, overlapping windows."],
                  ["SOC", "State of charge of the battery."],
                  ["TML", "Technical minimum load (Pmin)."],
                  ["Unserved load", "Load the system cannot supply (load shedding)."],
                ]}
              />
            ),
          },
        ],
      },
    ],
  },
];
