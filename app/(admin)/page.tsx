"use client";

import { useEffect, useMemo, useState } from "react";
import {
  collection,
  query,
  where,
  Timestamp,
  onSnapshot,
  getDocs,
} from "firebase/firestore";
import { db } from "../../firebaseConfig";
import { useAuth } from "./context/AuthContext"; // Ajuste o caminho se necessário
import "../globals.css";

interface Agendamento {
  id: string;
  empresaId?: string;
  cliente: string;
  servico: string;
  data: Timestamp | string | Date | number | null;
  horario: string | Timestamp;
  valor: number;
  status: string;
}

interface DashboardData {
  agendamentosHoje: number;
  faturamentoDiario: number;
  taxaOcupacao: number;
  feedbackMedio: number;
  listaAgendamentos: Agendamento[];
}

interface ColunaFaturamentoDia {
  chaveData: string;
  rotuloDia: string;
  dataFormatada: string;
  valor: number;
  quantidade: number;
}

function converterParaDate(valorData: unknown): Date | null {
  if (!valorData) return null;

  if (
    typeof valorData === "object" &&
    "toDate" in valorData &&
    typeof (valorData as { toDate?: unknown }).toDate === "function"
  ) {
    const d = (valorData as { toDate: () => Date }).toDate();
    return isNaN(d.getTime()) ? null : d;
  }

  if (valorData instanceof Date) {
    return isNaN(valorData.getTime()) ? null : valorData;
  }

  if (typeof valorData === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(valorData)) {
      const [ano, mes, dia] = valorData.split("-").map(Number);
      const d = new Date(ano, mes - 1, dia);
      return isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(valorData);
    return isNaN(d.getTime()) ? null : d;
  }

  if (typeof valorData === "number") {
    const d = new Date(valorData);
    return isNaN(d.getTime()) ? null : d;
  }

  return null;
}

