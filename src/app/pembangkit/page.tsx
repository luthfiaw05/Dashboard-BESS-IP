import { Card, NumberField, PageHeader } from "@/components/ui";

type Field = { label: string; unit: string; value?: string };

const UNITS: { name: string; desc: string; tech: Field[]; com: Field[] }[] = [
  {
    name: "PLTU",
    desc: "Pembangkit uap batubara",
    tech: [
      { label: "Kapasitas", unit: "MW" },
      { label: "Ramp rate", unit: "%/menit" },
      { label: "Pmin / Prated", unit: "%" },
      { label: "Capacity factor", unit: "%" },
    ],
    com: [
      { label: "Biaya energi", unit: "¢/kWh" },
      { label: "Biaya start-up", unit: "USD" },
    ],
  },
  {
    name: "PLTGU",
    desc: "Pembangkit gas siklus kombinasi",
    tech: [
      { label: "Kapasitas", unit: "MW" },
      { label: "Ramp rate", unit: "%/menit" },
      { label: "Pmin / Prated", unit: "%" },
    ],
    com: [
      { label: "Biaya energi", unit: "¢/kWh" },
      { label: "Biaya start-up", unit: "USD" },
    ],
  },
  {
    name: "BESS",
    desc: "Battery energy storage system",
    tech: [
      { label: "Efisiensi round-trip", unit: "%" },
      { label: "Depth of discharge", unit: "%" },
      { label: "Durasi", unit: "jam" },
    ],
    com: [
      { label: "Capex daya", unit: "USD/kW" },
      { label: "Capex energi", unit: "USD/kWh" },
      { label: "O&M tetap", unit: "USD/kW-th" },
    ],
  },
];

export default function GeneratorsPage() {
  return (
    <>
      <PageHeader
        crumb="PLN Indonesia Power / BESS / Pembangkit"
        title="Parameter pembangkit"
        description="Parameter teknis dan komersial per unit yang menjadi masukan model optimasi."
      />

      <div className="grid gap-6 xl:grid-cols-3">
        {UNITS.map((u) => (
          <Card key={u.name} title={u.name} description={u.desc} bodyClassName="grid gap-6 p-5 sm:grid-cols-2 xl:grid-cols-1">
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-3 text-label-12 font-medium uppercase tracking-wide text-gray-900">Teknis</legend>
              {u.tech.map((f) => (
                <NumberField key={f.label} label={f.label} unit={f.unit} defaultValue={f.value} />
              ))}
            </fieldset>
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-3 text-label-12 font-medium uppercase tracking-wide text-gray-900">Komersial</legend>
              {u.com.map((f) => (
                <NumberField key={f.label} label={f.label} unit={f.unit} defaultValue={f.value} />
              ))}
            </fieldset>
          </Card>
        ))}
      </div>
    </>
  );
}
