"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { db } from "../../../firebaseConfig";
import {
  collection,
  addDoc,
  serverTimestamp,
  Timestamp,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { useAuth } from "../context/AuthContext";

export default function CalendarioPage() {
  const router = useRouter();
  const { user, empresaId, empresaLoading } = useAuth();

  const [membros, setMembros] = useState<
    { id: string; nome: string }[]
  >([]);

  const [servicos, setServicos] = useState<
    {
      id: string;
      nome: string;
      preco: number;
      duracao: string;
    }[]
  >([]);

  const [form, setForm] = useState({
    cliente: "",
    whatsapp: "",
    servico: "",
    duracao: "",
    membro: "",
    membroId: "",
    data: "",
    horario: "",
    valor: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (empresaLoading) return;

    if (!user || !empresaId) {
      setMembros([]);
      return;
    }

    async function carregarMembros() {
      try {
        const q = query(
          collection(db, "membros"),
          where("empresaId", "==", empresaId)
        );
        const snapshot = await getDocs(q);

        const lista = snapshot.docs.map((docItem) => ({
          id: docItem.id,
          nome: docItem.data().nome || "",
        }));

        setMembros(lista);
      } catch (err) {
        console.error("Erro ao carregar membros:", err);
      }
    }

    carregarMembros();
  }, [user, empresaId, empresaLoading]);

  useEffect(() => {
    if (empresaLoading) return;

    if (!user || !empresaId) {
      setServicos([]);
      return;
    }

    async function carregarServicos() {
      try {
        const q = query(
          collection(db, "servicos"),
          where("empresaId", "==", empresaId)
        );
        const snapshot = await getDocs(q);

        const lista = snapshot.docs.map((docItem) => ({
          id: docItem.id,
          nome: docItem.data().nome || "",
          preco: docItem.data().preco || 0,
          duracao: docItem.data().duracao || "",
        }));

        setServicos(lista);
      } catch (err) {
        console.error("Erro ao carregar serviços:", err);
      }
    }

    carregarServicos();
  }, [user, empresaId, empresaLoading]);

  async function salvarAgendamento(e: React.FormEvent) {
    e.preventDefault();

    if (!empresaId) {
      setError("Nenhuma empresa vinculada a este usuário para salvar o agendamento.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [ano, mes, dia] = form.data.split("-").map(Number);

      const dataTimestamp = Timestamp.fromDate(
        new Date(ano, mes - 1, dia, 12, 0, 0)
      );

      console.log("Membro:", form.membro);
      console.log("Membro ID:", form.membroId);

      await addDoc(collection(db, "agendamentos"), {
        empresaId,
        cliente: form.cliente,
        whatsapp: form.whatsapp,
        servico: form.servico,
        duracao: form.duracao,
        membro: form.membro,
        membroId: form.membroId,
        data: dataTimestamp,
        horario: form.horario,
        valor: Number(form.valor),
        status: "pendente",
        criadoEm: serverTimestamp(),
      });

      router.push("/agendamentos");
    } catch (err) {
      console.error(err);

      setError("Erro ao salvar o agendamento. Tente novamente.");
      setLoading(false);
    }
  }

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  }

  return (
    <div className="p-8 max-w-md mx-auto bg-navy-900 rounded-xl shadow-lg">
      <h1 className="text-2xl font-bold text-white mb-6">
        Novo Agendamento
      </h1>

      {!empresaLoading && !empresaId && (
        <p className="text-amber-300 text-sm mb-4">
          Nenhuma empresa vinculada a este usuário ainda.
        </p>
      )}

      <form onSubmit={salvarAgendamento} className="space-y-4">
        <input
          name="cliente"
          type="text"
          placeholder="Nome do cliente"
          value={form.cliente}
          onChange={handleChange}
          required
          className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white focus:outline-none focus:ring-2 focus:ring-gold-500"
        />

        <input
          name="whatsapp"
          type="text"
          placeholder="WhatsApp (ex: (11) 99999-9999)"
          value={form.whatsapp}
          onChange={handleChange}
          required
          className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white focus:outline-none focus:ring-2 focus:ring-gold-500"
        />

        <select
          value={form.servico}
          onChange={(e) => {
            const servicoSelecionado = servicos.find(
              (s) => s.nome === e.target.value
            );

            if (!servicoSelecionado) return;

            setForm({
              ...form,
              servico: servicoSelecionado.nome,
              valor: String(servicoSelecionado.preco),
              duracao: servicoSelecionado.duracao,
            });
          }}
          required
          className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white"
        >
          <option value="" className="text-black">
            Selecione um serviço
          </option>

          {servicos.map((servico) => (
            <option
              className="text-black"
              key={servico.id}
              value={servico.nome}
            >
              {servico.nome}
            </option>
          ))}
        </select>

        <select
          value={form.membroId}
          onChange={(e) => {
            const membroSelecionado = membros.find(
              (m) => m.id === e.target.value
            );

            if (!membroSelecionado) return;

            setForm({
              ...form,
              membroId: membroSelecionado.id,
              membro: membroSelecionado.nome,
            });
          }}
          required
          className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white"
        >
          <option value="" className="text-black">
            Selecione um membro
          </option>

          {membros.map((membro) => (
            <option
              className="text-black"
              key={membro.id}
              value={membro.id}
            >
              {membro.nome}
            </option>
          ))}
        </select>

        <input
          name="data"
          type="date"
          value={form.data}
          onChange={handleChange}
          required
          className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white focus:outline-none focus:ring-2 focus:ring-gold-500"
        />

        <input
          name="valor"
          type="number"
          placeholder="Valor"
          value={form.valor}
          onChange={handleChange}
          required
          min="0"
          step="0.01"
          className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white focus:outline-none focus:ring-2 focus:ring-gold-500"
        />

        <input
          name="horario"
          type="time"
          value={form.horario}
          onChange={handleChange}
          required
          className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white focus:outline-none focus:ring-2 focus:ring-gold-500"
        />

        {error && <p className="text-red-500">{error}</p>}

        <button
          type="submit"
          disabled={loading || empresaLoading || !empresaId}
          className="bg-gold-500 w-full py-2 rounded font-semibold text-navy-900 hover:bg-gold-600 transition disabled:opacity-70"
        >
          {loading ? "Salvando..." : "Salvar Agendamento"}
        </button>
      </form>
    </div>
  );
}