function chaveCalendarioLocal(data: Date): string {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

export default function DashboardPage() {
  const { user, empresaId, empresaLoading } = useAuth();

  const [dados, setDados] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [linkCopiado, setLinkCopiado] = useState(false);

  const linkPortalLoja = empresaId
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/portal?empresa=${encodeURIComponent(empresaId)}#agendamentos`
    : "";

  async function handleCopiarLinkLoja() {
    if (!linkPortalLoja) return;

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(linkPortalLoja);
      } else {
        const tempInput = document.createElement("input");
        tempInput.value = linkPortalLoja;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand("copy");
        document.body.removeChild(tempInput);
      }

      setLinkCopiado(true);
      window.setTimeout(() => setLinkCopiado(false), 2500);
    } catch (err) {
      console.error("Erro ao copiar link da loja:", err);
    }
  }

  function formatarData(data: Agendamento["data"]) {
    const dataConvertida = converterParaDate(data);
    if (!dataConvertida) return typeof data === "string" ? data : "";
    return dataConvertida.toLocaleDateString("pt-BR");
  }

  function formatarValor(valor: number) {
    return valor.toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  }

  useEffect(() => {
    if (empresaLoading) return;

    if (!user || !empresaId) {
      setDados(null);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    const qAgendamentos = query(
      collection(db, "agendamentos"),
      where("empresaId", "==", empresaId)
    );

    const unsubscribe = onSnapshot(
      qAgendamentos,
      async (snapshot) => {
        try {
          const listaAgendamentos: Agendamento[] = snapshot.docs.map(
            (docItem) => {
              const data = docItem.data();

              let valor = 0;

              if (typeof data.valor === "number") {
                valor = data.valor;
              } else if (typeof data.valor === "string") {
                valor =
                  parseFloat(
                    data.valor
                      .replace("R$", "")
                      .replace(/\./g, "")
                      .replace(",", ".")
                      .trim()
                  ) || 0;
              }

              return {
                id: docItem.id,
                empresaId: data.empresaId,
                cliente: data.cliente ?? "",
                servico: data.servico ?? "",
                data: data.data ?? null,
                horario: data.horario ?? "",
                valor,
                status: data.status ?? "pendente",
              };
            }
          );

          const hoje = new Date();
          const hojeBR = hoje.toLocaleDateString("pt-BR");

          const agendamentosHojeLista = listaAgendamentos.filter((item) => {
            if (!item.data || item.status === "cancelado") {
              return false;
            }

            const dataAgendamento = converterParaDate(item.data);
            if (!dataAgendamento) return false;

            return dataAgendamento.toLocaleDateString("pt-BR") === hojeBR;
          });

          const agendamentosHoje = agendamentosHojeLista.length;

          const faturamentoDiario = agendamentosHojeLista
            .filter((item) => item.status === "concluido")
            .reduce((acc, item) => acc + item.valor, 0);

          let taxaOcupacao = 0;
          let feedbackMedio = 0;

          /* MEMBROS DA EMPRESA */
          try {
            const qMembros = query(
              collection(db, "membros"),
              where("empresaId", "==", empresaId)
            );
            const membrosSnapshot = await getDocs(qMembros);

            const totalMembros = membrosSnapshot.size;
            const vagasPorMembro = 8;
            const capacidadeDoDia = totalMembros * vagasPorMembro;

            const ocupadosHoje = agendamentosHojeLista.filter(
              (agendamento) => agendamento.status !== "cancelado"
            ).length;

            taxaOcupacao =
              capacidadeDoDia > 0
                ? Math.round((ocupadosHoje / capacidadeDoDia) * 100)
                : 0;
          } catch (err) {
            console.error("Erro ao consultar membros da empresa:", err);
          }

          /* AVALIAÇÕES DA EMPRESA */
          try {
            const qAvaliacoes = query(
              collection(db, "avaliacoes"),
              where("empresaId", "==", empresaId)
            );
            const avaliacoesSnapshot = await getDocs(qAvaliacoes);

            let somaNotas = 0;
            let totalNotas = 0;

            avaliacoesSnapshot.forEach((docItem) => {
              const avaliacao = docItem.data();
              if (typeof avaliacao.nota === "number") {
                somaNotas += avaliacao.nota;
                totalNotas++;
              }
            });

            feedbackMedio =
              totalNotas > 0
                ? Number((somaNotas / totalNotas).toFixed(1))
                : 0;
          } catch (err) {
            console.error("Erro ao consultar avaliações da empresa:", err);
          }

          setDados({
            agendamentosHoje,
            faturamentoDiario,
            taxaOcupacao,
            feedbackMedio,
            listaAgendamentos,
          });

          setLoading(false);
          setError(null);
        } catch (err) {
          console.error("Erro Dashboard:", err);
          setError("Erro ao processar dados.");
          setLoading(false);
        }
      },
      (err) => {
        console.error("Erro Firestore:", err);
        setError("Erro na conexão com Firestore.");
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user, empresaId, empresaLoading]);

  const metricasVisuais = useMemo(() => {
    const lista = dados?.listaAgendamentos ?? [];

    // 1. Colunas de faturamento (concluído) dos últimos 7 dias
    const hoje = new Date();
    const colunasSeteDias: ColunaFaturamentoDia[] = [];

    for (let offset = 6; offset >= 0; offset--) {
      const diaRef = new Date(
        hoje.getFullYear(),
        hoje.getMonth(),
        hoje.getDate() - offset
      );
      const chave = chaveCalendarioLocal(diaRef);
      const diaSemanaCurto = diaRef
        .toLocaleDateString("pt-BR", { weekday: "short" })
        .replace(".", "");
      const diaMes = diaRef.toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
      });

      colunasSeteDias.push({
        chaveData: chave,
        rotuloDia: `${diaSemanaCurto} (${diaMes})`,
        dataFormatada: diaRef.toLocaleDateString("pt-BR"),
        valor: 0,
        quantidade: 0,
      });
    }

    const indicePorChave = new Map<string, number>();
    colunasSeteDias.forEach((col, idx) => indicePorChave.set(col.chaveData, idx));

    // 2. Distribuição por status e ranking de serviços
    const contagemStatus = new Map<string, number>();
    const contagemServicos = new Map<
      string,
      { servico: string; total: number; receita: number }
    >();

    for (const item of lista) {
      const statusNormalizado = (item.status || "pendente").toLowerCase().trim();
      contagemStatus.set(
        statusNormalizado,
        (contagemStatus.get(statusNormalizado) ?? 0) + 1
      );

      if (item.data && statusNormalizado !== "cancelado") {
        const dt = converterParaDate(item.data);
        if (dt) {
          const idx = indicePorChave.get(chaveCalendarioLocal(dt));
          if (idx !== undefined) {
            colunasSeteDias[idx].quantidade += 1;
            if (statusNormalizado === "concluido") {
              colunasSeteDias[idx].valor += item.valor;
            }
          }
        }
      }

      if (statusNormalizado !== "cancelado") {
        const nomeServico = (item.servico || "Serviço").trim();
        const atual = contagemServicos.get(nomeServico) ?? {
          servico: nomeServico,
          total: 0,
          receita: 0,
        };
        atual.total += 1;
        if (statusNormalizado === "concluido") {
          atual.receita += item.valor;
        }
        contagemServicos.set(nomeServico, atual);
      }
    }

    const maiorFaturamentoDia = Math.max(
      ...colunasSeteDias.map((c) => c.valor),
      0
    );

    const totalGeralAgendamentos = lista.length;
    const escalasStatus = [
      {
        chave: "concluido",
        label: "Concluídos",
        quantidade: contagemStatus.get("concluido") ?? 0,
        barraClasse: "bg-emerald-500",
      },
      {
        chave: "confirmado",
        label: "Confirmados",
        quantidade: contagemStatus.get("confirmado") ?? 0,
        barraClasse: "bg-sky-500",
      },
      {
        chave: "pendente",
        label: "Pendentes",
        quantidade: contagemStatus.get("pendente") ?? 0,
        barraClasse: "bg-amber-400",
      },
      {
        chave: "cancelado",
        label: "Cancelados",
        quantidade: contagemStatus.get("cancelado") ?? 0,
        barraClasse: "bg-rose-500",
      },
    ];

    const topServicos = Array.from(contagemServicos.values())
      .sort((a, b) => b.total - a.total || b.receita - a.receita)
      .slice(0, 5);

    const maiorContagemServico = Math.max(
      ...topServicos.map((s) => s.total),
      0
    );

    return {
      colunasSeteDias,
      maiorFaturamentoDia,
      totalGeralAgendamentos,
      escalasStatus,
      topServicos,
      maiorContagemServico,
    };
  }, [dados]);

  if (empresaLoading || loading) {
    return <div className="p-8 text-white">Carregando dados...</div>;
  }

  if (error) {
    return <div className="p-8 text-red-500">{error}</div>;
  }

  if (!empresaId) {
    return (
      <div className="p-8 text-amber-300">
        Nenhuma empresa vinculada a este usuário ainda.
      </div>
    );
  }

  if (!dados) {
    return <div className="p-8 text-white">Nenhum dado disponível.</div>;
  }

  const ocupacaoLimitada = Math.max(0, Math.min(100, dados.taxaOcupacao));
  const percentualFeedback = Math.max(
    0,
    Math.min(100, (dados.feedbackMedio / 5) * 100)
  );

  return (
    <div className="p-8 space-y-8 text-white">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Dashboard</h1>

        <div className="flex flex-wrap items-center gap-2 bg-navy-900 px-3.5 py-2 rounded-xl border border-navy-800 hover:border-gold-500 transition">
          <span className="text-xs text-slate-400 truncate max-w-[220px] sm:max-w-[320px]">
            {linkPortalLoja}
          </span>
          <button
            type="button"
            onClick={handleCopiarLinkLoja}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 transition cursor-pointer"
          >
            {linkCopiado ? "Link Copiado ✓" : "Copiar Link"}
          </button>
        </div>
      </div>

      {/* Cards de KPI no topo */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-navy-900 p-6 rounded-xl border border-navy-800 hover:border-gold-500 transition">
          <h3 className="text-slate-400 text-sm">Agendamentos Hoje</h3>
          <p className="text-2xl font-bold">{dados.agendamentosHoje}</p>
        </div>

        <div className="bg-navy-900 p-6 rounded-xl border border-navy-800 hover:border-gold-500 transition">
          <h3 className="text-slate-400 text-sm">Faturamento Diário</h3>
          <p className="text-2xl font-bold">
            {dados.faturamentoDiario.toLocaleString("pt-BR", {
              style: "currency",
              currency: "BRL",
            })}
          </p>
        </div>

        <div className="bg-navy-900 p-6 rounded-xl border border-navy-800 hover:border-gold-500 transition">
          <h3 className="text-slate-400 text-sm">Taxa de Ocupação</h3>
          <p className="text-2xl font-bold">{dados.taxaOcupacao}%</p>
        </div>

        <div className="bg-navy-900 p-6 rounded-xl border border-navy-800 hover:border-gold-500 transition">
          <h3 className="text-slate-400 text-sm">Feedback Médio</h3>
          <p className="text-2xl font-bold">{dados.feedbackMedio}</p>
        </div>
      </div>

      {/* Visualizações em Colunas e Escalas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Colunas: Faturamento dos últimos 7 dias */}
        <div className="lg:col-span-7 bg-navy-900 p-6 rounded-xl border border-navy-800 hover:border-gold-500 transition flex flex-col justify-between">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-6">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Faturamento em Colunas (Últimos 7 Dias)
              </h2>
              <p className="text-xs text-slate-400">
                Receita concluída por dia com escala proporcional ao pico do período
              </p>
            </div>
            <span className="text-xs font-medium text-gold-400">
              Pico: {formatarValor(metricasVisuais.maiorFaturamentoDia)}
            </span>
          </div>

          <div className="flex gap-3">
            {/* Escala vertical de referência (100%, 50%, 0%) */}
            <div className="flex flex-col justify-between h-44 pr-2 text-[11px] text-slate-400 select-none shrink-0">
              <span>{formatarValor(metricasVisuais.maiorFaturamentoDia)}</span>
              <span>
                {formatarValor(metricasVisuais.maiorFaturamentoDia / 2)}
              </span>
              <span>R$ 0,00</span>
            </div>

            {/* Colunas */}
            <div className="grid grid-cols-7 gap-2 sm:gap-3 flex-1 items-end h-44 border-b border-l border-slate-700 px-2 pt-2">
              {metricasVisuais.colunasSeteDias.map((coluna) => {
                const alturaMaxPx = 128;
                const alturaPx =
                  metricasVisuais.maiorFaturamentoDia > 0 && coluna.valor > 0
                    ? Math.max(
                        14,
                        Math.round(
                          (coluna.valor / metricasVisuais.maiorFaturamentoDia) *
                            alturaMaxPx
                        )
                      )
                    : 0;

                return (
                  <div
                    key={coluna.chaveData}
                    className="flex flex-col items-center justify-end h-full group"
                    title={`${coluna.dataFormatada}: ${formatarValor(coluna.valor)} (${coluna.quantidade} agend.)`}
                  >
                    <span className="text-[10px] font-medium text-slate-200 mb-1 truncate max-w-full">
                      {coluna.valor > 0
                        ? `R$${Math.round(coluna.valor)}`
                        : "R$0"}
                    </span>
                    <div
                      className="w-full max-w-[34px] rounded-t-md bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.35)] transition-all duration-300 group-hover:bg-amber-300"
                      style={{ height: `${alturaPx}px` }}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Rótulos do eixo X */}
          <div className="grid grid-cols-7 gap-2 sm:gap-3 pl-16 sm:pl-20 mt-2">
            {metricasVisuais.colunasSeteDias.map((coluna) => (
              <div
                key={`label-${coluna.chaveData}`}
                className="text-center text-[11px] text-slate-400 truncate"
              >
                {coluna.rotuloDia}
              </div>
            ))}
          </div>
        </div>

        {/* Escalas: Ocupação, Avaliação e Status */}
        <div className="lg:col-span-5 bg-navy-900 p-6 rounded-xl border border-navy-800 hover:border-gold-500 transition space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Escalas de Desempenho
            </h2>
            <p className="text-xs text-slate-400">
              Indicadores em régua percentual e distribuição de atendimentos
            </p>
          </div>

          {/* Escala Taxa de Ocupação */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300 font-medium">
                Ocupação da Agenda Hoje
              </span>
              <span className="text-gold-400 font-semibold">
                {ocupacaoLimitada}% / 100%
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-navy-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gold-500 transition-all duration-300"
                style={{ width: `${ocupacaoLimitada}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>0%</span>
              <span>25%</span>
              <span>50%</span>
              <span>75%</span>
              <span>100%</span>
            </div>
          </div>

          {/* Escala Feedback Médio (0 a 5) */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300 font-medium">
                Escala de Avaliação dos Clientes
              </span>
              <span className="text-gold-400 font-semibold">
                {dados.feedbackMedio.toFixed(1)} / 5.0
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-navy-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                style={{ width: `${percentualFeedback}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>0.0</span>
              <span>1.0</span>
              <span>2.0</span>
              <span>3.0</span>
              <span>4.0</span>
              <span>5.0</span>
            </div>
          </div>

          {/* Escalas por Status */}
          <div className="space-y-3 pt-1 border-t border-navy-800">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Status dos Agendamentos ({metricasVisuais.totalGeralAgendamentos})
            </h3>
            {metricasVisuais.escalasStatus.map((item) => {
              const pct =
                metricasVisuais.totalGeralAgendamentos > 0
                  ? Math.round(
                      (item.quantidade /
                        metricasVisuais.totalGeralAgendamentos) *
                        100
                    )
                  : 0;

              return (
                <div key={item.chave} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">{item.label}</span>
                    <span className="text-slate-400">
                      {item.quantidade} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-navy-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${item.barraClasse} transition-all duration-300`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Escala Horizontal: Serviços mais solicitados */}
      <div className="bg-navy-900 p-6 rounded-xl border border-navy-800 hover:border-gold-500 transition space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Escala por Serviço
            </h2>
            <p className="text-xs text-slate-400">
              Volume de atendimentos e receita concluída por serviço
            </p>
          </div>
          <span className="text-xs text-slate-400">
            Top {metricasVisuais.topServicos.length} serviços
          </span>
        </div>

        {metricasVisuais.topServicos.length === 0 ? (
          <p className="text-sm text-slate-400">
            Nenhum serviço registrado para exibir na escala.
          </p>
        ) : (
          <div className="space-y-3.5">
            {metricasVisuais.topServicos.map((serv) => {
              const larguraPct =
                metricasVisuais.maiorContagemServico > 0
                  ? Math.max(
                      8,
                      Math.round(
                        (serv.total / metricasVisuais.maiorContagemServico) *
                          100
                      )
                    )
                  : 0;

              return (
                <div key={serv.servico} className="space-y-1">
                  <div className="flex flex-wrap justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-200">
                      {serv.servico}
                    </span>
                    <span className="text-slate-400">
                      {serv.total}{" "}
                      {serv.total === 1 ? "atendimento" : "atendimentos"} •{" "}
                      <strong className="text-gold-400">
                        {formatarValor(serv.receita)}
                      </strong>
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-navy-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-gold-500 to-amber-300 transition-all duration-300"
                      style={{ width: `${larguraPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* <div className="bg-navy-900 p-6 rounded-xl border border-navy-800 max-w-2xl">
        <h2 className="text-xl font-semibold mb-4">Agendamentos do Dia</h2>
        <ul className="list-disc list-inside">
          {dados.listaAgendamentos.map((ag) => (
            <li key={ag.id} className="mb-2">
              <strong>{ag.cliente}</strong> - {ag.servico} - {formatarData(ag.data)} - {ag.horario} - {formatarValor(ag.valor)}
            </li>
          ))}
        </ul>
      </div> */}
    </div>
  );
}