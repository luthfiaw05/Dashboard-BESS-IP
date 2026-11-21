// Terms used in the dashboard, its results and the feasibility workbook (/help/glossary).
// `see` is a manual anchor ("chapter--topic") that explains where the term is used.

export const CATEGORIES = [
  "Generators",
  "Battery storage",
  "Load & solar",
  "Optimization",
  "Costs & economics",
  "Feasibility",
] as const;
export type Category = (typeof CATEGORIES)[number];

export type Term = {
  term: string;
  /** Abbreviation or other name, searched too. */
  abbr?: string;
  category: Category;
  definition: string;
  formula?: string;
  unit?: string;
  example?: string;
  see?: string;
};

export const GLOSSARY: Term[] = [
  // ------------------------------------------------------------ generators
  {
    term: "Capacity factor",
    abbr: "CF",
    category: "Generators",
    definition:
      "How much energy a unit actually produced compared with what it could have produced at full power for the whole period. A low CF means the unit was often running below Pmax or switched off.",
    formula: "CF = energy produced ÷ (Pmax × hours) × 100 %",
    unit: "%",
    example: "A 300 MW unit that produces 1,576,800 MWh in a year: 1,576,800 ÷ (300 × 8,760) = 60 %.",
    see: "generators--capacity-factor",
  },
  {
    term: "Equivalent availability factor",
    abbr: "EAF",
    category: "Generators",
    definition:
      "Share of the period in which a unit's full capacity is available, after planned and forced outages and derating. In the model it is the upper limit on the unit's capacity factor.",
    formula: "EAF = available energy ÷ (Pmax × hours) × 100 %",
    unit: "%",
    see: "generators--capacity-factor",
  },
  {
    term: "Exact capacity factor",
    abbr: "Fix CF",
    category: "Generators",
    definition:
      "A setting that forces a unit to produce exactly the energy of a given CF over the run, instead of letting the model choose between the minimum CF and the EAF.",
    formula: "Energy = CF ÷ 100 × Pmax × modeled hours",
    see: "sensitivity--exact-cf",
  },
  {
    term: "Target CF with BESS",
    category: "Generators",
    definition:
      "An exact CF for the paired plant that also counts the energy the plant sends to charge the BESS. Used to test how far a BESS can raise the plant's CF.",
    unit: "%",
    see: "sensitivity--exact-cf",
  },
  {
    term: "Pmax",
    abbr: "DMN",
    category: "Generators",
    definition: "Maximum net output power a unit can deliver to the grid (net dependable capacity).",
    unit: "MW",
    see: "generators--technical",
  },
  {
    term: "Pmin",
    abbr: "TML · technical minimum load",
    category: "Generators",
    definition:
      "Lowest output at which a unit can run stably while it is ON. Below Pmin the unit must be switched off. Often shown as a share of Pmax.",
    unit: "MW",
    example: "A 600 MW coal unit with Pmin 300 MW cannot run between 0 and 300 MW.",
    see: "generators--technical",
  },
  {
    term: "Ramp rate",
    category: "Generators",
    definition: "Largest change of a unit's output per minute, upward (ramp up) or downward (ramp down).",
    unit: "MW/min",
    example: "With 3 MW/min, a unit needs 100 minutes to go from 300 MW to 600 MW.",
    see: "generators--technical",
  },
  {
    term: "Minimum up / down time",
    abbr: "Min UP / DOWN",
    category: "Generators",
    definition: "Shortest time a unit must stay ON after it starts, or stay OFF after it stops.",
    unit: "hours",
    see: "generators--technical",
  },
  {
    term: "Initial status",
    category: "Generators",
    definition:
      "Whether a unit is ON or OFF at the first time step. Optimized lets the model decide; On or Off fixes it.",
    see: "generators--technical",
  },
  {
    term: "Coal-fired steam power plant",
    abbr: "PLTU",
    category: "Generators",
    definition: "Thermal plant that burns coal to make steam. Its high Pmin and slow ramping are what the BESS helps with.",
  },
  {
    term: "Paired thermal plant",
    category: "Generators",
    definition:
      "The thermal unit (PLTU) a BESS works with in Dedicated mode. Delivered Pmin and the hybrid ramp rate apply to this plant and the BESS together.",
    see: "sensitivity--paired-plant",
  },
  {
    term: "Delivered Pmin",
    category: "Generators",
    definition:
      "Minimum net output of the paired plant and BESS together while the plant is ON. It overrides the combined PLTU + BESS TML: the BESS can absorb energy so the grid sees less than the plant's own Pmin.",
    formula: "plant output + discharge − charge ≥ Delivered Pmin",
    unit: "MW",
    see: "sensitivity--paired-plant",
  },
  {
    term: "Hybrid ramp rate",
    category: "Generators",
    definition:
      "Ramp limit on the combined output of the paired plant and BESS. The plant keeps its own ramp limit; the BESS covers the difference so the combined output can follow the load faster.",
    unit: "MW/min",
    see: "sensitivity--paired-plant",
  },
  {
    term: "Dedicated / Standalone",
    category: "Battery storage",
    definition:
      "BESS operating modes. Dedicated: the BESS charges only from the paired plant. Standalone: it charges from any generator and the paired-plant rules do not apply.",
    see: "sensitivity--paired-plant",
  },

  // ------------------------------------------------------------ battery storage
  {
    term: "Battery energy storage system",
    abbr: "BESS",
    category: "Battery storage",
    definition: "Batteries with their inverters and controls that store electricity and return it to the grid later.",
    see: "bess--bess-spec",
  },
  {
    term: "Power rating",
    abbr: "PCS power",
    category: "Battery storage",
    definition:
      "Largest charge or discharge power of the BESS, set by its power conversion system (PCS, the inverters).",
    unit: "MW",
    see: "bess--bess-spec",
  },
  {
    term: "Energy capacity",
    category: "Battery storage",
    definition: "Total energy the BESS can store.",
    formula: "Energy capacity = power rating × duration",
    unit: "MWh",
    example: "A 50 MW, 4-hour BESS stores 200 MWh.",
    see: "bess--bess-spec",
  },
  {
    term: "Duration",
    category: "Battery storage",
    definition: "How many hours the BESS can discharge at its full power rating.",
    formula: "Duration = energy capacity ÷ power rating",
    unit: "hours",
    see: "bess--bess-spec",
  },
  {
    term: "State of charge",
    abbr: "SOC",
    category: "Battery storage",
    definition: "How full the battery is, as a share of its energy capacity. The model keeps it between the minimum and maximum SOC.",
    formula: "SOC = stored energy ÷ energy capacity × 100 %",
    unit: "%",
    see: "bess--soc",
  },
  {
    term: "Depth of discharge",
    abbr: "DoD",
    category: "Battery storage",
    definition: "Share of the energy capacity that is actually used in a cycle.",
    formula: "DoD = maximum SOC − minimum SOC",
    unit: "%",
    example: "SOC between 10 % and 90 % gives a DoD of 80 %: a 200 MWh BESS delivers 160 MWh per full cycle.",
    see: "bess--soc",
  },
  {
    term: "Cyclic SOC",
    category: "Battery storage",
    definition:
      "Rule that the battery ends the period at the same SOC it started with, so the model cannot use stored energy for free.",
    see: "bess--soc",
  },
  {
    term: "Round-trip efficiency",
    abbr: "RTE",
    category: "Battery storage",
    definition: "Share of the energy put into the battery that comes back out. The rest is lost as heat.",
    formula: "Round-trip = charge efficiency × discharge efficiency",
    unit: "%",
    example: "95 % × 95 % = 90.25 %: charging 100 MWh returns about 90 MWh.",
    see: "bess--bess-spec",
  },
  {
    term: "Cycle",
    category: "Battery storage",
    definition: "One full charge followed by one full discharge. Partial cycles add up to equivalent full cycles.",
    formula: "Equivalent full cycles = discharged energy ÷ (energy capacity × DoD)",
  },
  {
    term: "Throughput",
    category: "Battery storage",
    definition:
      "Energy that passes through the battery over a year. The charging throughput from the run caps the extra plant energy credited to the BESS in the feasibility analysis.",
    unit: "MWh/yr",
    see: "feasibility--feasibility-cf-cap",
  },

  // ------------------------------------------------------------ load & solar
  {
    term: "Load profile",
    category: "Load & solar",
    definition: "The demand the system must supply at each time step, taken from the load file.",
    unit: "MW",
    see: "load-data--load-profile",
  },
  {
    term: "Chronological",
    category: "Load & solar",
    definition: "Profile type that uses the load time series as it is, step by step, over the simulation period.",
    see: "load-data--load-profile",
  },
  {
    term: "Ordered Base",
    category: "Load & solar",
    definition:
      "Profile type that builds one representative day: for each hour, the loads of all days are sorted from low to high and the chosen percentile is taken.",
    example: "P50 gives a typical (median) day; P90 gives a high-load day.",
    see: "load-data--load-profile",
  },
  {
    term: "Occurrence Base",
    category: "Load & solar",
    definition: "Profile type that builds one representative day from the most frequent load at each hour (the mode).",
    see: "load-data--load-profile",
  },
  {
    term: "Percentile",
    abbr: "P50, P90",
    category: "Load & solar",
    definition: "Value below which a given share of the data lies. P50 is the median; P90 is exceeded only 10 % of the time.",
    unit: "P%",
    see: "load-data--load-profile",
  },
  {
    term: "Simulation period",
    category: "Load & solar",
    definition: "Start day and number of hours that are modeled.",
    see: "load-data--period",
  },
  {
    term: "Annualization factor",
    category: "Load & solar",
    definition: "Factor that scales the costs of the modeled period to one year. Calculated automatically.",
    formula: "Annualization factor = 365 × 24 ÷ modeled hours",
    example: "A 7-day run: 8,760 ÷ 168 ≈ 52.1.",
    see: "load-data--period",
  },
  {
    term: "Solar PV",
    abbr: "PV · photovoltaic",
    category: "Load & solar",
    definition: "Solar panels that turn sunlight into electricity.",
    formula: "PV output = installed capacity × availability (0–1)",
    unit: "MW",
    see: "solar-pv--pv-setup",
  },
  {
    term: "PV curtailment",
    category: "Load & solar",
    definition:
      "Using less PV output than is available. When curtailment is off, all available PV must be used (must-take).",
    see: "solar-pv--pv-setup",
  },
  {
    term: "Unserved load",
    abbr: "load shedding",
    category: "Load & solar",
    definition: "Demand the system cannot supply. A case with unserved load is technically not feasible (TNF).",
    unit: "MWh",
    see: "run-results--summary",
  },
  {
    term: "Unserved-load penalty",
    category: "Costs & economics",
    definition:
      "Cost added for each MWh of unserved load. Set high so the model sheds load only when there is no other way.",
    unit: "$/MWh",
    see: "sensitivity--base-case",
  },

  // ------------------------------------------------------------ optimization
  {
    term: "Mixed-integer linear programming",
    abbr: "MILP · MIP",
    category: "Optimization",
    definition:
      "The kind of optimization model used here: linear equations plus on/off (integer) decisions such as whether a unit is running.",
  },
  {
    term: "Unit commitment",
    category: "Optimization",
    definition: "Deciding which units are ON or OFF in each hour, respecting Pmin, ramp rates and minimum up/down times.",
  },
  {
    term: "Economic dispatch",
    category: "Optimization",
    definition: "Deciding how much each running unit, the PV and the BESS produce in each hour at the lowest total cost.",
    see: "run-results--dispatch-chart",
  },
  {
    term: "Solver",
    category: "Optimization",
    definition: "The program that solves the model: HiGHS and SCIP (open source) or Gurobi (commercial).",
    see: "run-model--solvers",
  },
  {
    term: "Objective",
    category: "Optimization",
    definition:
      "What the model minimizes: total system cost, i.e. generation cost, BESS cost and the unserved-load penalty, per modeled year.",
  },
  {
    term: "Lower bound",
    category: "Optimization",
    definition: "A cost the optimal solution can never be below. The solver raises it as it searches.",
    see: "run-model--running",
  },
  {
    term: "MIP gap",
    category: "Optimization",
    definition:
      "Relative distance between the best solution found and the lower bound. The solver stops when the gap falls below the set MIP gap.",
    formula: "Gap = (best solution − lower bound) ÷ best solution × 100 %",
    unit: "%",
    example: "Best solution 100.0 M$, lower bound 99.95 M$: gap = 0.05 %.",
    see: "run-model--solvers",
  },
  {
    term: "Time limit",
    category: "Optimization",
    definition: "Longest time the solver may run. It then stops and keeps the best solution found. 0 = no limit.",
    unit: "s",
    see: "run-model--solvers",
  },
  {
    term: "Optimal / Feasible / Infeasible",
    category: "Optimization",
    definition:
      "Solver outcomes. Optimal: best solution within the MIP gap. Feasible: a valid solution, not proven best. Infeasible: the inputs contradict each other and no solution exists.",
    see: "run-model--solver-outcomes",
  },
  {
    term: "Base case",
    category: "Optimization",
    definition: "The run with the inputs exactly as entered on the input pages.",
    see: "sensitivity--base-case",
  },
  {
    term: "Scenario",
    category: "Optimization",
    definition: "A variant of the base case in which some inputs are changed. Empty cells in the scenario matrix keep the base value.",
    see: "sensitivity--scenarios",
  },
  {
    term: "Sensitivity analysis",
    category: "Optimization",
    definition: "Running several scenarios to see how the results change when inputs change.",
    see: "sensitivity--scenarios",
  },
  {
    term: "Technically not feasible",
    abbr: "TNF",
    category: "Optimization",
    definition:
      "A case where the solver found no solution, or where load is left unserved. TNF cases cannot be sent to the financial feasibility analysis.",
    see: "run-results--screening",
  },

  // ------------------------------------------------------------ costs & economics
  {
    term: "Cost curve",
    abbr: "α, β, γ",
    category: "Costs & economics",
    definition:
      "Hourly generation cost of a unit as a function of its output P. α is the quadratic term, β the linear term and γ the no-load cost.",
    formula: "C(P) = α·P² + β·P + γ",
    unit: "$/h",
    see: "generators--cost",
  },
  {
    term: "Marginal cost",
    category: "Costs & economics",
    definition: "Cost of producing one more MWh at a given output. It rises with output when α is positive.",
    formula: "Marginal cost = dC/dP = 2·α·P + β",
    unit: "$/MWh",
    see: "generators--marginal-cost-points",
  },
  {
    term: "No-load cost",
    abbr: "γ",
    category: "Costs & economics",
    definition: "Cost of keeping a unit running per hour, paid whenever it is ON regardless of its output.",
    unit: "$/h",
    see: "generators--cost",
  },
  {
    term: "Piecewise linear cost",
    category: "Costs & economics",
    definition: "A cost curve made of straight lines between the marginal cost points, so every solver can handle it.",
    see: "generators--cost",
  },
  {
    term: "Overnight capital cost",
    abbr: "CAPEX",
    category: "Costs & economics",
    definition: "Investment cost of the BESS as if it were built overnight, without interest during construction.",
    unit: "$/kWh",
    see: "bess--bess-costs",
  },
  {
    term: "Operation and maintenance",
    abbr: "O&M · OPEX",
    category: "Costs & economics",
    definition: "Yearly cost of running and maintaining the asset. Fixed O&M is paid per kW installed, whether it is used or not.",
    unit: "$/kW·yr",
    see: "bess--bess-costs",
  },
  {
    term: "Discount rate",
    abbr: "WACC",
    category: "Costs & economics",
    definition: "Rate used to compare money at different times: a dollar next year is worth less than a dollar today.",
    unit: "%",
    see: "bess--bess-costs",
  },
  {
    term: "Capital recovery factor",
    abbr: "CRF",
    category: "Costs & economics",
    definition: "Turns an investment into an equal yearly cost over its lifetime at the discount rate r.",
    formula: "CRF = r·(1 + r)ⁿ ÷ ((1 + r)ⁿ − 1),  n = lifetime in years",
    example: "r = 8 %, n = 15 years: CRF ≈ 0.117, so 100 M$ costs about 11.7 M$ a year.",
    see: "bess--bess-costs",
  },
  {
    term: "Total system cost",
    category: "Costs & economics",
    definition: "Generation, BESS and penalty costs, including no-load cost, per modeled year. This is what the model minimizes.",
    unit: "USD/yr",
    see: "run-results--summary",
  },
  {
    term: "Levelized cost of energy",
    abbr: "LCOE",
    category: "Costs & economics",
    definition: "Average cost per MWh produced over the year.",
    formula: "LCOE = total annual cost ÷ annual energy produced",
    unit: "$/MWh",
    see: "run-results--result-tables",
  },
  {
    term: "Levelized cost of storage",
    abbr: "LCOS",
    category: "Costs & economics",
    definition: "Average cost per MWh discharged by the BESS.",
    formula: "LCOS = annual BESS cost ÷ annual energy discharged",
    unit: "$/MWh",
    see: "run-results--result-tables",
  },
  {
    term: "Cost of generation",
    abbr: "BPP",
    category: "Costs & economics",
    definition:
      "Average cost of producing and supplying one kWh of electricity. Used as a tariff reference in the feasibility workbook.",
    unit: "Rp/kWh",
  },

  // ------------------------------------------------------------ feasibility
  {
    term: "Net present value",
    abbr: "NPV",
    category: "Feasibility",
    definition:
      "Sum of all yearly cash flows of the BESS project, each discounted to today. Positive NPV means the project earns more than the discount rate.",
    formula: "NPV = Σ cash flowₜ ÷ (1 + r)ᵗ,  t = 0 … lifetime",
    unit: "USD",
    see: "feasibility--feasibility-results",
  },
  {
    term: "Internal rate of return",
    abbr: "IRR",
    category: "Feasibility",
    definition: "The discount rate at which NPV is exactly zero. The project is attractive when IRR is above the discount rate.",
    formula: "NPV(IRR) = 0",
    unit: "%",
    see: "feasibility--feasibility-results",
  },
  {
    term: "Target IRR",
    category: "Feasibility",
    definition: "An IRR you want to reach; the dashboard solves for the tariff that gives it.",
    unit: "%",
    see: "feasibility--target-irr",
  },
  {
    term: "Discounted payback",
    category: "Feasibility",
    definition: "Number of years until the discounted cash flows have repaid the investment.",
    unit: "years",
    see: "feasibility--feasibility-results",
  },
  {
    term: "Benefit-cost ratio",
    abbr: "BCR",
    category: "Feasibility",
    definition: "Present value of the benefits divided by the present value of the costs. Above 1 means benefits exceed costs.",
    formula: "BCR = PV(benefits) ÷ PV(costs)",
    see: "feasibility--feasibility-results",
  },
  {
    term: "Cash flow",
    category: "Feasibility",
    definition:
      "Money in minus money out in each year of the project. The cumulative cash flow crosses zero in the payback year.",
    unit: "USD",
    see: "feasibility--cash-flow",
  },
  {
    term: "Feasible / Break-even / Not feasible",
    category: "Feasibility",
    definition: "Financial status of a case: NPV above zero, about zero, or below zero.",
    see: "feasibility--feasibility-results",
  },
  {
    term: "CF with BESS",
    category: "Feasibility",
    definition:
      "Capacity factor a plant reaches with the BESS. The rise over the existing CF is the extra energy credited to the BESS, capped by the BESS charging throughput.",
    formula: "Extra energy = Pmax × (CF with BESS − existing CF) × 8,760 h  ≤  BESS charging energy per year",
    unit: "%",
    see: "feasibility--feasibility-cf-cap",
  },
];
