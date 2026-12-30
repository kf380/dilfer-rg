"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { formatCurrency } from "@/lib/utils";

interface Empresa { id: string; razonSocial: string }
interface Proveedor {
  id: string; razonSocial: string; cuit?: string | null;
  cbu?: string | null; alias?: string | null; titularCuenta?: string | null;
  mailContacto?: string | null; whatsapp?: string | null;
}
interface Cuenta { id: string; codigo: string; nombre: string; descripcion?: string | null }
interface Centro { id: string; nombre: string; descripcion?: string | null; empresa?: { razonSocial: string } | null }

interface CCDistribucion {
  centroId: string;
  nombre: string;
  porcentaje: string;
}

interface Linea {
  proveedorId: string; proveedorTexto: string; proveedorCuit: string;
  tipoComprobante: string; letraComprobante: string; nroComprobante: string;
  fechaComprobante: string;
  motivoAtraso: string;
  detalleGasto: string; cuentaId: string; cuentaTexto: string;
  centrosCostoDistribucion: CCDistribucion[];
  monto: string; formaPago: string; cbu: string; alias: string;
  titular: string; mail: string; whatsapp: string; compraMercaderia: boolean;
  fechaPagoSolicitada: string; notas: string;
}

function calcFechaVencimiento(): string {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  while (d.getDay() !== 2 && d.getDay() !== 5) d.setDate(d.getDate() + 1);
  return d.toISOString().split("T")[0];
}

function isPaymentDay(dateStr: string): boolean {
  if (!dateStr) return true;
  const d = new Date(dateStr + "T12:00:00");
  return d.getDay() === 2 || d.getDay() === 5;
}

const lineaVacia = (): Linea => ({
  proveedorId: "", proveedorTexto: "", proveedorCuit: "",
  tipoComprobante: "", letraComprobante: "", nroComprobante: "",
  fechaComprobante: "",
  motivoAtraso: "",
  detalleGasto: "", cuentaId: "", cuentaTexto: "",
  centrosCostoDistribucion: [],
  monto: "", formaPago: "Efectivo", cbu: "", alias: "", titular: "", mail: "", whatsapp: "",
  compraMercaderia: false, fechaPagoSolicitada: calcFechaVencimiento(), notas: "",
});

interface InitialRG {
  id: string; nroRG: string; fecha: string; area: string; empresaId: string; lineas: Linea[];
}

