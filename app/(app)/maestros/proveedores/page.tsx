import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import Link from "next/link";

const PAGE_SIZE = 100;

export default async function ProveedoresPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const session = await auth();
  if ((session!.user as any).rol !== "Admin") redirect("/dashboard");

  const { q = "", page: pageStr = "1" } = await searchParams;
  const page = Math.max(1, parseInt(pageStr) || 1);
  const skip = (page - 1) * PAGE_SIZE;

  const where = q.trim()
    ? {
        OR: [
          { razonSocial: { contains: q, mode: "insensitive" as const } },
          { codigo: { contains: q, mode: "insensitive" as const } },
          { cuit: { contains: q } },
        ],
      }
    : {};

  const [proveedores, total] = await Promise.all([
    prisma.proveedor.findMany({ where, orderBy: { razonSocial: "asc" }, take: PAGE_SIZE, skip }),
    prisma.proveedor.count({ where }),
  ]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  function pageHref(p: number) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return `/maestros/proveedores${qs ? `?${qs}` : ""}`;
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Proveedores</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {total.toLocaleString("es-AR")} registro{total !== 1 ? "s" : ""}
            {q && ` · búsqueda: "${q}"`}
          </p>
        </div>
        <Link
          href="/maestros/proveedores/nueva"
          className="px-4 py-2 bg-blue-900 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 transition-colors"
        >
          + Agregar
        </Link>
      </div>

      <form method="GET" className="mb-4 flex gap-2">
        <input
          name="q"
          defaultValue={q}
          className="input max-w-sm"
          placeholder="Buscar por razón social, código o CUIT..."
          autoComplete="off"
        />
        <button type="submit" className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">
          Buscar
        </button>
        {q && (
          <Link href="/maestros/proveedores" className="px-4 py-2 text-sm text-gray-500 hover:text-gray-700">
            Limpiar
          </Link>
        )}
      </form>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {proveedores.length === 0 ? (
          <div className="p-10 text-center text-gray-400">Sin resultados</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {["Código", "Razón Social", "CUIT", "Alias CBU", "Estado"].map((h) => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
                <th className="px-5 py-3 w-16"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {proveedores.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-5 py-3 text-gray-500 font-mono text-xs">{p.codigo}</td>
                  <td className="px-5 py-3 text-gray-700 max-w-xs truncate">{p.razonSocial}</td>
                  <td className="px-5 py-3 text-gray-700">{p.cuit ?? "-"}</td>
                  <td className="px-5 py-3 text-gray-700">{p.alias ?? "-"}</td>
                  <td className="px-5 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${p.activo ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-400"}`}>
                      {p.activo ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Link href={`/maestros/proveedores/${p.id}`} className="text-xs text-blue-600 hover:underline">
                      Editar
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-gray-500">
            Página {page} de {totalPages} · mostrando {proveedores.length} de {total.toLocaleString("es-AR")}
          </p>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={pageHref(page - 1)} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">
                ← Anterior
              </Link>
            )}
            {page < totalPages && (
              <Link href={pageHref(page + 1)} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">
                Siguiente →
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
