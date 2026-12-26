"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { db } from "../../../firebaseConfig";
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  doc,
  serverTimestamp,
  Timestamp,
  query,
  where,
} from "firebase/firestore";
import {
  Calendar,
  User,
  Scissors,
  CheckCircle2,
  Building2,
  Star,
  Clock,
} from "lucide-react";

interface EmpresaOpcao {
  id: string;
  nome: string;
}

interface ServicoItem {
  id: string;
  nome: string;
  preco?: number;
  duracao?: string;
}

interface MembroItem {
  id: string;
  nome: string;
  especialidade?: string;
  cargo?: string;
  fotoUrl?: string;
  foto?: string;
  avatarUrl?: string;
  avaliacaoMedia?: number;
  rating?: number;
  nota?: number;
  totalAvaliacoes?: number;
  avaliacoesCount?: number;
}

function obterFotoMembro(membro: MembroItem): string {
  return (membro.fotoUrl || membro.foto || membro.avatarUrl || "").trim();
}

function obterAvaliacaoMembro(membro: MembroItem): {
  media: number | null;
  total: number;
} {
  const bruto = membro.avaliacaoMedia ?? membro.rating ?? membro.nota;
  const media =
    typeof bruto === "number" && !Number.isNaN(bruto) && bruto > 0
      ? Math.min(5, Math.max(0, bruto))
      : null;
  const total = Number(membro.totalAvaliacoes ?? membro.avaliacoesCount ?? 0) || 0;
  return { media, total };
}

function iniciaisNome(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "P";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

function AvatarProfissional({
  membro,
  tamanho = "md",
}: {
  membro: MembroItem;
  tamanho?: "sm" | "md";
}) {
  const [erroImg, setErroImg] = useState(false);
  const url = obterFotoMembro(membro);
  const classesTamanho =
    tamanho === "sm" ? "w-10 h-10 text-xs" : "w-14 h-14 text-sm";

  if (url && !erroImg) {
    return (
      <img
        src={url}
        alt={membro.nome}
        onError={() => setErroImg(true)}
        className={`${classesTamanho} rounded-full object-cover border border-gold-500/40 shrink-0 bg-navy-900`}
      />
    );
  }

  return (
    <div
      className={`${classesTamanho} rounded-full bg-navy-900 border border-gold-500/40 text-gold-400 font-bold flex items-center justify-center shrink-0`}
      aria-label={membro.nome}
    >
      {iniciaisNome(membro.nome)}
    </div>
  );
}

function SeloAvaliacao({ membro }: { membro: MembroItem }) {
  const { media, total } = obterAvaliacaoMembro(membro);

  if (media === null) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 bg-navy-900/80 border border-navy-700 px-2 py-0.5 rounded-full">
        <Star size={11} className="text-slate-500" />
        Novo
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-gold-400 bg-gold-500/10 border border-gold-500/30 px-2 py-0.5 rounded-full">
      <Star size={12} className="fill-gold-400 text-gold-400" />
      {media.toFixed(1)}
      {total > 0 && (
        <span className="text-slate-400 font-normal">({total})</span>
      )}
    </span>
  );
}