export default function NuevaRGForm({
  empresas, user, mode = "crear", rgId, initialRG,
}: {
  empresas: Empresa[]; user: any;
  mode?: "crear" | "editar";
  rgId?: string;
  initialRG?: InitialRG;
}) {
  const router = useRouter();
  const today = new Date().toISOString().split("T")[0];
  const threeMonthsAgo = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 3);
    return d.toISOString().split("T")[0];
  })();

  const [empresaId, setEmpresaId] = useState(initialRG?.empresaId ?? empresas[0]?.id ?? "");
  const [fecha, setFecha] = useState(initialRG?.fecha ?? today);
  const [area, setArea] = useState(initialRG?.area ?? user.area ?? "");
  const [lineas, setLineas] = useState<Linea[]>(initialRG?.lineas ?? [lineaVacia()]);
  const [expandida, setExpandida] = useState<number>(0);
  const [bankHighlight, setBankHighlight] = useState<Set<number>>(new Set());

  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [centros, setCentros] = useState<Centro[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!empresaId) return;
    fetch(`/api/maestros?tipo=cuentas&empresaId=${empresaId}&area=${encodeURIComponent(area)}`).then((r) => r.json()).then(setCuentas);
    fetch(`/api/maestros?tipo=centros&empresaId=${empresaId}`).then((r) => r.json()).then(setCentros);
  }, [empresaId, area]);

  function updateLinea(i: number, field: keyof Linea, value: any) {
    setLineas((prev) => prev.map((l, idx) => idx === i ? { ...l, [field]: value } : l));
  }

  function handleProveedorSelect(i: number, prov: Proveedor) {
    const hasBankData = prov.cbu || prov.alias || prov.titularCuenta;
    setLineas((prev) =>
      prev.map((l, idx) =>
        idx !== i ? l : {
          ...l,
          proveedorId: prov.id,
          proveedorTexto: prov.razonSocial,
          proveedorCuit: "",
          cbu: l.formaPago === "E-cheq" ? (prov.cuit ?? "") : (prov.cbu ?? ""),
          alias: prov.alias ?? "",
          titular: prov.titularCuenta ?? "",
          mail: prov.mailContacto ?? "",
          whatsapp: prov.whatsapp ?? "",
          formaPago: (hasBankData && l.formaPago !== "E-cheq") ? "Transferencia" : l.formaPago,
        }
      )
    );
    if (hasBankData || prov.cuit) {
      setBankHighlight((prev) => new Set(prev).add(i));
      setTimeout(() => {
        setBankHighlight((prev) => {
          const next = new Set(prev);
          next.delete(i);
          return next;
        });
      }, 1500);
    }
  }

  function agregarLinea() {
    setLineas((prev) => [...prev, lineaVacia()]);
    setExpandida(lineas.length);
  }

  function eliminarLinea(i: number) {
    if (lineas.length === 1) return;
    setLineas((prev) => prev.filter((_, idx) => idx !== i));
    setExpandida((prev) => Math.max(0, prev > i ? prev - 1 : prev));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    for (let i = 0; i < lineas.length; i++) {
      const l = lineas[i];
      if (!l.detalleGasto || !l.monto || !l.formaPago) {
        setError(`Línea ${i + 1}: completá Detalle, Monto y Forma de pago`);
        setExpandida(i);
        return;
      }
      if (!l.cuentaId) {
        setError(`Línea ${i + 1}: la cuenta contable es obligatoria`);
        setExpandida(i);
        return;
      }
      if (l.centrosCostoDistribucion.length === 0) {
        setError(`Línea ${i + 1}: el centro de costos es obligatorio — usá "+ Agregar centro de costos"`);
        setExpandida(i);
        return;
      }
      if (l.fechaComprobante && l.fechaComprobante < threeMonthsAgo && !l.motivoAtraso.trim()) {
        setError(`Línea ${i + 1}: la fecha del comprobante tiene más de 3 meses — ingresá el motivo`);
        setExpandida(i);
        return;
      }
      if (l.centrosCostoDistribucion.length > 0) {
        for (const d of l.centrosCostoDistribucion) {
          if (!d.centroId) {
            setError(`Línea ${i + 1}: seleccioná un centro de costo en cada distribución`);
            setExpandida(i);
            return;
          }
        }
        const totalPct = l.centrosCostoDistribucion.reduce((s, d) => s + (parseFloat(d.porcentaje) || 0), 0);
        if (Math.abs(totalPct - 100) > 0.01) {
          setError(`Línea ${i + 1}: los centros de costo deben sumar 100% (actualmente ${totalPct.toFixed(1)}%)`);
          setExpandida(i);
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const url = mode === "editar" ? `/api/rg/${rgId}` : "/api/rg";
      const method = mode === "editar" ? "PUT" : "POST";
      const body = {
        ...(mode !== "editar" ? { empresaId } : {}),
        fecha, area,
        lineas: lineas.map((l) => ({
          ...l,
          monto: l.tipoComprobante === "Nota crédito"
            ? -Math.abs(parseFloat(l.monto) || 0)
            : Math.abs(parseFloat(l.monto) || 0),
          comprobante: [l.tipoComprobante, l.letraComprobante, l.nroComprobante].filter(Boolean).join(" ") || "",
          notas: l.motivoAtraso
            ? `[Motivo atraso: ${l.motivoAtraso}]${l.notas ? " " + l.notas : ""}`
            : l.notas,
        })),
      };
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Error al guardar");
      router.push(`/rg/${mode === "editar" ? rgId : data.rg.id}`);
    } catch (e: any) {
      setError(e.message);
      setSubmitting(false);
    }
  }

  const total = lineas.reduce((s, l) => {
    const m = Math.abs(parseFloat(l.monto) || 0);
    return s + (l.tipoComprobante === "Nota crédito" ? -m : m);
  }, 0);

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName !== "TEXTAREA") e.preventDefault(); }}
      className="space-y-6"
    >
      {/* Cabecera */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="text-sm font-semibold text-gray-700 mb-4 uppercase tracking-wide">Datos generales</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="label">Empresa</label>
            {mode === "editar" ? (
              <input value={empresas.find((e) => e.id === empresaId)?.razonSocial ?? ""} disabled className="input bg-gray-50 text-gray-500" />
            ) : (
              <select value={empresaId} onChange={(e) => setEmpresaId(e.target.value)} className="input">
                {empresas.map((e) => <option key={e.id} value={e.id}>{e.razonSocial}</option>)}
              </select>
            )}
          </div>
          <div>
            <label className="label">Fecha</label>
            {mode === "crear" ? (
              <input type="date" value={today} disabled className="input bg-gray-50 text-gray-500 cursor-not-allowed" />
            ) : (
              <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} max={today} className="input" required />
            )}
          </div>
          <div>
            <label className="label">Área</label>
            <input value={area} onChange={(e) => setArea(e.target.value)} className="input" placeholder="Área del responsable" />
          </div>
          <div>
            <label className="label">Responsable</label>
            <input value={user.name} disabled className="input bg-gray-50 text-gray-500 cursor-not-allowed" />
          </div>
          <div>
            <label className="label">N° de RG</label>
            {mode === "editar" ? (
              <input value={initialRG?.nroRG ?? ""} disabled className="input bg-gray-50 text-gray-700 font-mono text-sm" />
            ) : (
              <input value="(se asigna al guardar)" disabled className="input bg-gray-50 text-gray-400 cursor-not-allowed text-sm italic" />
            )}
          </div>
        </div>
      </div>

      {/* Líneas */}
      <div className="space-y-3">
        {lineas.map((linea, i) => (
          <LineaCard
            key={i}
            index={i}
            linea={linea}
            expanded={expandida === i}
            bankHighlighted={bankHighlight.has(i)}
            today={today}
            threeMonthsAgo={threeMonthsAgo}
            onToggle={() => setExpandida(expandida === i ? -1 : i)}
            onUpdate={(field, val) => updateLinea(i, field, val)}
            onCCDistribucionChange={(d) => updateLinea(i, "centrosCostoDistribucion", d)}
            onProveedorSelect={(prov) => handleProveedorSelect(i, prov)}
            onDelete={() => eliminarLinea(i)}
            cuentas={cuentas}
            centros={centros}
            canDelete={lineas.length > 1}
          />
        ))}

        <button
          type="button"
          onClick={agregarLinea}
          className="w-full border-2 border-dashed border-gray-300 rounded-xl py-3 text-sm text-gray-500 hover:border-blue-400 hover:text-blue-600 transition-colors"
        >
          + Agregar línea
        </button>
      </div>

      {/* Total + submit */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">Importe total ({lineas.length} línea{lineas.length !== 1 ? "s" : ""})</p>
          <p className="text-2xl font-bold text-gray-900">{formatCurrency(total)}</p>
        </div>
        <div className="flex gap-3 items-center">
          {error && <p className="text-sm text-red-600 max-w-xs">{error}</p>}
          <button type="button" onClick={() => router.back()} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2 bg-blue-900 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors"
          >
            {submitting ? "Guardando..." : mode === "editar" ? "Guardar cambios" : "Guardar Rendición"}
          </button>
        </div>
      </div>
    </form>
  );
}

