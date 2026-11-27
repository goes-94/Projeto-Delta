"use client";

import { useEffect, useState } from "react";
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

export default function DashboardPage() {
  const { user, empresaId, empresaLoading } = useAuth();

  const [dados, setDados] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div className="p-8 space-y-8 text-white">
      <h1 className="text-3xl font-bold">Dashboard</h1>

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