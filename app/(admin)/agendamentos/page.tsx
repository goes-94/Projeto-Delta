"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Plus, Search, Filter, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import {
  collection,
  query,
  where,
  getDocs,
  Timestamp,
  doc,
  updateDoc,
} from "firebase/firestore";
import { db } from "../../../firebaseConfig";
import { useAuth } from "../context/AuthContext";

type StatusAgendamento = "pendente" | "confirmado" | "concluido" | "cancelado";
type PeriodoFiltro = "todos" | "hoje" | "semana" | "mes";

const PAGE_SIZE = 20;

async function alterarStatus(id: string, novoStatus: StatusAgendamento) {
  try {
    await updateDoc(doc(db, "agendamentos", id), {
      status: novoStatus,
    });
    return true;
  } catch (error) {
    console.error("Erro ao atualizar status:", error);
    return false;
  }
}

interface Agendamento {
  id: string;
  empresaId?: string;
  cliente: string;
  servico: string;
  data: Timestamp | string;
  horario: string;
  valor: number;
  status: StatusAgendamento;
}

function normalizarStatus(status: unknown): StatusAgendamento {
  if (
    status === "pendente" ||
    status === "confirmado" ||
    status === "concluido" ||
    status === "cancelado"
  ) {
    return status;
  }
  return "pendente";
}

function parseDataLocal(data: Timestamp | string): Date | null {
  if (!data) return null;

  if (typeof data === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(data)) {
      const [ano, mes, dia] = data.split("-").map(Number);
      return new Date(ano, mes - 1, dia);
    }
    const d = new Date(data);
    return isNaN(d.getTime()) ? null : d;
  }

  return data.toDate();
}

