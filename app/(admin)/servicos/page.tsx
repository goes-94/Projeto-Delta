"use client";

import { useEffect, useState } from "react";
import {
  collection,
  onSnapshot,
  addDoc,
  query,
  where,
} from "firebase/firestore";
import { db } from "../../../firebaseConfig";
import { useAuth } from "../context/AuthContext";
import { Plus, MoreHorizontal, Clock, X } from "lucide-react";

interface Servico {
  id: string;
  empresaId?: string;
  nome: string;
  categoria: string;
  duracao: string; // exemplo: "30 min"
  preco: number; // valor numérico para facilitar cálculos, ex: 60.0
}

export default function ServicosPage() {
  const { user, empresaId, empresaLoading } = useAuth();

  const [servicos, setServicos] = useState<Servico[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [novoServico, setNovoServico] = useState({
    nome: "",
    categoria: "",
    duracao: "",
    preco: "",
  });

  useEffect(() => {
    if (empresaLoading) return;

    if (!user || !empresaId) {
      setServicos([]);
      setCarregando(false);
      return;
    }

    setCarregando(true);
    const q = query(
      collection(db, "servicos"),
      where("empresaId", "==", empresaId)
    );

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const lista: Servico[] = snapshot.docs.map((docItem) => {
          const data = docItem.data();
          return {
            id: docItem.id,
            empresaId: data.empresaId,
            nome: data.nome || "",
            categoria: data.categoria || "",
            duracao: data.duracao || "",
            preco: typeof data.preco === "number" ? data.preco : Number(data.preco || 0),
          };
        });
        setServicos(lista);
        setCarregando(false);
      },
      (error) => {
        console.error("Erro ao carregar serviços da empresa:", error);
        setCarregando(false);
      }
    );

    return () => unsub();
  }, [user, empresaId, empresaLoading]);

  async function salvarServico(e: React.FormEvent) {
    e.preventDefault();

    if (!empresaId) {
      alert("Nenhuma empresa vinculada a este usuário para salvar o serviço.");
      return;
    }

    if (
      !novoServico.nome ||
      !novoServico.categoria ||
      !novoServico.duracao ||
      !novoServico.preco
    ) {
      return;
    }

    try {
      const precoNumero = parseFloat(novoServico.preco.replace(",", "."));
      if (isNaN(precoNumero)) {
        alert("Informe um preço válido.");
        return;
      }

      await addDoc(collection(db, "servicos"), {
        empresaId,
        nome: novoServico.nome,
        categoria: novoServico.categoria,
        duracao: novoServico.duracao,
        preco: precoNumero,
      });

      setModalAberto(false);
      setNovoServico({ nome: "", categoria: "", duracao: "", preco: "" });
    } catch (error) {
      console.error("Erro ao salvar serviço:", error);
      alert("Erro ao salvar serviço.");
    }
  }

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) {
    setNovoServico({ ...novoServico, [e.target.name]: e.target.value });
  }

  function formatarPreco(valor: number) {
    return valor.toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">Serviços</h1>
          <p className="text-slate-400">
            Gerencie seu catálogo de serviços e preços
          </p>
        </div>
        <button
          onClick={() => setModalAberto(true)}
          disabled={empresaLoading || !empresaId}
          className="bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-navy-900 px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-all"
        >
          <Plus size={20} />
          Adicionar Serviço
        </button>
      </div>

      {!empresaLoading && !empresaId && (
        <div className="bg-amber-950/40 border border-amber-700/50 text-amber-300 p-4 rounded-xl text-sm">
          Nenhuma empresa vinculada a este usuário ainda.
        </div>
      )}

      {/* Tabela de Serviços */}
      <div className="bg-navy-900 border border-navy-800 rounded-xl overflow-hidden">
        {empresaLoading || carregando ? (
          <div className="p-8 text-center text-slate-400">
            Carregando serviços...
          </div>
        ) : servicos.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            Nenhum serviço cadastrado para esta empresa ainda.
          </div>
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-navy-800 text-slate-400 text-sm">
                <th className="p-4 font-medium">Nome do Serviço</th>
                <th className="p-4 font-medium">Categoria</th>
                <th className="p-4 font-medium">Duração</th>
                <th className="p-4 font-medium">Preço</th>
                <th className="p-4 text-right font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-800">
              {servicos.map((servico) => (
                <tr
                  key={servico.id}
                  className="hover:bg-navy-800/50 transition-colors"
                >
                  <td className="p-4 font-medium text-white">
                    {servico.nome}
                  </td>
                  <td className="p-4 text-slate-400">{servico.categoria}</td>
                  <td className="p-4 text-slate-400 flex items-center gap-1">
                    <Clock size={14} /> {servico.duracao}
                  </td>
                  <td className="p-4 text-gold-500 font-semibold">
                    {formatarPreco(servico.preco)}
                  </td>
                  <td className="p-4 text-right">
                    <button className="text-slate-500 hover:text-white">
                      <MoreHorizontal size={20} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal para adicionar serviço */}
      {modalAberto && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50">
          <div className="bg-navy-900 p-6 rounded-lg w-full max-w-md relative">
            <button
              onClick={() => setModalAberto(false)}
              className="absolute top-3 right-3 p-1 text-slate-400 hover:text-white"
            >
              <X size={24} />
            </button>

            <h2 className="text-xl font-semibold mb-4 text-white">
              Adicionar Serviço
            </h2>

            <form onSubmit={salvarServico} className="space-y-4">
              <input
                type="text"
                name="nome"
                placeholder="Nome do serviço"
                value={novoServico.nome}
                onChange={handleChange}
                required
                className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white"
              />
              <input
                type="text"
                name="categoria"
                placeholder="Categoria"
                value={novoServico.categoria}
                onChange={handleChange}
                required
                className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white"
              />
              <input
                type="text"
                name="duracao"
                placeholder="Duração (ex: 30 min)"
                value={novoServico.duracao}
                onChange={handleChange}
                required
                className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white"
              />
              <input
                type="text"
                name="preco"
                placeholder="Preço (ex: 60,00)"
                value={novoServico.preco}
                onChange={handleChange}
                required
                className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white"
              />

              <button
                type="submit"
                disabled={!empresaId}
                className="bg-gold-500 disabled:opacity-50 w-full py-2 rounded font-semibold text-navy-900 hover:bg-gold-600 transition"
              >
                Salvar Serviço
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}