// ─── Combobox de proveedor con búsqueda por nombre y CUIT ────────────────────
function ProveedorCombobox({
  proveedorId, proveedorTexto, onSelect, onTextChange, onClear,
}: {
  proveedorId: string;
  proveedorTexto: string;
  onSelect: (prov: Proveedor) => void;
  onTextChange: (texto: string) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Proveedor[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedCuit, setSelectedCuit] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  function handleChange(value: string) {
    onTextChange(value);
    if (proveedorId) onClear();
    setOpen(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (value.trim().length < 2) { setResults([]); return; }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await fetch(`/api/maestros?tipo=proveedores&q=${encodeURIComponent(value.trim())}`);
        setResults(await r.json());
      } finally {
        setLoading(false);
      }
    }, 300);
  }

  return (
    <div ref={ref} className="relative">
      <div className="relative">
        <input
          type="text"
          value={proveedorTexto}
          onChange={(e) => handleChange(e.target.value)}
          onFocus={() => { if (proveedorTexto.trim().length >= 2 && results.length > 0) setOpen(true); }}
          className={`input pr-7 ${proveedorId ? "border-blue-300 bg-blue-50/40" : ""}`}
          placeholder="Buscar por nombre o CUIT, o escribí libremente"
        />
        {proveedorTexto && (
          <button
            type="button"
            onClick={() => { onClear(); setResults([]); setSelectedCuit(null); setOpen(false); }}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 text-lg leading-none"
          >
            ×
          </button>
        )}
      </div>
      {selectedCuit && (
        <p className="text-xs text-gray-400 mt-0.5">CUIT: {selectedCuit}</p>
      )}
      {open && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden">
          {loading ? (
            <p className="px-3 py-2 text-sm text-gray-400">Buscando...</p>
          ) : results.length > 0 ? (
            <ul className="max-h-52 overflow-y-auto">
              {results.map((p) => (
                <li
                  key={p.id}
                  onMouseDown={() => { onSelect(p); setSelectedCuit(p.cuit ?? null); setResults([]); setOpen(false); }}
                  className={`px-3 py-2 cursor-pointer hover:bg-blue-50 ${p.id === proveedorId ? "bg-blue-50 text-blue-700" : "text-gray-700"}`}
                >
                  <div className="text-sm font-medium">{p.razonSocial}</div>
                  {p.cuit && <div className="text-xs text-gray-400">CUIT: {p.cuit}</div>}
                </li>
              ))}
            </ul>
          ) : proveedorTexto.trim().length >= 2 ? (
            <p className="px-3 py-2 text-sm text-gray-400">Sin resultados</p>
          ) : (
            <p className="px-3 py-2 text-sm text-gray-400">Escribí al menos 2 caracteres para buscar</p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Input de monto con formato miles/decimales AR ───────────────────────────
function MontoInput({ value, onChange, className }: { value: string; onChange: (v: string) => void; className?: string }) {
  const [focused, setFocused] = useState(false);
  const n = parseFloat(value);
  const displayValue = !focused && value !== "" && !isNaN(n)
    ? new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)
    : value;

  return (
    <input
      type="text"
      inputMode="decimal"
      className={className}
      value={displayValue}
      onChange={(e) => {
        const raw = e.target.value.replace(/\./g, "").replace(",", ".");
        if (/^-?\d*\.?\d*$/.test(raw) || raw === "") onChange(raw);
      }}
      onFocus={(e) => { setFocused(true); setTimeout(() => e.target.select(), 0); }}
      onBlur={() => setFocused(false)}
      placeholder="0,00"
    />
  );
}

// ─── Combobox buscable para cuentas contables ───────────────────────────────
function CuentaCombobox({
  cuentas, value, onChange,
}: {
  cuentas: Cuenta[];
  value: string;
  onChange: (id: string, texto: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const selected = cuentas.find((c) => c.id === value);

  const filtered = query.trim()
    ? cuentas.filter((c) =>
        `${c.codigo} ${c.nombre}`.toLowerCase().includes(query.toLowerCase())
      ).slice(0, 30)
    : cuentas.slice(0, 30);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  function select(c: Cuenta) {
    onChange(c.id, `${c.codigo} - ${c.nombre}`);
    setQuery("");
    setOpen(false);
  }

  function clear() {
    onChange("", "");
    setQuery("");
    setOpen(true);
  }

  return (
    <div ref={ref} className="relative">
      <div
        className={`input flex items-center justify-between cursor-pointer ${open ? "border-blue-500 ring-2 ring-blue-100" : ""}`}
        onClick={() => setOpen(!open)}
      >
        {selected ? (
          <span className="text-gray-800 truncate">{selected.codigo} — {selected.nombre}</span>
        ) : (
          <span className="text-gray-400">Buscar cuenta...</span>
        )}
        {selected ? (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); clear(); }}
            className="ml-2 text-gray-400 hover:text-gray-600 shrink-0"
          >
            ×
          </button>
        ) : (
          <span className="text-gray-400 text-xs shrink-0">▼</span>
        )}
      </div>

      {open && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden">
          <div className="p-2 border-b border-gray-100">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full px-2 py-1.5 text-sm border border-gray-200 rounded focus:outline-none focus:border-blue-400"
              placeholder="Escribí código o nombre..."
              onClick={(e) => e.stopPropagation()}
            />
          </div>
          <ul className="max-h-52 overflow-y-auto">
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-sm text-gray-400">Sin resultados</li>
            ) : (
              filtered.map((c) => (
                <li
                  key={c.id}
                  onMouseDown={() => select(c)}
                  className={`px-3 py-2 text-sm cursor-pointer hover:bg-blue-50 ${c.id === value ? "bg-blue-50 text-blue-700 font-medium" : "text-gray-700"}`}
                >
                  <span className="font-mono text-xs text-gray-400 mr-2">{c.codigo}</span>
                  {c.nombre}
                </li>
              ))
            )}
          </ul>
          {!query && cuentas.length > 30 && (
            <p className="px-3 py-1.5 text-xs text-gray-400 border-t border-gray-100">
              Mostrando 30 de {cuentas.length}. Escribí para filtrar.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Combobox buscable para un centro de costo ──────────────────────────────
function CCCombobox({
  centros, value, onChange,
}: {
  centros: Centro[];
  value: string;
  onChange: (centroId: string, nombre: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const selected = centros.find((c) => c.id === value);
  const filtered = query.trim()
    ? centros.filter((c) => c.nombre.toLowerCase().includes(query.toLowerCase())).slice(0, 30)
    : centros.slice(0, 30);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div ref={ref} className="relative flex-1">
      <div
        className={`input flex items-center justify-between cursor-pointer text-sm ${open ? "border-blue-500 ring-2 ring-blue-100" : ""}`}
        onClick={() => setOpen(!open)}
      >
        {selected ? (
          <span className="text-gray-800 truncate">{selected.nombre}</span>
        ) : (
          <span className="text-gray-400">Buscar centro...</span>
        )}
        {selected ? (
          <button type="button" onClick={(e) => { e.stopPropagation(); onChange("", ""); setQuery(""); setOpen(true); }} className="ml-2 text-gray-400 hover:text-gray-600 shrink-0">×</button>
        ) : (
          <span className="text-gray-400 text-xs shrink-0">▼</span>
        )}
      </div>
      {open && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden">
          <div className="p-2 border-b border-gray-100">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full px-2 py-1.5 text-sm border border-gray-200 rounded focus:outline-none focus:border-blue-400"
              placeholder="Buscar por nombre..."
              onClick={(e) => e.stopPropagation()}
            />
          </div>
          <ul className="max-h-48 overflow-y-auto">
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-sm text-gray-400">Sin resultados</li>
            ) : (
              filtered.map((c) => (
                <li
                  key={c.id}
                  onMouseDown={() => { onChange(c.id, c.nombre); setQuery(""); setOpen(false); }}
                  className={`px-3 py-2 text-sm cursor-pointer hover:bg-blue-50 ${c.id === value ? "bg-blue-50 text-blue-700 font-medium" : "text-gray-700"}`}
                >
                  {c.nombre}
                  {c.empresa && <span className="text-xs text-gray-400 ml-1">({c.empresa.razonSocial.split(" ")[0]})</span>}
                </li>
              ))
            )}
          </ul>
          {!query && centros.length > 30 && (
            <p className="px-3 py-1.5 text-xs text-gray-400 border-t border-gray-100">
              Mostrando 30 de {centros.length}. Escribí para filtrar.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Multi-selector de centros de costo ─────────────────────────────────────
function MultiCCSelector({
  centros, distribucion, montoTotal, onChange,
}: {
  centros: Centro[];
  distribucion: CCDistribucion[];
  montoTotal: number;
  onChange: (d: CCDistribucion[]) => void;
}) {
  const totalPct = distribucion.reduce((s, d) => s + (parseFloat(d.porcentaje) || 0), 0);
  const ok = distribucion.length === 0 || Math.abs(totalPct - 100) < 0.01;

  function add() {
    onChange([...distribucion, { centroId: "", nombre: "", porcentaje: "" }]);
  }

  function remove(i: number) {
    onChange(distribucion.filter((_, idx) => idx !== i));
  }

  function handlePct(i: number, porcentaje: string) {
    onChange(distribucion.map((d, idx) => idx !== i ? d : { ...d, porcentaje }));
  }

  return (
    <div className="space-y-2">
      {distribucion.map((d, i) => {
        const pct = parseFloat(d.porcentaje) || 0;
        const montoCC = montoTotal > 0 ? (pct / 100) * montoTotal : 0;
        return (
          <div key={i} className="flex items-center gap-2 min-w-0">
            <div className="flex-1 min-w-0">
              <CCCombobox
                centros={centros}
                value={d.centroId}
                onChange={(centroId, nombre) =>
                  onChange(distribucion.map((x, idx) => idx !== i ? x : { ...x, centroId, nombre }))
                }
              />
            </div>
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              value={d.porcentaje}
              onChange={(e) => handlePct(i, e.target.value)}
              className="input text-right text-sm px-1 shrink-0"
              style={{ width: "80px" }}
              placeholder="%"
            />
            <span className="text-xs text-gray-500 shrink-0">%</span>
            <span className="text-xs text-gray-600 shrink-0 text-right font-medium" style={{ width: "88px" }}>
              {montoTotal > 0 && d.porcentaje !== "" ? formatCurrency(montoCC) : "—"}
            </span>
            <button type="button" onClick={() => remove(i)} className="text-red-400 hover:text-red-600 leading-none shrink-0 text-lg">
              ×
            </button>
          </div>
        );
      })}
      {distribucion.length > 0 && (
        <p className={`text-xs font-medium ${ok ? "text-green-600" : totalPct > 100 ? "text-red-500" : "text-orange-500"}`}>
          Total: {totalPct.toFixed(1)}% {ok ? "✓" : totalPct > 100 ? "(excede 100%)" : "(debe sumar 100%)"}
        </p>
      )}
      <button
        type="button"
        onClick={add}
        className="text-xs text-blue-600 hover:text-blue-800 hover:underline"
      >
        + Agregar centro de costos
      </button>
    </div>
  );
}

// ─── Tarjeta de línea ────────────────────────────────────────────────────────
function LineaCard({
  index, linea, expanded, bankHighlighted, today, threeMonthsAgo,
  onToggle, onUpdate, onCCDistribucionChange, onProveedorSelect, onDelete, canDelete,
  cuentas, centros,
}: {
  index: number; linea: Linea; expanded: boolean; bankHighlighted: boolean;
  today: string; threeMonthsAgo: string;
  onToggle: () => void; onUpdate: (f: keyof Linea, v: any) => void;
  onCCDistribucionChange: (d: CCDistribucion[]) => void;
  onProveedorSelect: (prov: Proveedor) => void; onDelete: () => void; canDelete: boolean;
  cuentas: Cuenta[]; centros: Centro[];
}) {
  const monto = parseFloat(linea.monto) || 0;
  const tieneProveedor = linea.proveedorTexto || linea.proveedorId;
  const selectedCuenta = cuentas.find((c) => c.id === linea.cuentaId);
  const primerCC = linea.centrosCostoDistribucion[0];
  const isOldDate = linea.fechaComprobante && linea.fechaComprobante < threeMonthsAgo;

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3.5 cursor-pointer hover:bg-gray-50" onClick={onToggle}>
        <div className="flex items-center gap-3">
          <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center shrink-0">
            {index + 1}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-800 truncate">
              {linea.detalleGasto || "Nueva línea"}
              {tieneProveedor && <span className="text-gray-400 font-normal"> · {linea.proveedorTexto}</span>}
              {linea.tipoComprobante === "Nota crédito" && (
                <span className="ml-2 text-xs bg-red-50 text-red-600 px-1.5 py-0.5 rounded font-normal">NC − resta</span>
              )}
            </p>
            <p className="text-xs text-gray-400 truncate">
              {linea.cuentaTexto || "Sin cuenta"} · {linea.formaPago}
              {primerCC?.nombre && ` · ${primerCC.nombre}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0 ml-3">
          <span className="text-sm font-semibold text-gray-700">{monto > 0 ? formatCurrency(monto) : "—"}</span>
          {canDelete && (
            <button type="button" onClick={(e) => { e.stopPropagation(); onDelete(); }} className="text-red-400 hover:text-red-600 text-xs transition-colors">
              Eliminar
            </button>
          )}
          <span className="text-gray-400 text-xs">{expanded ? "▲" : "▼"}</span>
        </div>
      </div>

      {/* Cuerpo */}
      {expanded && (
        <div className="px-5 pb-5 border-t border-gray-100 pt-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

            {/* Proveedor */}
            <div>
              <label className="label">Proveedor</label>
              <ProveedorCombobox
                proveedorId={linea.proveedorId}
                proveedorTexto={linea.proveedorTexto}
                onSelect={onProveedorSelect}
                onTextChange={(texto) => { onUpdate("proveedorTexto", texto); onUpdate("proveedorCuit", ""); }}
                onClear={() => { onUpdate("proveedorId", ""); onUpdate("proveedorTexto", ""); onUpdate("proveedorCuit", ""); }}
              />
              {!linea.proveedorId && linea.proveedorTexto && (
                <input
                  value={linea.proveedorCuit}
                  onChange={(e) => onUpdate("proveedorCuit", e.target.value)}
                  className="input mt-1.5 text-sm font-mono"
                  placeholder="CUIT (ej: 30-12345678-9)"
                />
              )}
            </div>

            {/* Comprobante: tipo + letra + número */}
            <div>
              <label className="label">Comprobante</label>
              <div className="flex gap-1.5">
                <select
                  value={linea.tipoComprobante}
                  onChange={(e) => onUpdate("tipoComprobante", e.target.value)}
                  className="input"
                  style={{ width: "120px", flexShrink: 0 }}
                >
                  <option value="">Tipo</option>
                  <option>Factura</option>
                  <option>Recibo</option>
                  <option>Ticket</option>
                  <option>Remito</option>
                  <option>Nota débito</option>
                  <option>Nota crédito</option>
                  <option>Otro</option>
                </select>
                <select
                  value={linea.letraComprobante}
                  onChange={(e) => onUpdate("letraComprobante", e.target.value)}
                  className="input"
                  style={{ width: "60px", flexShrink: 0 }}
                >
                  <option value="">—</option>
                  <option>A</option>
                  <option>B</option>
                  <option>C</option>
                  <option>X</option>
                  <option>E</option>
                  <option>M</option>
                </select>
                <input
                  value={linea.nroComprobante}
                  onChange={(e) => onUpdate("nroComprobante", e.target.value)}
                  className="input flex-1"
                  placeholder="0001-00123456"
                />
              </div>
            </div>

            {/* Fecha comprobante */}
            <div>
              <label className="label">Fecha comprobante</label>
              <input
                type="date"
                value={linea.fechaComprobante}
                max={today}
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdate("fechaComprobante", val);
                  if (val && val >= threeMonthsAgo) onUpdate("motivoAtraso", "");
                }}
                className={`input ${isOldDate ? "border-orange-400" : ""}`}
              />
              {isOldDate && (
                <div className="mt-2">
                  <label className="label text-orange-600">Motivo (fecha mayor a 3 meses) *</label>
                  <input
                    value={linea.motivoAtraso}
                    onChange={(e) => onUpdate("motivoAtraso", e.target.value)}
                    className="input border-orange-300 focus:border-orange-500"
                    placeholder="Explicá por qué se rinde fuera de término"
                    required
                  />
                </div>
              )}
            </div>

            {/* Detalle */}
            <div className="md:col-span-2">
              <label className="label">Detalle del gasto *</label>
              <input value={linea.detalleGasto} onChange={(e) => onUpdate("detalleGasto", e.target.value)} className="input" placeholder="Descripción del gasto" required />
            </div>

            {/* Monto */}
            <div>
              <label className="label">Importe ($) *</label>
              <MontoInput
                value={linea.monto}
                onChange={(v) => onUpdate("monto", v)}
                className="input"
              />
            </div>

            {/* Cuenta contable */}
            <div className="md:col-span-2">
              <label className="label">Cuenta contable</label>
              <CuentaCombobox
                cuentas={cuentas}
                value={linea.cuentaId}
                onChange={(id, texto) => { onUpdate("cuentaId", id); onUpdate("cuentaTexto", texto); }}
              />
              {selectedCuenta?.descripcion && (
                <p className="text-xs text-gray-400 mt-1 italic">{selectedCuenta.descripcion}</p>
              )}
            </div>

            {/* Forma de pago */}
            <div>
              <label className="label">Forma de pago *</label>
              <select value={linea.formaPago} onChange={(e) => onUpdate("formaPago", e.target.value)} className="input">
                <option>Efectivo</option>
                <option>Transferencia</option>
                <option>E-cheq</option>
                <option>Débito automático</option>
              </select>
            </div>

            {/* Fecha de pago solicitada (auto-calc, editable) */}
            <div>
              <label className="label">Fecha de pago solicitada</label>
              <input
                type="date"
                value={linea.fechaPagoSolicitada}
                onChange={(e) => onUpdate("fechaPagoSolicitada", e.target.value)}
                className={`input ${linea.fechaPagoSolicitada && !isPaymentDay(linea.fechaPagoSolicitada) ? "border-orange-400" : ""}`}
              />
              {linea.fechaPagoSolicitada && !isPaymentDay(linea.fechaPagoSolicitada) && (
                <p className="text-xs text-orange-500 mt-1">⚠ No corresponde al cronograma PAP (martes o viernes)</p>
              )}
            </div>

            {/* Compra mercadería */}
            <div className="flex items-center gap-2 pt-5">
              <input type="checkbox" id={`cm-${index}`} checked={linea.compraMercaderia} onChange={(e) => onUpdate("compraMercaderia", e.target.checked)} className="w-4 h-4 accent-blue-600" />
              <label htmlFor={`cm-${index}`} className="text-sm text-gray-700">Compra de mercadería</label>
            </div>

            {/* Centro de costos — multi */}
            <div className="md:col-span-3">
              <label className="label">Centro de costos</label>
              <MultiCCSelector
                centros={centros}
                distribucion={linea.centrosCostoDistribucion}
                montoTotal={parseFloat(linea.monto) || 0}
                onChange={onCCDistribucionChange}
              />
            </div>

            {/* Notas */}
            <div className="md:col-span-3">
              <label className="label">Notas</label>
              <textarea value={linea.notas} onChange={(e) => onUpdate("notas", e.target.value)} className="input resize-none" rows={2} placeholder="Observaciones adicionales..." />
            </div>
          </div>

          {/* Datos bancarios */}
          {(linea.formaPago === "Transferencia" || linea.formaPago === "E-cheq") && (
            <div
              className="border-t border-gray-100 pt-4 rounded-lg transition-all duration-300"
              style={bankHighlighted ? { backgroundColor: "#eff6ff", outline: "2px solid #3b82f6" } : {}}
            >
              <div className="flex items-center gap-2 mb-3">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  {linea.formaPago === "E-cheq" ? "Datos para e-cheq" : "Datos bancarios"}
                </p>
                {bankHighlighted && (
                  <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full animate-pulse">
                    Auto-completado desde proveedor
                  </span>
                )}
              </div>
              {linea.formaPago === "E-cheq" ? (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="label">CUIT cuenta</label>
                    <input value={linea.cbu} onChange={(e) => onUpdate("cbu", e.target.value)} className="input font-mono text-xs" placeholder="20-12345678-9" />
                  </div>
                  <div>
                    <label className="label">Email notificación</label>
                    <input type="email" value={linea.mail} onChange={(e) => onUpdate("mail", e.target.value)} className="input" />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <label className="label">CBU</label>
                    <input value={linea.cbu} onChange={(e) => onUpdate("cbu", e.target.value)} className="input font-mono text-xs" placeholder="22 dígitos" />
                  </div>
                  <div>
                    <label className="label">Alias</label>
                    <input value={linea.alias} onChange={(e) => onUpdate("alias", e.target.value)} className="input" />
                  </div>
                  <div>
                    <label className="label">Titular</label>
                    <input value={linea.titular} onChange={(e) => onUpdate("titular", e.target.value)} className="input" />
                  </div>
                  <div>
                    <label className="label">Email</label>
                    <input type="email" value={linea.mail} onChange={(e) => onUpdate("mail", e.target.value)} className="input" />
                  </div>
                  <div>
                    <label className="label">WhatsApp</label>
                    <input value={linea.whatsapp} onChange={(e) => onUpdate("whatsapp", e.target.value)} className="input" />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
