"use client";

import { useEffect, useState } from "react";
import {
  collection,
  onSnapshot,
  addDoc,
  deleteDoc,
  updateDoc,
  doc,
  query,
  getDocs,
  where,
} from "firebase/firestore";
import { db } from "../../../firebaseConfig";
import { useAuth } from "../context/AuthContext";
import {
  UserPlus,
  MoreVertical,
  Mail,
  Phone,
  Clock,
  Camera,
  Upload,
} from "lucide-react";

interface Membro {
  id: string;
  empresaId?: string;
  nome: string;
  cargo: string;
  status: string;
  email: string;
  telefone: string;
  horarios: string[];
  membroId: string;
  percentualComissao: number;
  fotoUrl?: string;
  foto?: string;
  avatarUrl?: string;
  avaliacaoMedia?: number;
  totalAvaliacoes?: number;
}

function obterFoto(membro: Partial<Membro>): string {
  return (membro.fotoUrl || membro.foto || membro.avatarUrl || "").trim();
}

function iniciais(nome: string): string {
  return (
    nome
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0])
      .join("")
      .toUpperCase() || "MB"
  );
}

function AvatarMembro({
  nome,
  fotoUrl,
  tamanho = "md",
}: {
  nome: string;
  fotoUrl?: string;
  tamanho?: "sm" | "md";
}) {
  const [erro, setErro] = useState(false);
  const url = (fotoUrl || "").trim();
  const dims = tamanho === "sm" ? "w-10 h-10 text-xs" : "w-12 h-12 text-sm";

  useEffect(() => {
    setErro(false);
  }, [url]);

  if (url && !erro) {
    return (
      <img
        src={url}
        alt={nome}
        onError={() => setErro(true)}
        className={`${dims} rounded-full object-cover border border-gold-500/40 bg-navy-800 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${dims} bg-navy-800 rounded-full flex items-center justify-center text-gold-500 font-bold border border-navy-700 shrink-0`}
    >
      {iniciais(nome)}
    </div>
  );
}

async function comprimirImagemParaDataUrl(
  file: File,
  maxSize = 400
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Falha ao ler imagem"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Imagem inválida"));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas indisponível"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.78);

        if (dataUrl.length > 700_000) {
          reject(
            new Error("A imagem ficou grande demais. Use uma URL ou foto menor.")
          );
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export default function EquipePage() {
  const { user, empresaId, empresaLoading } = useAuth();

  const [membros, setMembros] = useState<Membro[]>([]);
  const [agendamentosHoje, setAgendamentosHoje] = useState<any[]>([]);
  const [modalAberto, setModalAberto] = useState(false);

  const [novoMembro, setNovoMembro] = useState<Omit<Membro, "id">>({
    nome: "",
    cargo: "",
    status: "Disponível",
    email: "",
    telefone: "",
    horarios: [],
    membroId: "",
    percentualComissao: 0,
    fotoUrl: "",
  });

  const [agora, setAgora] = useState(new Date());

  useEffect(() => {
    const intervalo = setInterval(() => {
      setAgora(new Date());
    }, 60000);

    return () => clearInterval(intervalo);
  }, []);

  const [menuAberto, setMenuAberto] = useState<string | null>(null);
  const [membroSelecionado, setMembroSelecionado] = useState<Membro | null>(
    null
  );
  const [modalComissaoAberto, setModalComissaoAberto] = useState(false);
  const [modalDesempenhoAberto, setModalDesempenhoAberto] = useState(false);

  const [modalFotoAberto, setModalFotoAberto] = useState(false);
  const [fotoEditUrl, setFotoEditUrl] = useState("");
  const [salvandoFoto, setSalvandoFoto] = useState(false);

  const [modalHorariosAberto, setModalHorariosAberto] = useState(false);
  const [horariosOcupadosMembro, setHorariosOcupadosMembro] = useState<any[]>([]);
  const [dataConsultaAgenda, setDataConsultaAgenda] = useState(
    new Date().toISOString().split("T")[0]
  );

  const [novaComissaoValor, setNovaComissaoValor] = useState<number>(0);
  const [atendimentosConcluidos, setAtendimentosConcluidos] = useState<any[]>([]);
  const [carregandoDesempenho, setCarregandoDesempenho] = useState(false);

  useEffect(() => {
    if (empresaLoading) return;

    if (!user || !empresaId) {
      setMembros([]);
      return;
    }

    const qMembros = query(
      collection(db, "membros"),
      where("empresaId", "==", empresaId)
    );

    const unsubscribe = onSnapshot(
      qMembros,
      (snapshot) => {
        const lista: Membro[] = snapshot.docs.map((docItem) => {
          const d = docItem.data();
          return {
            id: docItem.id,
            empresaId: d.empresaId,
            nome: d.nome || "",
            cargo: d.cargo || "",
            status: d.status || "Disponível",
            email: d.email || "",
            telefone: d.telefone || "",
            horarios: d.horarios || [],
            membroId: d.membroId || "",
            percentualComissao: d.percentualComissao || 0,
            fotoUrl: d.fotoUrl || "",
            foto: d.foto || "",
            avatarUrl: d.avatarUrl || "",
            avaliacaoMedia: d.avaliacaoMedia,
            totalAvaliacoes: d.totalAvaliacoes,
          };
        });
        setMembros(lista);
      },
      (error) => {
        console.error("Erro ao carregar membros da empresa:", error);
      }
    );

    return () => unsubscribe();
  }, [user, empresaId, empresaLoading]);

  useEffect(() => {
    if (empresaLoading) return;

    if (!user || !empresaId) {
      setAgendamentosHoje([]);
      return;
    }

    const qAgendamentos = query(
      collection(db, "agendamentos"),
      where("empresaId", "==", empresaId)
    );

    const unsubscribe = onSnapshot(
      qAgendamentos,
      (snapshot) => {
        const hoje = new Date().toLocaleDateString("pt-BR");

        const lista = snapshot.docs
          .map((docItem) => ({
            id: docItem.id,
            ...docItem.data(),
          }))
          .filter((agendamento: any) => {
            if (!agendamento.data) return false;
            const dataObj = agendamento.data.toDate
              ? agendamento.data.toDate()
              : new Date(agendamento.data);
            return dataObj.toLocaleDateString("pt-BR") === hoje;
          });

        setAgendamentosHoje(lista);
      },
      (error) => {
        console.error("Erro ao carregar agendamentos de hoje:", error);
      }
    );

    return () => unsubscribe();
  }, [user, empresaId, empresaLoading]);

  function obterStatusMembro(membro: Membro) {
    if (membro.status === "Ausente") return "Ausente";

    const horarioAtual = agora.getHours() * 60 + agora.getMinutes();

    const atendimentoAtivo = agendamentosHoje.find((agendamento: any) => {
      if (agendamento.membroId !== membro.id) return false;
      if (agendamento.status === "cancelado") return false;
      if (!agendamento.horario) return false;

      const [hora, minuto] = agendamento.horario.split(":").map(Number);
      const horarioInicio = hora * 60 + minuto;
      const duracao = parseInt(String(agendamento.duracao || "30 Min")) || 30;
      const horarioFim = horarioInicio + duracao;

      return horarioAtual >= horarioInicio && horarioAtual <= horarioFim;
    });

    return atendimentoAtivo ? "Em atendimento" : "Disponível";
  }

  function obterAtendimentoAtual(membro: Membro) {
    const horarioAtual = agora.getHours() * 60 + agora.getMinutes();

    return agendamentosHoje.find((agendamento: any) => {
      if (
        agendamento.membroId !== membro.id ||
        agendamento.status === "cancelado" ||
        !agendamento.horario
      ) {
        return false;
      }

      const [hora, minuto] = agendamento.horario.split(":").map(Number);
      const horarioInicio = hora * 60 + minuto;
      const duracao = parseInt(String(agendamento.duracao || "30 Min")) || 30;
      const horarioFim = horarioInicio + duracao;

      return horarioAtual >= horarioInicio && horarioAtual <= horarioFim;
    });
  }

  const handleExcluirMembro = async (id: string) => {
    if (!window.confirm("Tem certeza que deseja excluir este membro da equipe?"))
      return;

    try {
      await deleteDoc(doc(db, "membros", id));
      setMembros((prev) => prev.filter((m) => m.id !== id));
      alert("Membro excluído com sucesso!");
    } catch (error) {
      console.error("Erro ao excluir membro:", error);
      alert("Ocorreu um erro ao excluir membro!");
    }
  };

  const handleSalvarComissao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!membroSelecionado) return;

    try {
      const membroRef = doc(db, "membros", membroSelecionado.id);
      await updateDoc(membroRef, { percentualComissao: novaComissaoValor });

      setModalComissaoAberto(false);
      setMembroSelecionado(null);
      alert("Comissão atualizada com sucesso!");
    } catch (error) {
      console.error("Erro ao atualizar comissão:", error);
      alert("Erro ao atualizar comissão.");
    }
  };

  const handleSalvarFoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!membroSelecionado) return;

    setSalvandoFoto(true);
    try {
      const urlLimpa = fotoEditUrl.trim();
      await updateDoc(doc(db, "membros", membroSelecionado.id), {
        fotoUrl: urlLimpa,
      });

      setModalFotoAberto(false);
      setMembroSelecionado(null);
      alert("Foto do profissional atualizada!");
    } catch (error) {
      console.error("Erro ao atualizar foto:", error);
      alert("Erro ao salvar foto do profissional.");
    } finally {
      setSalvandoFoto(false);
    }
  };

  async function salvarMembro(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!empresaId) {
      alert("Nenhuma empresa vinculada a este usuário para adicionar membro.");
      return;
    }

    try {
      await addDoc(collection(db, "membros"), {
        ...novoMembro,
        fotoUrl: (novoMembro.fotoUrl || "").trim(),
        empresaId,
      });
      setModalAberto(false);
      setNovoMembro({
        nome: "",
        cargo: "",
        status: "Disponível",
        email: "",
        telefone: "",
        horarios: [],
        membroId: "",
        percentualComissao: 0,
        fotoUrl: "",
      });
    } catch (error) {
      console.error("Erro ao salvar membro:", error);
    }
  }

  function abrirEmail(email: string) {
    if (email) window.open(`mailto:${email}`, "_blank");
  }

  function abrirWhatsApp(telefone: string) {
    if (telefone) {
      const numeroFormatado = telefone.replace(/\D/g, "");
      window.open(`https://wa.me/${numeroFormatado}`, "_blank");
    }
  }

  async function abrirAgendaHorarios(membro: Membro, dataStr: string) {
    setMembroSelecionado(membro);
    setDataConsultaAgenda(dataStr);
    setModalHorariosAberto(true);

    if (!empresaId) {
      setHorariosOcupadosMembro([]);
      return;
    }

    try {
      const q = query(
        collection(db, "agendamentos"),
        where("empresaId", "==", empresaId),
        where("membroId", "==", membro.id)
      );
      const snapshot = await getDocs(q);
      const lista: any[] = [];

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

          if (dataFormatada === dataStr) {
            lista.push({ id: docItem.id, ...dados });
          }
        }
      });

      setHorariosOcupadosMembro(lista);
    } catch (error) {
      console.error("Erro ao carregar agenda do membro:", error);
      setHorariosOcupadosMembro([]);
    }
  }

  const handleExcluirAtendimentoHistorico = async (idAtendimento: string) => {
    if (!window.confirm("Deseja realmente remover este atendimento do histórico?"))
      return;

    try {
      await deleteDoc(doc(db, "agendamentos", idAtendimento));
      setAtendimentosConcluidos((prev) =>
        prev.filter((item) => item.id !== idAtendimento)
      );
      alert("Atendimento removido com sucesso!");
    } catch (error) {
      console.error("Erro ao excluir atendimento:", error);
      alert("Erro ao remover atendimento.");
    }
  };

  const HORARIOS_PADRAO = [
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

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">Equipe</h1>
          <p className="text-slate-400">
            Gerenciamento de colaboradores e escalas
          </p>
        </div>
        <button
          onClick={() => setModalAberto(true)}
          disabled={empresaLoading || !empresaId}
          className="bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-navy-900 px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-all"
        >
          <UserPlus size={20} />
          Adicionar Membro
        </button>
      </div>

      {!empresaLoading && !empresaId && (
        <div className="bg-amber-950/40 border border-amber-700/50 text-amber-300 p-4 rounded-xl text-sm">
          Nenhuma empresa vinculada a este usuário ainda.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {membros.map((membro) => {
          const fotoAtual = obterFoto(membro);
          return (
            <div
              key={membro.id}
              className="relative bg-navy-900 border border-navy-800 p-6 rounded-xl hover:border-gold-500/50 transition-all group"
            >
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                  <AvatarMembro fotoUrl={fotoAtual} nome={membro.nome} />
                  <button
                    type="button"
                    onClick={() => {
                      setMembroSelecionado(membro);
                      setFotoEditUrl(fotoAtual);
                      setModalFotoAberto(true);
                    }}
                    className="text-xs text-slate-400 hover:text-gold-400 inline-flex items-center gap-1"
                    title="Alterar foto"
                  >
                    <Camera size={14} />
                    {fotoAtual ? "Trocar foto" : "Adicionar foto"}
                  </button>
                </div>

                <button
                  className="text-slate-500 hover:text-white"
                  onClick={() =>
                    setMenuAberto(menuAberto === membro.id ? null : membro.id)
                  }
                >
                  <MoreVertical size={20} />
                </button>

                {menuAberto === membro.id && (
                  <div className="absolute right-4 top-14 bg-navy-800 border border-navy-700 rounded-lg shadow-lg z-50 w-[190px]">
                    <button
                      onClick={() => {
                        setMembroSelecionado(membro);
                        setFotoEditUrl(fotoAtual);
                        setModalFotoAberto(true);
                        setMenuAberto(null);
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-white hover:bg-navy-700"
                    >
                      Editar Foto
                    </button>

                    <button
                      onClick={() => {
                        setMembroSelecionado(membro);
                        setNovaComissaoValor(membro.percentualComissao || 0);
                        setModalComissaoAberto(true);
                        setMenuAberto(null);
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-white hover:bg-navy-700"
                    >
                      Editar Comissão
                    </button>

                    <button
                      onClick={async () => {
                        setMembroSelecionado(membro);
                        setModalDesempenhoAberto(true);
                        setMenuAberto(null);

                        if (!empresaId) {
                          setAtendimentosConcluidos([]);
                          return;
                        }

                        setCarregandoDesempenho(true);
                        try {
                          const agoraData = new Date();
                          const primeiroDia = new Date(
                            agoraData.getFullYear(),
                            agoraData.getMonth(),
                            1
                          );
                          const ultimoDia = new Date(
                            agoraData.getFullYear(),
                            agoraData.getMonth() + 1,
                            0,
                            23,
                            59,
                            59
                          );

                          const q = query(
                            collection(db, "agendamentos"),
                            where("empresaId", "==", empresaId),
                            where("membroId", "==", membro.id),
                            where("status", "==", "concluido")
                          );

                          const querySnapshot = await getDocs(q);
                          const listaConcluidos = querySnapshot.docs
                            .map((d) => ({
                              id: d.id,
                              ...d.data(),
                            }))
                            .filter((item: any) => {
                              if (!item.data) return true;
                              const dataObj = item.data.toDate
                                ? item.data.toDate()
                                : new Date(item.data);
                              if (isNaN(dataObj.getTime())) return true;
                              return dataObj >= primeiroDia && dataObj <= ultimoDia;
                            });

                          setAtendimentosConcluidos(listaConcluidos);
                        } catch (err) {
                          console.error("Erro ao buscar desempenho do mês:", err);
                          setAtendimentosConcluidos([]);
                        } finally {
                          setCarregandoDesempenho(false);
                        }
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-white hover:bg-navy-700"
                    >
                      Ver Desempenho
                    </button>

                    <button
                      onClick={() => {
                        handleExcluirMembro(membro.id);
                        setMenuAberto(null);
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-red-400 hover:bg-navy-700"
                    >
                      Excluir Membro
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-4">
                <h3 className="text-lg font-semibold text-white">
                  {membro.nome}
                </h3>
                <p className="text-sm text-slate-400">{membro.cargo}</p>
                <p className="text-xs text-gold-500 mt-1">
                  Comissão: {membro.percentualComissao}%
                </p>
              </div>

              {obterAtendimentoAtual(membro) && (
                <div className="mt-3 text-sm bg-navy-800/40 p-2 rounded border border-navy-700">
                  <p className="text-gold-500 font-semibold text-xs">
                    Cliente Atual
                  </p>
                  <p className="text-white font-medium">
                    {obterAtendimentoAtual(membro)?.cliente}
                  </p>
                  <p className="text-slate-400 text-xs">
                    {obterAtendimentoAtual(membro)?.servico} •{" "}
                    {obterAtendimentoAtual(membro)?.horario}
                  </p>
                </div>
              )}

              <div className="mt-4 flex gap-2">
                <span
                  className={`px-2 py-1 rounded text-[10px] font-bold uppercase ${
                    obterStatusMembro(membro) === "Disponível"
                      ? "bg-green-900/30 text-green-400"
                      : obterStatusMembro(membro) === "Em atendimento"
                      ? "bg-orange-900/30 text-orange-400"
                      : "bg-red-900/30 text-red-400"
                  }`}
                >
                  {obterStatusMembro(membro)}
                </span>
              </div>

              <div className="mt-6 pt-6 border-t border-navy-800 flex justify-between text-slate-500">
                <span title="Enviar E-mail" className="inline-flex">
                  <Mail
                    size={18}
                    className="hover:text-gold-500 cursor-pointer transition"
                    onClick={() => abrirEmail(membro.email)}
                  />
                </span>
                <span title="Abrir WhatsApp" className="inline-flex">
                  <Phone
                    size={18}
                    className="hover:text-gold-500 cursor-pointer transition"
                    onClick={() => abrirWhatsApp(membro.telefone)}
                  />
                </span>
                <span title="Ver Escala e Agenda" className="inline-flex">
                  <Clock
                    size={18}
                    className="hover:text-gold-500 cursor-pointer transition"
                    onClick={() =>
                      abrirAgendaHorarios(
                        membro,
                        new Date().toISOString().split("T")[0]
                      )
                    }
                  />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Editar Foto */}
      {modalFotoAberto && membroSelecionado && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-navy-900 border border-navy-800 p-6 rounded-xl w-full max-w-md relative shadow-2xl">
            <button
              onClick={() => setModalFotoAberto(false)}
              className="absolute top-3 right-3 p-1 text-slate-400 hover:text-white font-bold"
            >
              ✕
            </button>

            <h2 className="text-xl font-bold text-white mb-1">
              Foto do Profissional
            </h2>
            <p className="text-sm text-slate-400 mb-4">
              {membroSelecionado.nome}
            </p>

            <div className="flex items-center gap-4 mb-4">
              <AvatarMembro fotoUrl={fotoEditUrl} nome={membroSelecionado.nome} />
              <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-navy-800 border border-navy-700 text-xs text-slate-200 hover:border-gold-500">
                <Upload size={14} />
                Enviar arquivo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const comprimida = await comprimirImagemParaDataUrl(file);
                      setFotoEditUrl(comprimida);
                    } catch (err: any) {
                      alert(err?.message || "Erro ao processar imagem.");
                    }
                  }}
                />
              </label>
            </div>

            <form onSubmit={handleSalvarFoto} className="space-y-4">
              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  URL da foto (opcional se enviou arquivo)
                </label>
                <input
                  type="text"
                  placeholder="https://..."
                  value={fotoEditUrl.startsWith("data:") ? "" : fotoEditUrl}
                  onChange={(e) => setFotoEditUrl(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-navy-800 border border-navy-700 text-white text-sm"
                />
              </div>

              <div className="flex gap-2">
                {fotoEditUrl && (
                  <button
                    type="button"
                    onClick={() => setFotoEditUrl("")}
                    className="px-3 py-2 rounded-lg bg-navy-800 text-red-300 text-sm hover:bg-navy-700"
                  >
                    Remover
                  </button>
                )}
                <button
                  type="submit"
                  disabled={salvandoFoto}
                  className="flex-1 bg-gold-500 py-2 rounded-lg font-semibold text-navy-900 hover:bg-gold-600 disabled:opacity-50 transition"
                >
                  {salvandoFoto ? "Salvando..." : "Salvar Foto"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Agenda e Horários */}
      {modalHorariosAberto && membroSelecionado && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-navy-900 border border-navy-800 p-6 rounded-xl w-full max-w-md relative shadow-2xl">
            <button
              onClick={() => setModalHorariosAberto(false)}
              className="absolute top-3 right-3 p-1 text-slate-400 hover:text-white font-bold"
            >
              ✕
            </button>

            <h2 className="text-lg font-bold text-white flex items-center gap-2 mb-1">
              <Clock className="text-gold-500" size={20} /> Agenda do
              Profissional
            </h2>
            <p className="text-sm text-slate-400 mb-4">
              {membroSelecionado.nome} — {membroSelecionado.cargo}
            </p>

            <div className="mb-4">
              <label className="text-xs text-slate-400 block mb-1">
                Selecione o Dia para Consultar
              </label>
              <input
                type="date"
                value={dataConsultaAgenda}
                onChange={(e) =>
                  abrirAgendaHorarios(membroSelecionado, e.target.value)
                }
                className="w-full p-2.5 rounded-lg bg-navy-800 border border-navy-700 text-white text-sm outline-none focus:border-gold-500"
              />
            </div>

            <div className="space-y-2 mb-4">
              <label className="text-xs text-slate-400 block">
                Horários do Expediente
              </label>
              <div className="grid grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
                {HORARIOS_PADRAO.map((hora) => {
                  const agendamentoEncontrado = horariosOcupadosMembro.find(
                    (a) => a.horario === hora
                  );
                  const isOcupado = !!agendamentoEncontrado;

                  return (
                    <div
                      key={hora}
                      className={`p-2.5 rounded-lg text-xs border text-center font-mono transition flex flex-col justify-between ${
                        isOcupado
                          ? "bg-red-950/40 border-red-900/50 text-red-300"
                          : "bg-navy-800 border-navy-700 text-green-400"
                      }`}
                    >
                      <span className="font-bold">{hora}</span>
                      <span className="text-[10px] mt-1 truncate">
                        {isOcupado
                          ? agendamentoEncontrado.cliente
                          : "Disponível"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => setModalHorariosAberto(false)}
              className="w-full py-2.5 bg-navy-800 hover:bg-navy-700 text-white font-semibold rounded-lg text-sm transition"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Modal Adicionar Membro */}
      {modalAberto && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-navy-900 p-6 rounded-lg w-full max-w-md relative">
            <button
              onClick={() => setModalAberto(false)}
              className="absolute top-3 right-3 p-1 text-slate-400 hover:text-white font-bold"
            >
              ✕
            </button>
            <h2 className="text-xl font-bold mb-4 text-white">
              Adicionar Membro
            </h2>
            <form onSubmit={salvarMembro} className="space-y-4">
              <div className="flex items-center gap-3">
                <AvatarMembro
                  fotoUrl={novoMembro.fotoUrl}
                  nome={novoMembro.nome || "Membro"}
                />
                <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-navy-800 border border-navy-700 text-xs text-slate-200 hover:border-gold-500">
                  <Upload size={14} />
                  Foto (arquivo)
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const comprimida = await comprimirImagemParaDataUrl(file);
                        setNovoMembro((prev) => ({ ...prev, fotoUrl: comprimida }));
                      } catch (err: any) {
                        alert(err?.message || "Erro ao processar imagem.");
                      }
                    }}
                  />
                </label>
              </div>
              <input
                type="text"
                placeholder="URL da foto (opcional)"
                value={
                  novoMembro.fotoUrl?.startsWith("data:")
                    ? ""
                    : novoMembro.fotoUrl || ""
                }
                onChange={(e) =>
                  setNovoMembro({ ...novoMembro, fotoUrl: e.target.value })
                }
                className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white text-sm"
              />
              <input
                type="text"
                placeholder="Nome"
                value={novoMembro.nome}
                onChange={(e) =>
                  setNovoMembro({ ...novoMembro, nome: e.target.value })
                }
                required
                className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white text-sm"
              />
              <input
                type="text"
                placeholder="Cargo"
                value={novoMembro.cargo}
                onChange={(e) =>
                  setNovoMembro({ ...novoMembro, cargo: e.target.value })
                }
                required
                className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white text-sm"
              />
              <input
                type="email"
                placeholder="Email"
                value={novoMembro.email}
                onChange={(e) =>
                  setNovoMembro({ ...novoMembro, email: e.target.value })
                }
                required
                className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white text-sm"
              />
              <input
                type="tel"
                placeholder="Telefone"
                value={novoMembro.telefone}
                onChange={(e) =>
                  setNovoMembro({ ...novoMembro, telefone: e.target.value })
                }
                required
                className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white text-sm"
              />
              <select
                value={novoMembro.status}
                onChange={(e) =>
                  setNovoMembro({ ...novoMembro, status: e.target.value })
                }
                required
                className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white text-sm"
              >
                <option>Disponível</option>
                <option>Em atendimento</option>
                <option>Ausente</option>
              </select>
              <input
                type="number"
                placeholder="% Comissão"
                value={novoMembro.percentualComissao}
                onChange={(e) =>
                  setNovoMembro({
                    ...novoMembro,
                    percentualComissao: Number(e.target.value),
                  })
                }
                className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white text-sm"
              />
              <button
                type="submit"
                className="bg-gold-500 w-full py-2 rounded font-semibold text-navy-900 hover:bg-gold-600 transition"
              >
                Salvar Membro
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Editar Comissão */}
      {modalComissaoAberto && membroSelecionado && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-navy-900 p-6 rounded-lg w-full max-w-md relative">
            <button
              onClick={() => setModalComissaoAberto(false)}
              className="absolute top-3 right-3 p-1 text-slate-400 hover:text-white font-bold"
            >
              ✕
            </button>
            <h2 className="text-xl font-bold mb-2 text-white">
              Editar Comissão
            </h2>
            <p className="text-sm text-slate-400 mb-4">
              Membro: {membroSelecionado.nome}
            </p>
            <form onSubmit={handleSalvarComissao} className="space-y-4">
              <input
                type="number"
                placeholder="Novo % de Comissão"
                value={novaComissaoValor}
                onChange={(e) => setNovaComissaoValor(Number(e.target.value))}
                required
                className="w-full p-2 rounded bg-navy-800 border border-navy-700 text-white text-sm"
              />
              <button
                type="submit"
                className="bg-gold-500 w-full py-2 rounded font-semibold text-navy-900 hover:bg-gold-600 transition"
              >
                Salvar Alteração
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ver Desempenho */}
      {modalDesempenhoAberto && membroSelecionado && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-navy-900 p-6 rounded-lg w-full max-w-lg relative max-h-[90vh] flex flex-col shadow-2xl">
            <button
              onClick={() => setModalDesempenhoAberto(false)}
              className="absolute top-3 right-3 p-1 text-slate-400 hover:text-white font-bold"
            >
              ✕
            </button>
            <h2 className="text-xl font-bold mb-1 text-white">
              Desempenho do Colaborador
            </h2>
            <p className="text-sm text-slate-400 mb-4">
              {membroSelecionado.nome} ({membroSelecionado.cargo})
            </p>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div className="bg-navy-800 p-3 rounded-lg border border-navy-700">
                <p className="text-xs text-slate-400">Comissão Atual</p>
                <p className="text-lg font-bold text-gold-500">
                  {membroSelecionado.percentualComissao}%
                </p>
              </div>
              <div className="bg-navy-800 p-3 rounded-lg border border-navy-700">
                <p className="text-xs text-slate-400">
                  Atendimentos Concluídos
                </p>
                <p className="text-lg font-bold text-green-400">
                  {atendimentosConcluidos.length}
                </p>
              </div>
            </div>

            {(() => {
              const valorTotalAtendimentos = atendimentosConcluidos.reduce(
                (acc, curr) => {
                  return (
                    acc + (Number(curr.valor) || Number(curr.preco) || 0)
                  );
                },
                0
              );

              const percentual = membroSelecionado.percentualComissao || 0;
              const totalComissao = (valorTotalAtendimentos * percentual) / 100;

              return (
                <div className="bg-navy-800/80 border border-gold-500/30 p-4 rounded-lg mb-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">
                      Faturamento dos Concluídos:
                    </span>
                    <span className="text-white font-semibold">
                      {valorTotalAtendimentos.toLocaleString("pt-BR", {
                        style: "currency",
                        currency: "BRL",
                      })}
                    </span>
                  </div>
                  <div className="flex justify-between text-base border-t border-navy-700 pt-2">
                    <span className="text-gold-400 font-medium">
                      Comissão a Receber ({percentual}%):
                    </span>
                    <span className="text-gold-400 font-bold">
                      {totalComissao.toLocaleString("pt-BR", {
                        style: "currency",
                        currency: "BRL",
                      })}
                    </span>
                  </div>
                </div>
              );
            })()}

            <h3 className="text-sm font-semibold text-white mb-2">
              Histórico de Concluídos
            </h3>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-60">
              {carregandoDesempenho ? (
                <p className="text-sm text-slate-400 text-center py-4">
                  Buscando dados no Firestore...
                </p>
              ) : atendimentosConcluidos.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-4">
                  Nenhum atendimento concluído encontrado.
                </p>
              ) : (
                atendimentosConcluidos.map((atendimento: any) => (
                  <div
                    key={atendimento.id}
                    className="bg-navy-800/60 border border-navy-700/60 p-3 rounded text-sm flex justify-between items-center"
                  >
                    <div>
                      <p className="text-white font-medium">
                        {atendimento.cliente || "Cliente não informado"}
                      </p>
                      <p className="text-xs text-slate-400">
                        {atendimento.servico || "Serviço"} •{" "}
                        {atendimento.horario || "--:--"}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs px-2 py-1 bg-green-900/30 text-green-400 rounded font-semibold uppercase">
                        Concluído
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          handleExcluirAtendimentoHistorico(atendimento.id)
                        }
                        className="text-slate-400 hover:text-red-400 p-1 transition"
                        title="Remover atendimento"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}