function chaveDataISO(date: Date | null): string {
  if (!date) return "sem-data";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatarCabecalhoData(chaveISO: string): string {
  if (chaveISO === "sem-data") return "Sem data definida";

  const [ano, mes, dia] = chaveISO.split("-").map(Number);
  const dataObj = new Date(ano, mes - 1, dia);
  const hoje = new Date();
  const hojeISO = chaveDataISO(hoje);

  const ontem = new Date(hoje);
  ontem.setDate(hoje.getDate() - 1);
  const ontemISO = chaveDataISO(ontem);

  const amanha = new Date(hoje);
  amanha.setDate(hoje.getDate() + 1);
  const amanhaISO = chaveDataISO(amanha);

  const formatada = dataObj.toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  if (chaveISO === hojeISO) return `Hoje — ${formatada}`;
  if (chaveISO === ontemISO) return `Ontem — ${formatada}`;
  if (chaveISO === amanhaISO) return `Amanhã — ${formatada}`;
  return formatada;
}

function formatarValor(valor: number) {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function timestampOrdenacao(ag: Agendamento): number {
  const base = parseDataLocal(ag.data);
  if (!base) return 0;

  const match = /^(\d{1,2}):(\d{2})$/.exec((ag.horario || "").trim());
  const horas = match ? Number(match[1]) : 0;
  const minutos = match ? Number(match[2]) : 0;

  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    horas,
    minutos,
    0,
    0
  ).getTime();
}

function dentroDoPeriodo(ag: Agendamento, periodo: PeriodoFiltro): boolean {
  if (periodo === "todos") return true;

  const dataObj = parseDataLocal(ag.data);
  if (!dataObj) return false;

  const agora = new Date();
  const inicioHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const inicioData = new Date(dataObj.getFullYear(), dataObj.getMonth(), dataObj.getDate());

  if (periodo === "hoje") {
    return inicioData.getTime() === inicioHoje.getTime();
  }

  if (periodo === "semana") {
    const diffDias =
      Math.abs(inicioData.getTime() - inicioHoje.getTime()) / (1000 * 60 * 60 * 24);
    return diffDias <= 7;
  }

  return (
    dataObj.getFullYear() === agora.getFullYear() &&
    dataObj.getMonth() === agora.getMonth()
  );
}

export default function AgendamentosPage() {
  const { user, empresaId, empresaLoading } = useAuth();
  const [agendamentos, setAgendamentos] = useState<Agendamento[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"todos" | StatusAgendamento>("todos");
  const [periodoFilter, setPeriodoFilter] = useState<PeriodoFiltro>("todos");
  const [showFilters, setShowFilters] = useState(true);
  const [ordemDesc, setOrdemDesc] = useState(true);
  const [paginaAtual, setPaginaAtual] = useState(1);
  const [salvandoId, setSalvandoId] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;

    async function buscarAgendamentos() {
      if (empresaLoading) return;

      if (!user || !empresaId) {
        if (ativo) {
          setAgendamentos([]);
          setLoading(false);
        }
        return;
      }

      if (ativo) setLoading(true);

      try {
        const agendamentosRef = collection(db, "agendamentos");
        const q = query(agendamentosRef, where("empresaId", "==", empresaId));
        const snapshot = await getDocs(q);

        const lista: Agendamento[] = snapshot.docs.map((docItem) => {
          const data = docItem.data();
          return {
            id: docItem.id,
            empresaId: data.empresaId,
            cliente: data.cliente || "",
            servico: data.servico || "",
            data: data.data || "",
            horario: data.horario || "",
            valor: typeof data.valor === "number" ? data.valor : 0,
            status: normalizarStatus(data.status),
          };
        });

        if (ativo) {
          setAgendamentos(lista);
        }
      } catch (error) {
        console.error("Erro ao buscar agendamentos:", error);
      } finally {
        if (ativo) {
          setLoading(false);
        }
      }
    }

    buscarAgendamentos();

    return () => {
      ativo = false;
    };
  }, [user, empresaId, empresaLoading]);

  useEffect(() => {
    setPaginaAtual(1);
  }, [searchTerm, statusFilter, periodoFilter, ordemDesc]);

  const filtradosEOrdenados = useMemo(() => {
    const termo = searchTerm.trim().toLowerCase();

    return agendamentos
      .filter((item) => {
        if (statusFilter !== "todos" && item.status !== statusFilter) {
          return false;
        }
        if (!dentroDoPeriodo(item, periodoFilter)) {
          return false;
        }
        if (!termo) return true;
        return (
          item.cliente.toLowerCase().includes(termo) ||
          item.servico.toLowerCase().includes(termo)
        );
      })
      .sort((a, b) => {
        const diff = timestampOrdenacao(b) - timestampOrdenacao(a);
        return ordemDesc ? diff : -diff;
      });
  }, [agendamentos, searchTerm, statusFilter, periodoFilter, ordemDesc]);

  const totalPaginas = Math.max(1, Math.ceil(filtradosEOrdenados.length / PAGE_SIZE));
  const paginaSegura = Math.min(paginaAtual, totalPaginas);

  const itensPagina = useMemo(() => {
    const inicio = (paginaSegura - 1) * PAGE_SIZE;
    return filtradosEOrdenados.slice(inicio, inicio + PAGE_SIZE);
  }, [filtradosEOrdenados, paginaSegura]);

  const gruposDaPagina = useMemo(() => {
    const mapa = new Map<
      string,
      { chave: string; titulo: string; itens: Agendamento[] }
    >();

    for (const ag of itensPagina) {
      const chave = chaveDataISO(parseDataLocal(ag.data));
      const atual = mapa.get(chave);
      if (atual) {
        atual.itens.push(ag);
      } else {
        mapa.set(chave, {
          chave,
          titulo: formatarCabecalhoData(chave),
          itens: [ag],
        });
      }
    }

    return Array.from(mapa.values());
  }, [itensPagina]);

  const kpis = useMemo(() => {
    const total = filtradosEOrdenados.length;
    const concluidos = filtradosEOrdenados.filter((i) => i.status === "concluido").length;
    const pendentes = filtradosEOrdenados.filter(
      (i) => i.status === "pendente" || i.status === "confirmado"
    ).length;

    return { total, concluidos, pendentes };
  }, [filtradosEOrdenados]);

  async function handleStatusChange(id: string, novoStatus: StatusAgendamento) {
    setSalvandoId(id);
    const sucesso = await alterarStatus(id, novoStatus);
    setSalvandoId(null);

    if (sucesso) {
      setAgendamentos((lista) =>
        lista.map((item) => (item.id === id ? { ...item, status: novoStatus } : item))
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">Agendamentos</h1>
          <p className="text-slate-400">Gerencie a agenda da sua unidade</p>
        </div>
        <Link href="/calendario" passHref>
          <button className="bg-gold-500 hover:bg-gold-600 text-navy-900 px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-all">
            <Plus size={20} />
            Novo Agendamento
          </button>
        </Link>
      </div>

      {/* KPIs operacionais do recorte atual (sem faturamento) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-navy-900 border border-navy-800 rounded-xl p-4">
          <p className="text-xs text-slate-400 uppercase">Agendamentos (filtro)</p>
          <p className="text-xl font-bold text-white mt-1">{kpis.total}</p>
        </div>
        <div className="bg-navy-900 border border-navy-800 rounded-xl p-4">
          <p className="text-xs text-slate-400 uppercase">Em aberto / Confirmados</p>
          <p className="text-xl font-bold text-sky-400 mt-1">{kpis.pendentes}</p>
        </div>
        <div className="bg-navy-900 border border-navy-800 rounded-xl p-4">
          <p className="text-xs text-slate-400 uppercase">Concluídos</p>
          <p className="text-xl font-bold text-emerald-400 mt-1">{kpis.concluidos}</p>
        </div>
      </div>

      {/* Busca + filtros */}
      <div className="space-y-3 bg-navy-900 p-4 rounded-xl border border-navy-800">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 text-slate-500" size={18} />
            <input
              type="text"
              placeholder="Buscar por cliente ou serviço..."
              className="w-full bg-navy-800 border border-navy-700 rounded-lg py-2 pl-10 pr-4 text-white placeholder-slate-500 focus:outline-none focus:border-gold-500"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-navy-800 border border-navy-700 rounded-lg text-slate-300 hover:text-white"
          >
            <Filter size={18} />
            Filtros
          </button>
        </div>

        {showFilters && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-navy-800">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ["todos", "Todos"],
                  ["hoje", "Hoje"],
                  ["semana", "7 dias"],
                  ["mes", "Este mês"],
                ] as const
              ).map(([valor, label]) => (
                <button
                  key={valor}
                  type="button"
                  onClick={() => setPeriodoFilter(valor)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    periodoFilter === valor
                      ? "bg-gold-500 text-navy-900 border-gold-500"
                      : "bg-navy-800 text-slate-300 border-navy-700 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "todos" | StatusAgendamento)
                }
                className="bg-navy-800 border border-navy-700 rounded-lg px-3 py-1.5 text-sm text-white"
              >
                <option className="text-black" value="todos">Todos os status</option>
                <option className="text-black" value="pendente">Pendente</option>
                <option className="text-black" value="confirmado">Confirmado</option>
                <option className="text-black" value="concluido">Concluído</option>
                <option className="text-black" value="cancelado">Cancelado</option>
              </select>

              <button
                type="button"
                onClick={() => setOrdemDesc((d) => !d)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-navy-800 border border-navy-700 text-slate-300 hover:text-white"
              >
                {ordemDesc ? "Mais recentes primeiro" : "Mais antigos primeiro"}
              </button>

              {(searchTerm || statusFilter !== "todos" || periodoFilter !== "todos") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    setStatusFilter("todos");
                    setPeriodoFilter("todos");
                  }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs text-amber-300 hover:bg-navy-800"
                >
                  <RotateCcw size={14} />
                  Limpar
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Lista agrupada por data + paginação de 20 */}
      <div className="bg-navy-900 border border-navy-800 rounded-xl p-6 space-y-6">
        {empresaLoading || loading ? (
          <p className="text-slate-400 text-center py-4">
            Carregando agendamentos...
          </p>
        ) : !empresaId ? (
          <p className="text-amber-300 text-center py-4">
            Nenhuma empresa vinculada a este usuário ainda.
          </p>
        ) : filtradosEOrdenados.length === 0 ? (
          <p className="text-slate-500 text-center py-4">
            Nenhum agendamento encontrado para este período.
          </p>
        ) : (
          <>
            <div className="space-y-6">
              {gruposDaPagina.map((grupo) => (
                <div
                  key={grupo.chave}
                  className="border border-navy-800 rounded-lg overflow-hidden"
                >
                  <div className="flex items-center justify-between px-4 py-2.5 bg-navy-800/80 border-b border-navy-800">
                    <span className="font-semibold text-sm text-white">
                      {grupo.titulo}
                    </span>
                    <span className="text-xs text-slate-300">
                      {grupo.itens.length}{" "}
                      {grupo.itens.length === 1 ? "agendamento" : "agendamentos"}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-white text-sm">
                      <thead>
                        <tr className="border-b border-navy-800 text-slate-400">
                          <th className="text-left py-2 px-4">Cliente</th>
                          <th className="text-left py-2 px-4">Serviço</th>
                          <th className="text-left py-2 px-4 w-28">Horário</th>
                          <th className="text-left py-2 px-4 w-32">Valor</th>
                          <th className="text-left py-2 px-4 w-40">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {grupo.itens.map((ag) => (
                          <tr
                            key={ag.id}
                            className="border-b border-navy-800/60 last:border-b-0 hover:bg-navy-800/50"
                          >
                            <td className="py-2.5 px-4 font-medium">{ag.cliente}</td>
                            <td className="py-2.5 px-4 text-slate-200">{ag.servico}</td>
                            <td className="py-2.5 px-4 text-slate-300">
                              {ag.horario || "—"}
                            </td>
                            <td className="py-2.5 px-4">{formatarValor(ag.valor)}</td>
                            <td className="py-2.5 px-4">
                              <select
                                disabled={salvandoId === ag.id}
                                value={ag.status}
                                onChange={(e) =>
                                  handleStatusChange(
                                    ag.id,
                                    e.target.value as StatusAgendamento
                                  )
                                }
                                className={`px-3 py-1 rounded-md text-sm font-medium border disabled:opacity-60 ${
                                  ag.status === "concluido"
                                    ? "bg-green-600 border-green-500 text-white"
                                    : ag.status === "cancelado"
                                    ? "bg-red-600 border-red-500 text-white"
                                    : ag.status === "confirmado"
                                    ? "bg-blue-600 border-blue-500 text-white"
                                    : "bg-yellow-600 border-yellow-500 text-white"
                                }`}
                              >
                                <option value="pendente">Pendente</option>
                                <option value="confirmado">Confirmado</option>
                                <option value="concluido">Concluído</option>
                                <option value="cancelado">Cancelado</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-navy-800 text-sm text-slate-300">
              <span>
                Mostrando {(paginaSegura - 1) * PAGE_SIZE + 1}–
                {Math.min(paginaSegura * PAGE_SIZE, filtradosEOrdenados.length)} de{" "}
                {filtradosEOrdenados.length}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={paginaSegura <= 1}
                  onClick={() => setPaginaAtual((p) => Math.max(1, p - 1))}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-navy-800 border border-navy-700 disabled:opacity-40 hover:text-white"
                >
                  <ChevronLeft size={16} />
                  Anterior
                </button>
                <span className="px-2">
                  Página {paginaSegura} de {totalPaginas}
                </span>
                <button
                  type="button"
                  disabled={paginaSegura >= totalPaginas}
                  onClick={() => setPaginaAtual((p) => Math.min(totalPaginas, p + 1))}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-navy-800 border border-navy-700 disabled:opacity-40 hover:text-white"
                >
                  Próxima
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}