function PortalConteudo() {
  const searchParams = useSearchParams();
  const empresaParam =
    searchParams.get("empresaId") || searchParams.get("empresa") || "";

  const [etapa, setEtapa] = useState(1);

  const [empresas, setEmpresas] = useState<EmpresaOpcao[]>([]);
  const [empresaId, setEmpresaId] = useState<string>(empresaParam);
  const [nomeEmpresa, setNomeEmpresa] = useState<string>("TECH LION");

  const [servicos, setServicos] = useState<ServicoItem[]>([]);
  const [membros, setMembros] = useState<MembroItem[]>([]);
  const [horariosOcupados, setHorariosOcupados] = useState<string[]>([]);

  const [cliente, setCliente] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [servicoSelecionado, setServicoSelecionado] = useState<ServicoItem | null>(
    null
  );
  const [membroSelecionado, setMembroSelecionado] = useState<MembroItem | null>(
    null
  );
  const [dataEscolhida, setDataEscolhida] = useState("");
  const [horarioEscolhido, setHorarioEscolhido] = useState("");

  const [loading, setLoading] = useState(false);
  const [carregandoCatalogo, setCarregandoCatalogo] = useState(false);
  const [feedbackErro, setFeedbackErro] = useState("");

  const HORARIOS_DISPONIVEIS = [
    "08:00",
    "09:00",
    "10:00",
    "11:00",
    "13:00",
    "14:00",
    "15:00",
    "16:00",
    "17:00",
    "18:00",
    "19:00",
  ];

  useEffect(() => {
    if (empresaParam) {
      setEmpresaId(empresaParam);
    }
  }, [empresaParam]);

  useEffect(() => {
    let ativo = true;

    async function carregarEmpresas() {
      try {
        const snap = await getDocs(collection(db, "empresas"));
        if (!ativo) return;

        const lista: EmpresaOpcao[] = snap.docs.map((docItem) => ({
          id: docItem.id,
          nome: docItem.data().nome || docItem.id,
        }));
        setEmpresas(lista);

        if (empresaParam) {
          const encontrada = lista.find((e) => e.id === empresaParam);
          if (encontrada) setNomeEmpresa(encontrada.nome);
        } else if (lista.length > 0) {
          setEmpresaId((atual) => atual || lista[0].id);
        }
      } catch (error) {
        console.error("Erro ao carregar empresas:", error);
      }
    }

    carregarEmpresas();
    return () => {
      ativo = false;
    };
  }, [empresaParam]);

  useEffect(() => {
    if (!empresaId) {
      setNomeEmpresa("TECH LION");
      return;
    }
    const encontrada = empresas.find((e) => e.id === empresaId);
    setNomeEmpresa(encontrada?.nome || empresaId);
  }, [empresaId, empresas]);

  useEffect(() => {
    let ativo = true;

    async function carregarDadosDaEmpresa() {
      if (!empresaId) {
        setServicos([]);
        setMembros([]);
        return;
      }

      setCarregandoCatalogo(true);
      setServicoSelecionado(null);
      setMembroSelecionado(null);
      setHorarioEscolhido("");

      try {
        const [servicosSnap, membrosSnap] = await Promise.all([
          getDocs(
            query(collection(db, "servicos"), where("empresaId", "==", empresaId))
          ),
          getDocs(
            query(collection(db, "membros"), where("empresaId", "==", empresaId))
          ),
        ]);

        if (!ativo) return;

        setServicos(
          servicosSnap.docs.map((docItem) => {
            const d = docItem.data();
            return {
              id: docItem.id,
              nome: d.nome || "Serviço",
              preco: typeof d.preco === "number" ? d.preco : Number(d.preco || 0),
              duracao: d.duracao || "30 min",
            };
          })
        );

        setMembros(
          membrosSnap.docs.map((docItem) => {
            const d = docItem.data();
            return {
              id: docItem.id,
              nome: d.nome || "Profissional",
              especialidade: d.especialidade,
              cargo: d.cargo,
              fotoUrl: d.fotoUrl,
              foto: d.foto,
              avatarUrl: d.avatarUrl,
              avaliacaoMedia: d.avaliacaoMedia,
              rating: d.rating,
              nota: d.nota,
              totalAvaliacoes: d.totalAvaliacoes,
              avaliacoesCount: d.avaliacoesCount,
            };
          })
        );
      } catch (error) {
        console.error("Erro ao carregar dados da empresa:", error);
      } finally {
        if (ativo) setCarregandoCatalogo(false);
      }
    }

    carregarDadosDaEmpresa();
    return () => {
      ativo = false;
    };
  }, [empresaId]);

  useEffect(() => {
    let ativo = true;

    async function verificarHorariosOcupados() {
      if (!empresaId || !membroSelecionado || !dataEscolhida) {
        setHorariosOcupados([]);
        return;
      }

      try {
        const q = query(
          collection(db, "agendamentos"),
          where("empresaId", "==", empresaId),
          where("membroId", "==", membroSelecionado.id)
        );

        const snapshot = await getDocs(q);
        if (!ativo) return;

        const ocupados: string[] = [];

        snapshot.forEach((docItem) => {
          const dados = docItem.data();
          if (dados.status !== "cancelado" && dados.data && dados.horario) {
            const dataObj = dados.data.toDate
              ? dados.data.toDate()
              : new Date(dados.data);
            const ano = dataObj.getFullYear();
            const mes = String(dataObj.getMonth() + 1).padStart(2, "0");
            const dia = String(dataObj.getDate()).padStart(2, "0");
            const dataFormatada = `${ano}-${mes}-${dia}`;

            if (dataFormatada === dataEscolhida) {
              ocupados.push(dados.horario);
            }
          }
        });

        setHorariosOcupados(ocupados);
      } catch (error) {
        console.error("Erro ao buscar horários ocupados:", error);
      }
    }

    verificarHorariosOcupados();
    return () => {
      ativo = false;
    };
  }, [empresaId, membroSelecionado, dataEscolhida]);

  async function confirmarAgendamento(e: React.FormEvent) {
    e.preventDefault();
    setFeedbackErro("");

    if (!empresaId) {
      setFeedbackErro("Selecione uma barbearia ou unidade válida antes de agendar.");
      return;
    }
    if (!horarioEscolhido || !dataEscolhida || !membroSelecionado || !servicoSelecionado) {
      return;
    }

    setLoading(true);

    try {
      const [ano, mes, dia] = dataEscolhida.split("-").map(Number);
      const dataTimestamp = Timestamp.fromDate(
        new Date(ano, mes - 1, dia, 12, 0, 0)
      );
      const dataFormatadaStr = `${String(dia).padStart(2, "0")}/${String(
        mes
      ).padStart(2, "0")}/${ano}`;

      if (horariosOcupados.includes(horarioEscolhido)) {
        setFeedbackErro(
          "Este horário acabou de ser reservado! Por favor, escolha outro."
        );
        setHorarioEscolhido("");
        setLoading(false);
        return;
      }

      const valorServico = Number(servicoSelecionado.preco || 0);

      await addDoc(collection(db, "agendamentos"), {
        empresaId,
        cliente,
        whatsapp,
        email,
        servico: servicoSelecionado.nome,
        duracao: servicoSelecionado.duracao || "30 min",
        membro: membroSelecionado.nome,
        membroId: membroSelecionado.id,
        data: dataTimestamp,
        horario: horarioEscolhido,
        valor: valorServico,
        status: "pendente",
        criadoEm: serverTimestamp(),
      });

      const clientesRef = collection(db, "clientes");
      const qCliente = query(
        clientesRef,
        where("empresaId", "==", empresaId),
        where("whatsapp", "==", whatsapp)
      );
      const clienteSnapshot = await getDocs(qCliente);

      const novoServicoHistorico = {
        servico: servicoSelecionado.nome,
        data: dataFormatadaStr,
        valor: valorServico,
      };

      if (!clienteSnapshot.empty) {
        const clienteDoc = clienteSnapshot.docs[0];
        const dadosExistentes = clienteDoc.data();
        const historicoAtual = dadosExistentes.historicoServicos || [];

        await updateDoc(doc(db, "clientes", clienteDoc.id), {
          empresaId,
          nome: cliente,
          email: email || dadosExistentes.email,
          historicoServicos: [...historicoAtual, novoServicoHistorico],
        });
      } else {
        await addDoc(clientesRef, {
          empresaId,
          nome: cliente,
          whatsapp,
          email,
          historicoServicos: [novoServicoHistorico],
          criadoEm: serverTimestamp(),
        });
      }

      setEtapa(4);
    } catch (error) {
      console.error("Erro ao salvar agendamento e cliente:", error);
      setFeedbackErro("Erro ao concluir agendamento. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0f1e] text-white flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-xl bg-navy-900 border border-navy-800 rounded-2xl p-6 shadow-2xl">
        {/* Cabeçalho + stepper */}
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold text-gold-500 uppercase">
            {nomeEmpresa}
          </h1>
          <p className="text-slate-400 text-sm">Agende seu horário online</p>

          {etapa < 4 && (
            <div className="flex items-center justify-center gap-2 mt-4 text-xs">
              {[
                { num: 1, label: "Dados" },
                { num: 2, label: "Serviço & Barbeiro" },
                { num: 3, label: "Data & Hora" },
              ].map((passo) => (
                <span
                  key={passo.num}
                  className={`px-2.5 py-1 rounded-full border ${
                    etapa === passo.num
                      ? "bg-gold-500 text-navy-900 border-gold-500 font-bold"
                      : etapa > passo.num
                      ? "bg-navy-800 text-emerald-400 border-emerald-500/40"
                      : "bg-navy-950 text-slate-500 border-navy-800"
                  }`}
                >
                  {passo.num}. {passo.label}
                </span>
              ))}
            </div>
          )}
        </div>

        {feedbackErro && (
          <div className="mb-4 p-3 rounded-lg bg-red-950/60 border border-red-800 text-red-200 text-xs">
            {feedbackErro}
          </div>
        )}

        {/* ETAPA 1 */}
        {etapa === 1 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFeedbackErro("");
              if (!empresaId) {
                setFeedbackErro("Selecione uma empresa para continuar.");
                return;
              }
              setEtapa(2);
            }}
            className="space-y-4"
          >
            <h2 className="text-lg font-semibold text-gold-400 flex items-center gap-2">
              <User size={18} /> Seus Dados
            </h2>

            {!empresaParam && empresas.length > 0 && (
              <div>
                <label className="text-xs text-slate-400 flex items-center gap-1">
                  <Building2 size={13} /> Barbearia / Unidade
                </label>
                <select
                  required
                  value={empresaId}
                  onChange={(e) => setEmpresaId(e.target.value)}
                  className="w-full mt-1 p-3 rounded-lg bg-navy-800 border border-navy-700 text-white focus:ring-2 focus:ring-gold-500 outline-none text-sm"
                >
                  <option value="" disabled className="text-black">
                    Selecione a barbearia ou loja...
                  </option>
                  {empresas.map((emp) => (
                    <option key={emp.id} value={emp.id} className="text-black">
                      {emp.nome}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="text-xs text-slate-400">Nome Completo</label>
              <input
                type="text"
                required
                placeholder="Ex: João Silva"
                value={cliente}
                onChange={(e) => setCliente(e.target.value)}
                className="w-full mt-1 p-3 rounded-lg bg-navy-800 border border-navy-700 text-white focus:ring-2 focus:ring-gold-500 outline-none text-sm"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400">WhatsApp (com DDD)</label>
              <input
                type="text"
                required
                placeholder="Ex: 11999999999"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="w-full mt-1 p-3 rounded-lg bg-navy-800 border border-navy-700 text-white focus:ring-2 focus:ring-gold-500 outline-none text-sm"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400">E-mail</label>
              <input
                type="email"
                required
                placeholder="Ex: joao@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full mt-1 p-3 rounded-lg bg-navy-800 border border-navy-700 text-white focus:ring-2 focus:ring-gold-500 outline-none text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={!empresaId}
              className="w-full py-3 mt-4 bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-navy-900 font-bold rounded-lg transition"
            >
              Continuar
            </button>
          </form>
        )}

        {/* ETAPA 2: Cards de Serviço + Cards de Profissional com Foto e Estrelas */}
        {etapa === 2 && (
          <div className="space-y-5">
            <h2 className="text-lg font-semibold text-gold-400 flex items-center gap-2">
              <Scissors size={18} /> Escolha o Serviço & Profissional
            </h2>

            {carregandoCatalogo ? (
              <p className="text-sm text-slate-400 text-center py-6">
                Carregando serviços e profissionais da unidade...
              </p>
            ) : (
              <>
                <div className="space-y-2">
                  <label className="text-xs text-slate-400 block">
                    Serviço Desejado
                  </label>
                  {servicos.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Nenhum serviço cadastrado para esta unidade.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {servicos.map((s) => {
                        const selecionado = servicoSelecionado?.id === s.id;
                        return (
                          <button
                            type="button"
                            key={s.id}
                            onClick={() => setServicoSelecionado(s)}
                            className={`text-left p-3 rounded-xl border transition ${
                              selecionado
                                ? "bg-gold-500/15 border-gold-500 ring-1 ring-gold-500"
                                : "bg-navy-800/70 border-navy-700 hover:border-slate-500"
                            }`}
                          >
                            <p className="font-semibold text-sm text-white">
                              {s.nome}
                            </p>
                            <div className="flex items-center justify-between mt-1.5 text-xs">
                              <span className="text-gold-400 font-semibold">
                                R$ {Number(s.preco || 0).toFixed(2).replace(".", ",")}
                              </span>
                              <span className="inline-flex items-center gap-1 text-slate-400">
                                <Clock size={12} />
                                {s.duracao || "30 min"}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-xs text-slate-400 block">
                    Profissional (Barbeiro)
                  </label>
                  {membros.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Nenhum profissional cadastrado para esta unidade.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {membros.map((m) => {
                        const selecionado = membroSelecionado?.id === m.id;
                        return (
                          <button
                            type="button"
                            key={m.id}
                            onClick={() => {
                              setMembroSelecionado(m);
                              setHorarioEscolhido("");
                            }}
                            className={`flex items-center gap-3 text-left p-3 rounded-xl border transition ${
                              selecionado
                                ? "bg-gold-500/15 border-gold-500 ring-1 ring-gold-500"
                                : "bg-navy-800/70 border-navy-700 hover:border-slate-500"
                            }`}
                          >
                            <AvatarProfissional membro={m} />
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-sm text-white truncate">
                                {m.nome}
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">
                                {m.especialidade || m.cargo || "Barbeiro"}
                              </p>
                              <div className="mt-1.5">
                                <SeloAvaliacao membro={m} />
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEtapa(1)}
                className="w-1/3 py-3 bg-navy-800 hover:bg-navy-700 text-slate-300 rounded-lg font-medium text-sm"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={!servicoSelecionado || !membroSelecionado}
                onClick={() => setEtapa(3)}
                className="w-2/3 py-3 bg-gold-500 hover:bg-gold-600 text-navy-900 font-bold rounded-lg transition disabled:opacity-50 text-sm"
              >
                Escolher Data
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 3: Resumo do profissional escolhido + Data e Horário */}
        {etapa === 3 && (
          <form onSubmit={confirmarAgendamento} className="space-y-4">
            <h2 className="text-lg font-semibold text-gold-400 flex items-center gap-2">
              <Calendar size={18} /> Data & Horário
            </h2>

            {membroSelecionado && servicoSelecionado && (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-navy-800/80 border border-navy-700">
                <AvatarProfissional membro={membroSelecionado} tamanho="sm" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-white truncate">
                      {membroSelecionado.nome}
                    </span>
                    <SeloAvaliacao membro={membroSelecionado} />
                  </div>
                  <p className="text-xs text-slate-400 truncate">
                    {servicoSelecionado.nome} ·{" "}
                    <span className="text-gold-400">
                      R$ {Number(servicoSelecionado.preco || 0).toFixed(2).replace(".", ",")}
                    </span>
                  </p>
                </div>
              </div>
            )}

            <div>
              <label className="text-xs text-slate-400">
                Data do Atendimento
              </label>
              <input
                type="date"
                required
                value={dataEscolhida}
                onChange={(e) => {
                  setDataEscolhida(e.target.value);
                  setHorarioEscolhido("");
                }}
                className="w-full mt-1 p-3 rounded-lg bg-navy-800 border border-navy-700 text-white outline-none text-sm"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 mb-1 block">
                Horários Disponíveis{" "}
                {membroSelecionado && (
                  <span className="text-gold-400">
                    para {membroSelecionado.nome}
                  </span>
                )}
              </label>

              {!dataEscolhida ? (
                <p className="text-xs text-slate-500 italic py-2">
                  Selecione uma data primeiro para ver os horários livres.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {HORARIOS_DISPONIVEIS.map((hora) => {
                    const ocupado = horariosOcupados.includes(hora);

                    return (
                      <button
                        type="button"
                        key={hora}
                        disabled={ocupado}
                        onClick={() => setHorarioEscolhido(hora)}
                        className={`p-2 rounded-lg text-sm border font-mono transition ${
                          ocupado
                            ? "bg-red-950/40 border-red-900/50 text-red-400/50 line-through cursor-not-allowed"
                            : horarioEscolhido === hora
                            ? "bg-gold-500 text-navy-900 border-gold-500 font-bold"
                            : "bg-navy-800 border-navy-700 text-slate-300 hover:border-gold-500/50"
                        }`}
                      >
                        {hora} {ocupado && "(Ocupado)"}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEtapa(2)}
                className="w-1/3 py-3 bg-navy-800 hover:bg-navy-700 text-slate-300 rounded-lg font-medium text-sm"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={loading || !dataEscolhida || !horarioEscolhido}
                className="w-2/3 py-3 bg-gold-500 hover:bg-gold-600 text-navy-900 font-bold rounded-lg transition disabled:opacity-50 text-sm"
              >
                {loading ? "Agendando..." : "Confirmar Agendamento"}
              </button>
            </div>
          </form>
        )}

        {/* ETAPA 4: Sucesso */}
        {etapa === 4 && (
          <div className="text-center space-y-4 py-6">
            <CheckCircle2 size={56} className="text-green-500 mx-auto" />
            <h2 className="text-xl font-bold text-white">
              Agendamento Realizado!
            </h2>
            <p className="text-slate-400 text-sm">
              Tudo pronto,{" "}
              <span className="text-gold-400 font-semibold">{cliente}</span>!
              Seu horário em{" "}
              <span className="text-white font-semibold">{nomeEmpresa}</span>{" "}
              com{" "}
              <span className="text-white font-semibold">
                {membroSelecionado?.nome}
              </span>{" "}
              foi registrado com sucesso.
            </p>
            <button
              type="button"
              onClick={() => {
                setEtapa(1);
                setCliente("");
                setWhatsapp("");
                setEmail("");
                setServicoSelecionado(null);
                setMembroSelecionado(null);
                setDataEscolhida("");
                setHorarioEscolhido("");
                setHorariosOcupados([]);
                setFeedbackErro("");
              }}
              className="w-full py-3 bg-gold-500 hover:bg-gold-600 text-navy-900 font-bold rounded-lg transition"
            >
              Fazer Novo Agendamento
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PortalAgendamentoPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0a0f1e] text-slate-400 flex items-center justify-center p-4">
          Carregando portal...
        </div>
      }
    >
      <PortalConteudo />
    </Suspense>
  );
}