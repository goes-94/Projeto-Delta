"use client";

import { useEffect, useState } from "react";
import {
  collection,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { db } from "../../../firebaseConfig";
import { useAuth } from "../context/AuthContext";
import {
  Users,
  UserPlus,
  MoreVertical,
  Mail,
  Phone,
  Calendar,
  Scissors,
  Search,
  BellRing,
  Megaphone,
  Send,
  CheckCircle2,
  QrCode,
  RefreshCw,
} from "lucide-react";

interface HistoricoItem {
  servico: string;
  data: string;
  valor: number;
}

interface Cliente {
  id: string;
  empresaId?: string;
  nome: string;
  whatsapp: string;
  email: string;
  historicoServicos: HistoricoItem[];
  idsDocumentos?: string[];
  servicosContratados?: string[];
  totalCortes?: number;
  historicoUnificadoCache?: HistoricoItem[];
}

function normalizarTelefone(fone?: string) {
  return (fone || "").replace(/\D/g, "");
}

function chaveIdentidadeCliente(nome?: string, whatsapp?: string, email?: string) {
  const telLimpo = normalizarTelefone(whatsapp);
  if (telLimpo) return `tel:${telLimpo}`;

  const emailLimpo = (email || "").trim().toLowerCase();
  if (emailLimpo) return `email:${emailLimpo}`;

  const nomeLimpo = (nome || "").trim().toLowerCase();
  return `nome:${nomeLimpo}`;
}

export default function ClientesPage() {
  const { user, empresaId, empresaLoading } = useAuth();

  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [agendamentosGeral, setAgendamentosGeral] = useState<any[]>([]);
  const [busca, setBusca] = useState("");

  // Modais
  const [modalAdicionarAberto, setModalAdicionarAberto] = useState(false);
  const [modalEditarAberto, setModalEditarAberto] = useState(false);
  const [modalHistoricoAberto, setModalHistoricoAberto] = useState(false);
  const [modalPromocaoAberto, setModalPromocaoAberto] = useState(false);
  const [modalWhatsappAberto, setModalWhatsappAberto] = useState(false);

  const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
  const [menuAberto, setMenuAberto] = useState<string | null>(null);

  // Estados do formulário de Novo Cliente
  const [novoNome, setNovoNome] = useState("");
  const [novoWhatsapp, setNovoWhatsapp] = useState("");
  const [novoEmail, setNovoEmail] = useState("");
  const [salvandoCliente, setSalvandoCliente] = useState(false);

  // Estados do envio de promoção para todos os clientes
  const [canalPromocao, setCanalPromocao] = useState<"whatsapp" | "email">("whatsapp");
  const [assuntoPromocao, setAssuntoPromocao] = useState(
    "Promoção especial na barbearia!"
  );
  const [mensagemPromocao, setMensagemPromocao] = useState(
    "Olá {nome}! Temos uma promoção especial esta semana na barbearia. Garanta já o seu horário! ✂️🔥"
  );
  const [enviadosNaSessao, setEnviadosNaSessao] = useState<string[]>([]);
  const [enviandoLote, setEnviandoLote] = useState(false);
  const [resumoLote, setResumoLote] = useState<string | null>(null);

  // Estados da conexão WhatsApp (Evolution API)
  const [carregandoQr, setCarregandoQr] = useState(false);
  const [qrCodeSrc, setQrCodeSrc] = useState<string | null>(null);
  const [statusWhatsapp, setStatusWhatsapp] = useState<string>(
    "Clique em gerar QR Code para conectar o WhatsApp desta barbearia."
  );
  const [whatsappConectado, setWhatsappConectado] = useState(false);

  // 1. Buscar clientes e agendamentos da empresa em tempo real
  useEffect(() => {
    if (empresaLoading) return;

    if (!user || !empresaId) {
      setClientes([]);
      setAgendamentosGeral([]);
      return;
    }

    const qClientes = query(
      collection(db, "clientes"),
      where("empresaId", "==", empresaId)
    );

    const unsubscribeClientes = onSnapshot(
      qClientes,
      (snapshot) => {
        const lista: Cliente[] = snapshot.docs.map((docItem) => ({
          id: docItem.id,
          empresaId: docItem.data().empresaId,
          nome: docItem.data().nome || "",
          whatsapp: docItem.data().whatsapp || "",
          email: docItem.data().email || "",
          historicoServicos: docItem.data().historicoServicos || [],
        }));
        setClientes(lista);
      },
      (error) => {
        console.error("Erro ao buscar clientes da empresa:", error);
      }
    );

    const qAgendamentos = query(
      collection(db, "agendamentos"),
      where("empresaId", "==", empresaId)
    );

    const unsubscribeAgendamentos = onSnapshot(
      qAgendamentos,
      (snapshot) => {
        const listaAgendamentos = snapshot.docs.map((docItem) => ({
          id: docItem.id,
          ...docItem.data(),
        }));
        setAgendamentosGeral(listaAgendamentos);
      },
      (error) => {
        console.error("Erro ao buscar agendamentos da empresa:", error);
      }
    );

    return () => {
      unsubscribeClientes();
      unsubscribeAgendamentos();
    };
  }, [user, empresaId, empresaLoading]);

  // Função auxiliar para juntar o histórico cadastrado com os agendamentos reais do Firestore baseados no WhatsApp
  function obterHistoricoUnificado(cliente: Cliente): HistoricoItem[] {
    if (cliente.historicoUnificadoCache) {
      return cliente.historicoUnificadoCache;
    }

    const historicoMap = new Map<string, HistoricoItem>();
    const idsSet = new Set<string>([
      cliente.id,
      ...(cliente.idsDocumentos || []),
    ]);

    const todasFontes: Cliente[] = [
      cliente,
      ...clientes.filter((c) => {
        const mesmaChave =
          chaveIdentidadeCliente(c.nome, c.whatsapp, c.email) ===
          chaveIdentidadeCliente(cliente.nome, cliente.whatsapp, cliente.email);
        return mesmaChave || idsSet.has(c.id);
      }),
    ];

    todasFontes.forEach((fonte) => {
      if (fonte.historicoServicos) {
        fonte.historicoServicos.forEach((item) => {
          const chave = `${item.servico}-${item.data}`;
          historicoMap.set(chave, item);
        });
      }
    });

    const telCliente = normalizarTelefone(cliente.whatsapp);

    agendamentosGeral.forEach((ag) => {
      const telAg = normalizarTelefone(ag.whatsapp);
      const mesmoTelefone = telCliente && telAg && telCliente === telAg;
      const mesmoNome =
        !telCliente &&
        ag.cliente &&
        cliente.nome &&
        ag.cliente.trim().toLowerCase() === cliente.nome.trim().toLowerCase();

      if ((mesmoTelefone || mesmoNome) && ag.data && ag.servico) {
        const dataObj = ag.data.toDate ? ag.data.toDate() : new Date(ag.data);
        if (!isNaN(dataObj.getTime())) {
          const dia = String(dataObj.getDate()).padStart(2, "0");
          const mes = String(dataObj.getMonth() + 1).padStart(2, "0");
          const ano = dataObj.getFullYear();
          const dataFormatada = `${dia}/${mes}/${ano}`;

          const chave = `${ag.servico}-${dataFormatada}`;
          historicoMap.set(chave, {
            servico: ag.servico,
            data: dataFormatada,
            valor: Number(ag.valor || 0),
          });
        }
      }
    });

    return Array.from(historicoMap.values());
  }

  // Consolida clientes duplicados apenas na exibição da página, mantendo todos os registros no Firestore
  function obterClientesConsolidados(): Cliente[] {
    const gruposMap = new Map<string, Cliente[]>();

    clientes.forEach((cliente) => {
      const chave = chaveIdentidadeCliente(
        cliente.nome,
        cliente.whatsapp,
        cliente.email
      );
      const grupoAtual = gruposMap.get(chave) || [];
      grupoAtual.push(cliente);
      gruposMap.set(chave, grupoAtual);
    });

    return Array.from(gruposMap.values()).map((grupo) => {
      const principal = grupo[0];
      const nomeMelhor =
        grupo.find((c) => c.nome.trim().length > 0)?.nome || principal.nome;
      const whatsappMelhor =
        grupo.find((c) => normalizarTelefone(c.whatsapp).length > 0)
          ?.whatsapp || principal.whatsapp;
      const emailMelhor =
        grupo.find((c) => c.email.trim().length > 0)?.email || principal.email;

      const historicoCombinadoMap = new Map<string, HistoricoItem>();
      grupo.forEach((docCliente) => {
        (docCliente.historicoServicos || []).forEach((item) => {
          historicoCombinadoMap.set(`${item.servico}-${item.data}`, item);
        });
      });

      const telCliente = normalizarTelefone(whatsappMelhor);
      agendamentosGeral.forEach((ag) => {
        const telAg = normalizarTelefone(ag.whatsapp);
        const mesmoTelefone = telCliente && telAg && telCliente === telAg;
        const mesmoNome =
          !telCliente &&
          ag.cliente &&
          nomeMelhor &&
          ag.cliente.trim().toLowerCase() === nomeMelhor.trim().toLowerCase();

        if ((mesmoTelefone || mesmoNome) && ag.data && ag.servico) {
          const dataObj = ag.data.toDate ? ag.data.toDate() : new Date(ag.data);
          if (!isNaN(dataObj.getTime())) {
            const dia = String(dataObj.getDate()).padStart(2, "0");
            const mes = String(dataObj.getMonth() + 1).padStart(2, "0");
            const ano = dataObj.getFullYear();
            const dataFormatada = `${dia}/${mes}/${ano}`;
            historicoCombinadoMap.set(`${ag.servico}-${dataFormatada}`, {
              servico: ag.servico,
              data: dataFormatada,
              valor: Number(ag.valor || 0),
            });
          }
        }
      });

      const historicoUnificado = Array.from(historicoCombinadoMap.values());
      const servicosUnicos = Array.from(
        new Set(
          historicoUnificado
            .map((h) => (h.servico || "").trim())
            .filter((s) => s.length > 0)
        )
      );

      return {
        ...principal,
        nome: nomeMelhor,
        whatsapp: whatsappMelhor,
        email: emailMelhor,
        idsDocumentos: grupo.map((g) => g.id),
        servicosContratados: servicosUnicos,
        totalCortes: historicoUnificado.length,
        historicoUnificadoCache: historicoUnificado,
      };
    });
  }

  const clientesConsolidados = obterClientesConsolidados();

  function formatarMensagemPromocao(cliente: Cliente) {
    const primeiroNome = (cliente.nome || "Cliente").trim().split(" ")[0];
    return mensagemPromocao
      .replace(/\{nome\}/gi, primeiroNome)
      .replace(/\{nome_completo\}/gi, cliente.nome || "Cliente");
  }

  function marcarComoEnviado(chaveCliente: string) {
    setEnviadosNaSessao((prev) =>
      prev.includes(chaveCliente) ? prev : [...prev, chaveCliente]
    );
  }

  async function handleIniciarConexaoWhatsapp() {
    if (!empresaId) return;

    setCarregandoQr(true);
    setQrCodeSrc(null);
    setWhatsappConectado(false);
    setStatusWhatsapp("Preparando instância da barbearia...");

try {
  const endpoint = "/api/whatsapp/conectar";
  console.log("[DEBUG WhatsApp] Enviando requisição:", {
    endpoint,
    empresaId,
  });

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ empresaId }),
  });

  const rawText = await res.text();
  let data: Record<string, any> = {};
  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch (parseErr) {
    console.warn("[DEBUG WhatsApp] Resposta não é JSON válido:", rawText);
  }

  console.log("[DEBUG WhatsApp] Resposta recebida:", {
    url: res.url,
    status: res.status,
    statusText: res.statusText,
    ok: res.ok,
    data,
    rawText: rawText.slice(0, 500),
  });

  if (!res.ok) {
    const msg =
      data?.error ||
      data?.message ||
      (typeof rawText === "string" && rawText.trim()
        ? rawText.trim().slice(0, 200)
        : `HTTP ${res.status} (${res.statusText || "Unauthorized"})`);
    throw new Error(`[HTTP ${res.status}] ${msg}`);
  }

  if (data.conectado) {
    setWhatsappConectado(true);
    setStatusWhatsapp("WhatsApp conectado e pronto para envios em lote.");
  } else if (data.qrcode) {
    const src = String(data.qrcode).startsWith("data:image")
      ? String(data.qrcode)
      : `data:image/png;base64,${data.qrcode}`;
    setQrCodeSrc(src);
    setStatusWhatsapp(
      "Escaneie o QR Code com o WhatsApp da loja (Dispositivos conectados)."
    );
  } else {
    setStatusWhatsapp(
      data.mensagem ||
        "Instância criada. Clique em Atualizar QR Code para exibir."
    );
  }
} catch (err: any) {
  console.error("[DEBUG WhatsApp] Falha capturada no catch:", err);
  setStatusWhatsapp(
    err?.message || "Erro ao conectar WhatsApp via Evolution API."
  );
} finally {
  setCarregandoQr(false);
}
  }

  async function handleEnviarLoteWhatsApp() {
    if (!empresaId || clientesComWhatsapp.length === 0) return;

    setEnviandoLote(true);
    setResumoLote(null);

    try {
      const payload = {
        empresaId,
        envios: clientesComWhatsapp.map((cliente) => ({
          clienteId: cliente.id,
          nome: cliente.nome,
          whatsapp: normalizarTelefone(cliente.whatsapp),
          mensagem: formatarMensagemPromocao(cliente),
        })),
      };

      const res = await fetch("/api/promocoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Falha ao enviar lote de promoções.");
      }

      const idsSucesso: string[] = (data.resultados || [])
        .filter((r: any) => r.status === "enviado" && r.clienteId)
        .map((r: any) => r.clienteId);

      if (idsSucesso.length > 0) {
        setEnviadosNaSessao((prev) =>
          Array.from(new Set([...prev, ...idsSucesso]))
        );
      }

      const primeiroErro = (data.resultados || []).find(
        (r: any) => r.status === "erro"
      );

      setResumoLote(
        `Lote finalizado: ${data.enviados ?? 0} enviado(s) e ${data.erros ?? 0} erro(s).${
          primeiroErro?.detalhe ? ` Motivo: ${primeiroErro.detalhe}` : ""
        }`
      );
    } catch (err: any) {
      setResumoLote(
        err?.message || "Erro ao enviar promoções em lote via Evolution API."
      );
    } finally {
      setEnviandoLote(false);
    }
  }

  function enviarPromocaoTodosEmail() {
    const destinatarios = clientesConsolidados
      .map((c) => (c.email || "").trim())
      .filter((e) => e.length > 0);

    if (destinatarios.length === 0) {
      alert("Nenhum cliente cadastrado possui e-mail.");
      return;
    }

    const textoExemplo = formatarMensagemPromocao({
      id: "exemplo",
      nome: "Cliente",
      whatsapp: "",
      email: "",
      historicoServicos: [],
    });

    const mailtoUrl = `mailto:?bcc=${encodeURIComponent(
      destinatarios.join(",")
    )}&subject=${encodeURIComponent(
      assuntoPromocao
    )}&body=${encodeURIComponent(textoExemplo)}`;

    window.open(mailtoUrl, "_blank");
  }

  // Salvar novo cliente e já puxar agendamentos existentes da mesma empresa se houver
  async function handleSalvarNovoCliente(e: React.FormEvent) {
    e.preventDefault();

    if (!empresaId) {
      alert("Nenhuma empresa vinculada a este usuário para cadastrar o cliente.");
      return;
    }

    setSalvandoCliente(true);
    try {
      const q = query(
        collection(db, "agendamentos"),
        where("empresaId", "==", empresaId),
        where("whatsapp", "==", novoWhatsapp)
      );
      const snapAgendamentos = await getDocs(q);
      const historicoInicial: any[] = [];

      snapAgendamentos.forEach((docItem) => {
        const ag = docItem.data();
        if (ag.data && ag.servico) {
          const dataObj = ag.data.toDate ? ag.data.toDate() : new Date(ag.data);
          const dia = String(dataObj.getDate()).padStart(2, "0");
          const mes = String(dataObj.getMonth() + 1).padStart(2, "0");
          const ano = dataObj.getFullYear();
          historicoInicial.push({
            servico: ag.servico,
            data: `${dia}/${mes}/${ano}`,
            valor: Number(ag.valor || 0),
          });
        }
      });

      await addDoc(collection(db, "clientes"), {
        empresaId,
        nome: novoNome,
        whatsapp: novoWhatsapp,
        email: novoEmail,
        historicoServicos: historicoInicial,
        criadoEm: serverTimestamp(),
      });

      setNovoNome("");
      setNovoWhatsapp("");
      setNovoEmail("");
      setModalAdicionarAberto(false);
      alert("Cliente cadastrado com sucesso!");
    } catch (error) {
      console.error("Erro ao salvar cliente:", error);
      alert("Erro ao cadastrar cliente.");
    } finally {
      setSalvandoCliente(false);
    }
  }

  // Atualizar cliente existente (atualiza o documento principal e eventuais duplicatas vinculadas na linha)
  async function handleSalvarEdicao(e: React.FormEvent) {
    e.preventDefault();
    if (!clienteSelecionado) return;

    try {
      const idsParaAtualizar =
        clienteSelecionado.idsDocumentos &&
        clienteSelecionado.idsDocumentos.length > 0
          ? clienteSelecionado.idsDocumentos
          : [clienteSelecionado.id];

      await Promise.all(
        idsParaAtualizar.map((docId) =>
          updateDoc(doc(db, "clientes", docId), {
            nome: clienteSelecionado.nome,
            whatsapp: clienteSelecionado.whatsapp,
            email: clienteSelecionado.email,
          })
        )
      );

      setModalEditarAberto(false);
      setClienteSelecionado(null);
      alert("Cadastro atualizado com sucesso!");
    } catch (error) {
      console.error("Erro ao atualizar cliente:", error);
      alert("Erro ao atualizar cadastro.");
    }
  }

  // Excluir cliente
  async function handleExcluirCliente(cliente: Cliente) {
    if (!window.confirm("Deseja realmente excluir este cliente?")) return;
    try {
      const idsParaExcluir =
        cliente.idsDocumentos && cliente.idsDocumentos.length > 0
          ? cliente.idsDocumentos
          : [cliente.id];

      await Promise.all(
        idsParaExcluir.map((docId) => deleteDoc(doc(db, "clientes", docId)))
      );
      alert("Cliente excluído com sucesso!");
    } catch (error) {
      console.error("Erro ao excluir cliente:", error);
      alert("Erro ao excluir cliente.");
    }
  }

  function abrirWhatsApp(telefone: string, mensagemPersonalizada?: string) {
    if (telefone) {
      const numeroFormatado = telefone.replace(/\D/g, "");
      const texto = mensagemPersonalizada
        ? encodeURIComponent(mensagemPersonalizada)
        : "";
      window.open(
        `https://wa.me/55${numeroFormatado}${texto ? `?text=${texto}` : ""}`,
        "_blank"
      );
    }
  }

  function abrirEmail(email: string) {
    if (email) {
      window.open(`mailto:${email}`, "_blank");
    }
  }

  function calcularDiasInativo(historico: any[]) {
    if (!historico || historico.length === 0) return 0;
    const ultimoServico = historico[historico.length - 1];
    if (!ultimoServico.data) return 0;

    const [dia, mes, ano] = ultimoServico.data.split("/").map(Number);
    const dataUltimoCorte = new Date(ano, mes - 1, dia);
    const hoje = new Date();
    const diferencaEmTempo = hoje.getTime() - dataUltimoCorte.getTime();
    return Math.floor(diferencaEmTempo / (1000 * 3600 * 24));
  }

  const clientesFiltrados = clientesConsolidados.filter(
    (c) =>
      c.nome.toLowerCase().includes(busca.toLowerCase()) ||
      c.whatsapp.includes(busca)
  );

  const clientesParaLembrete = clientesConsolidados.filter((c) => {
    const historicoUnificado = obterHistoricoUnificado(c);
    const dias = calcularDiasInativo(historicoUnificado);
    return historicoUnificado.length > 0 && dias >= 15;
  });

  const clientesComWhatsapp = clientesConsolidados.filter(
    (c) => normalizarTelefone(c.whatsapp).length > 0
  );

  const clientesComEmail = clientesConsolidados.filter(
    (c) => (c.email || "").trim().length > 0
  );

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Totalizadores */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Users className="text-gold-500" size={28} /> Gestão de Clientes
          </h1>
          <p className="text-slate-400 text-sm">
            Controle de clientes, histórico de serviços e lembretes de retorno.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-between md:justify-end">
          <div className="bg-navy-900 border border-navy-800 px-4 py-2 rounded-xl flex items-center gap-3">
            <div className="p-2 bg-gold-500/10 rounded-lg text-gold-500">
              <Users size={20} />
            </div>
            <div>
              <p className="text-xs text-slate-400">Total Cadastrados</p>
              <p className="text-lg font-bold text-white">
                {clientesConsolidados.length}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setModalWhatsappAberto(true);
              handleIniciarConexaoWhatsapp();
            }}
            disabled={empresaLoading || !empresaId}
            className="bg-emerald-950/60 hover:bg-emerald-900/60 disabled:opacity-50 text-emerald-400 border border-emerald-700/50 px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 transition-all shadow-lg cursor-pointer"
          >
            <QrCode size={18} /> Conectar WhatsApp
          </button>

          <button
            type="button"
            onClick={() => {
              setResumoLote(null);
              setModalPromocaoAberto(true);
            }}
            disabled={
              empresaLoading || !empresaId || clientesConsolidados.length === 0
            }
            className="bg-navy-800 hover:bg-navy-700 disabled:opacity-50 text-gold-400 border border-gold-500/40 px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 transition-all shadow-lg cursor-pointer"
          >
            <Megaphone size={18} /> Enviar Promoção
          </button>

          <button
            onClick={() => setModalAdicionarAberto(true)}
            disabled={empresaLoading || !empresaId}
            className="bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-navy-900 px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 transition-all shadow-lg"
          >
            <UserPlus size={20} /> Novo Cliente
          </button>
        </div>
      </div>

      {!empresaLoading && !empresaId && (
        <div className="bg-amber-950/40 border border-amber-700/50 text-amber-300 p-4 rounded-xl text-sm">
          Nenhuma empresa vinculada a este usuário ainda.
        </div>
      )}

      {/* Alerta de Clientes no Tempo de Retorno */}
      {clientesParaLembrete.length > 0 && (
        <div className="bg-gradient-to-r from-gold-500/10 via-navy-900 to-navy-900 border border-gold-500/40 p-4 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-gold-500 text-navy-900 rounded-xl font-bold">
              <BellRing size={24} />
            </div>
            <div>
              <h3 className="text-white font-bold text-sm">
                Lembretes de Retorno Disponíveis
              </h3>
              <p className="text-xs text-slate-300">
                Existem{" "}
                <span className="text-gold-400 font-bold">
                  {clientesParaLembrete.length} cliente(s)
                </span>{" "}
                há mais de 15 dias sem cortar o cabelo.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {clientesParaLembrete.map((c) => {
              const historicoUnificado = obterHistoricoUnificado(c);
              const dias = calcularDiasInativo(historicoUnificado);
              return (
                <button
                  key={c.id}
                  onClick={() =>
                    abrirWhatsApp(
                      c.whatsapp,
                      `Olá ${c.nome}! Passando para lembrar que já faz ${dias} dias desde o seu último corte aqui no Tech Lion. Que tal garantir seu horário esta semana? 🦁✂️`
                    )
                  }
                  className="px-3 py-1.5 bg-navy-800 hover:bg-navy-700 border border-gold-500/30 rounded-lg text-xs text-gold-400 font-medium flex items-center gap-1.5 transition"
                >
                  <span>
                    {c.nome.split(" ")[0]} ({dias}d)
                  </span>
                  <Phone size={12} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Barra de Pesquisa */}
      <div className="bg-navy-900 border border-navy-800 p-4 rounded-xl flex items-center gap-3">
        <Search size={20} className="text-slate-400" />
        <input
          type="text"
          placeholder="Pesquisar cliente por nome ou WhatsApp..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="w-full bg-transparent text-white placeholder-slate-500 text-sm outline-none"
        />
      </div>

      {/* Tabela em Formato de Linhas */}
      <div className="bg-navy-900 border border-navy-800 rounded-xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-navy-800 text-slate-400 text-xs uppercase bg-navy-950/50">
                <th className="p-4 font-semibold">Cliente</th>
                <th className="p-4 font-semibold">WhatsApp</th>
                <th className="p-4 font-semibold">E-mail</th>
                <th className="p-4 font-semibold">Serviços & Cortes</th>
                <th className="p-4 font-semibold text-center">
                  Último Atendimento
                </th>
                <th className="p-4 font-semibold text-center">Ações Rápidas</th>
                <th className="p-4 font-semibold text-right">Opções</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-800 text-sm">
              {clientesFiltrados.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="p-8 text-center text-slate-500 italic"
                  >
                    Nenhum cliente encontrado.
                  </td>
                </tr>
              ) : (
                clientesFiltrados.map((cliente) => {
                  const historicoUnificado = obterHistoricoUnificado(cliente);
                  const ultimoServico =
                    historicoUnificado[historicoUnificado.length - 1];
                  const diasInativo = calcularDiasInativo(historicoUnificado);
                  const servicosContratados = cliente.servicosContratados || [];
                  const totalCortes =
                    cliente.totalCortes ?? historicoUnificado.length;

                  return (
                    <tr
                      key={cliente.id}
                      className="hover:bg-navy-800/40 transition"
                    >
                      <td className="p-4 flex items-center gap-3">
                        <div className="w-9 h-9 bg-navy-800 rounded-full flex items-center justify-center text-gold-500 font-bold border border-navy-700 text-xs shrink-0">
                          {cliente.nome
                            ? cliente.nome
                                .split(" ")
                                .map((n) => n[0])
                                .join("")
                                .substring(0, 2)
                                .toUpperCase()
                            : "CL"}
                        </div>
                        <div>
                          <span className="font-semibold text-white block">
                            {cliente.nome}
                          </span>
                          {diasInativo >= 15 && (
                            <span className="text-[10px] bg-gold-500/10 text-gold-400 px-1.5 py-0.5 rounded border border-gold-500/20">
                              {diasInativo} dias sem vir
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="p-4 text-slate-300">
                        {cliente.whatsapp || (
                          <span className="text-slate-600 italic">
                            Não informado
                          </span>
                        )}
                      </td>

                      <td className="p-4 text-slate-300">
                        {cliente.email || (
                          <span className="text-slate-600 italic">
                            Não informado
                          </span>
                        )}
                      </td>

                      <td className="p-4 text-slate-300">
                        <div className="space-y-1">
                          <span className="text-xs font-semibold text-gold-400 block">
                            {totalCortes}{" "}
                            {totalCortes === 1
                              ? "corte / atendimento"
                              : "cortes / atendimentos"}
                          </span>
                          {servicosContratados.length > 0 ? (
                            <div className="flex flex-wrap gap-1 max-w-[230px]">
                              {servicosContratados.map((serv) => (
                                <span
                                  key={serv}
                                  className="text-[11px] bg-navy-800 text-slate-200 px-2 py-0.5 rounded border border-navy-700"
                                >
                                  {serv}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-500 italic">
                              Sem serviços ainda
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="p-4 text-center text-slate-300">
                        {ultimoServico ? (
                          <div className="text-xs">
                            <span className="font-medium text-white">
                              {ultimoServico.servico}
                            </span>
                            <span className="block text-slate-400">
                              {ultimoServico.data}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500 italic">
                            Nenhum
                          </span>
                        )}
                      </td>

                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-3">
                          <button
                            onClick={() =>
                              abrirWhatsApp(
                                cliente.whatsapp,
                                `Olá ${cliente.nome}! Passando para lembrar que já faz alguns dias desde o seu último corte aqui no Tech Lion. Que tal garantir seu horário esta semana? 🦁✂️`
                              )
                            }
                            disabled={!cliente.whatsapp}
                            className="p-2 bg-green-950/40 border border-green-900/50 text-green-400 rounded-lg hover:bg-green-900/40 transition disabled:opacity-30 disabled:cursor-not-allowed"
                            title="Enviar Lembrete no WhatsApp"
                          >
                            <Phone size={16} />
                          </button>
                          <button
                            onClick={() => abrirEmail(cliente.email)}
                            disabled={!cliente.email}
                            className="p-2 bg-gold-500/10 border border-gold-500/30 text-gold-400 rounded-lg hover:bg-gold-500/20 transition disabled:opacity-30 disabled:cursor-not-allowed"
                            title="Enviar E-mail"
                          >
                            <Mail size={16} />
                          </button>
                        </div>
                      </td>

                      <td className="p-4 text-right relative">
                        <button
                          onClick={() =>
                            setMenuAberto(
                              menuAberto === cliente.id ? null : cliente.id
                            )
                          }
                          className="p-2 text-slate-400 hover:text-white rounded-lg transition"
                        >
                          <MoreVertical size={18} />
                        </button>

                        {menuAberto === cliente.id && (
                          <div className="absolute right-6 top-12 bg-navy-800 border border-navy-700 rounded-xl shadow-2xl z-20 w-48 py-1 text-left">
                            <button
                              onClick={() => {
                                setClienteSelecionado(cliente);
                                setModalHistoricoAberto(true);
                                setMenuAberto(null);
                              }}
                              className="w-full px-4 py-2.5 text-xs text-white hover:bg-navy-700 flex items-center gap-2 transition"
                            >
                              <Scissors size={14} className="text-gold-500" />{" "}
                              Ver Serviços Contratados
                            </button>
                            <button
                              onClick={() => {
                                setClienteSelecionado(cliente);
                                setModalEditarAberto(true);
                                setMenuAberto(null);
                              }}
                              className="w-full px-4 py-2.5 text-xs text-white hover:bg-navy-700 flex items-center gap-2 transition"
                            >
                              Editar Cadastro
                            </button>
                            <button
                              onClick={() => {
                                handleExcluirCliente(cliente);
                                setMenuAberto(null);
                              }}
                              className="w-full px-4 py-2.5 text-xs text-red-400 hover:bg-navy-700 flex items-center gap-2 transition border-t border-navy-700/50"
                            >
                              Excluir Cliente
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: Conectar WhatsApp da Barbearia (Evolution API) */}
      {modalWhatsappAberto && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-navy-900 border border-navy-800 p-6 rounded-2xl w-full max-w-md relative shadow-2xl space-y-4">
            <button
              onClick={() => setModalWhatsappAberto(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white font-bold cursor-pointer"
            >
              ✕
            </button>

            <div>
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <QrCode className="text-emerald-400" size={22} /> Conectar
                WhatsApp da Loja
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Instância: <span className="text-white font-mono">agenda_viva_{empresaId}</span>
              </p>
            </div>

            <div className="bg-navy-950/60 border border-navy-800 rounded-xl p-4 flex flex-col items-center justify-center min-h-[220px] text-center space-y-3">
              {carregandoQr ? (
                <p className="text-xs text-slate-300">
                  Gerando QR Code na Evolution API...
                </p>
              ) : whatsappConectado ? (
                <div className="space-y-1 text-emerald-400">
                  <CheckCircle2 size={36} className="mx-auto" />
                  <p className="text-sm font-bold">WhatsApp Conectado</p>
                  <p className="text-xs text-slate-400">{statusWhatsapp}</p>
                </div>
              ) : qrCodeSrc ? (
                <img
                  src={qrCodeSrc}
                  alt="QR Code WhatsApp"
                  className="w-48 h-48 rounded-lg bg-white p-2"
                />
              ) : null}

              {!whatsappConectado && (
                <p className="text-xs text-slate-300">{statusWhatsapp}</p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={carregandoQr}
                onClick={handleIniciarConexaoWhatsapp}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white flex items-center gap-1.5 transition cursor-pointer"
              >
                <RefreshCw size={14} />
                {carregandoQr ? "Atualizando..." : "Atualizar QR Code"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Criar e Enviar Promoção para Todos os Clientes */}
      {modalPromocaoAberto && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-navy-900 border border-navy-800 p-6 rounded-2xl w-full max-w-2xl relative shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setModalPromocaoAberto(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white font-bold cursor-pointer"
            >
              ✕
            </button>

            <div>
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Megaphone className="text-gold-500" size={22} /> Enviar Promoção
                para Clientes
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Use <span className="text-gold-400 font-semibold">{"{nome}"}</span>{" "}
                para personalizar com o primeiro nome de cada cliente.
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCanalPromocao("whatsapp")}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  canalPromocao === "whatsapp"
                    ? "bg-green-600 text-white"
                    : "bg-navy-800 text-slate-300 border border-navy-700"
                }`}
              >
                <Phone size={14} /> WhatsApp ({clientesComWhatsapp.length})
              </button>
              <button
                type="button"
                onClick={() => setCanalPromocao("email")}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  canalPromocao === "email"
                    ? "bg-gold-500 text-navy-900"
                    : "bg-navy-800 text-slate-300 border border-navy-700"
                }`}
              >
                <Mail size={14} /> E-mail ({clientesComEmail.length})
              </button>
            </div>

            {canalPromocao === "email" && (
              <div>
                <label className="text-xs text-slate-400">
                  Assunto do E-mail
                </label>
                <input
                  type="text"
                  value={assuntoPromocao}
                  onChange={(e) => setAssuntoPromocao(e.target.value)}
                  className="w-full mt-1 p-3 rounded-lg bg-navy-800 border border-navy-700 text-white text-sm outline-none focus:border-gold-500"
                />
              </div>
            )}

            <div>
              <label className="text-xs text-slate-400">
                Mensagem da Promoção
              </label>
              <textarea
                rows={4}
                value={mensagemPromocao}
                onChange={(e) => setMensagemPromocao(e.target.value)}
                className="w-full mt-1 p-3 rounded-lg bg-navy-800 border border-navy-700 text-white text-sm outline-none focus:border-gold-500"
              />
            </div>

            {canalPromocao === "whatsapp" ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>
                    Destinatários com WhatsApp ({clientesComWhatsapp.length})
                  </span>
                  <span>
                    Enviados nesta sessão: {enviadosNaSessao.length}/
                    {clientesComWhatsapp.length}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 bg-navy-950/60 border border-navy-800 p-3 rounded-xl">
                  <div className="text-xs text-slate-300">
                    Disparo automático em lote no back-end (Evolution API) com
                    intervalo entre mensagens.
                  </div>
                  <button
                    type="button"
                    disabled={
                      enviandoLote || clientesComWhatsapp.length === 0
                    }
                    onClick={handleEnviarLoteWhatsApp}
                    className="px-4 py-2 rounded-lg text-xs font-bold bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white flex items-center gap-1.5 transition cursor-pointer shrink-0"
                  >
                    <Send size={13} />
                    {enviandoLote
                      ? "Enviando lote..."
                      : `Enviar Lote (${clientesComWhatsapp.length})`}
                  </button>
                </div>

                {resumoLote && (
                  <div className="text-xs px-3.5 py-2.5 rounded-lg bg-navy-800 border border-gold-500/30 text-gold-300">
                    {resumoLote}
                  </div>
                )}

                <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                  {clientesComWhatsapp.length === 0 ? (
                    <p className="text-xs text-slate-500 italic py-4 text-center">
                      Nenhum cliente com WhatsApp cadastrado.
                    </p>
                  ) : (
                    clientesComWhatsapp.map((cliente) => {
                      const jaEnviou = enviadosNaSessao.includes(cliente.id);
                      return (
                        <div
                          key={cliente.id}
                          className="flex items-center justify-between gap-3 bg-navy-800/60 border border-navy-700 px-3.5 py-2.5 rounded-xl text-xs"
                        >
                          <div>
                            <p className="font-semibold text-white">
                              {cliente.nome}
                            </p>
                            <p className="text-slate-400">{cliente.whatsapp}</p>
                          </div>

                          <span
                            className={`px-3 py-1 rounded-lg font-bold flex items-center gap-1.5 ${
                              jaEnviou
                                ? "bg-emerald-950 text-emerald-400 border border-emerald-700/50"
                                : "bg-navy-900 text-slate-300 border border-navy-700"
                            }`}
                          >
                            {jaEnviou ? (
                              <>
                                <CheckCircle2 size={14} /> Enviado
                              </>
                            ) : (
                              <>Na fila do lote</>
                            )}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 pt-2">
                <span className="text-xs text-slate-400">
                  Abre o app de e-mail com {clientesComEmail.length} cliente(s)
                  em cópia oculta (CCO).
                </span>
                <button
                  type="button"
                  onClick={enviarPromocaoTodosEmail}
                  className="px-4 py-2.5 bg-gold-500 hover:bg-gold-600 text-navy-900 font-bold rounded-xl text-xs flex items-center gap-2 transition cursor-pointer"
                >
                  <Send size={14} /> Abrir E-mail para Todos
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Visualizar Serviços Contratados (Com Histórico Unificado) */}
      {modalHistoricoAberto && clienteSelecionado && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-navy-900 border border-navy-800 p-6 rounded-2xl w-full max-w-lg relative shadow-2xl">
            <button
              onClick={() => setModalHistoricoAberto(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white font-bold"
            >
              ✕
            </button>
            <h2 className="text-lg font-bold text-white mb-1 flex items-center gap-2">
              <Scissors className="text-gold-500" size={20} /> Histórico de
              Serviços
            </h2>
            <p className="text-xs text-slate-400 mb-4">
              Cliente:{" "}
              <span className="text-white font-semibold">
                {clienteSelecionado.nome}
              </span>
            </p>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {(() => {
                const historicoUnificado =
                  obterHistoricoUnificado(clienteSelecionado);
                return historicoUnificado.length === 0 ? (
                  <p className="text-xs text-slate-500 italic text-center py-6">
                    Nenhum serviço registrado no histórico deste cliente.
                  </p>
                ) : (
                  historicoUnificado.map((item, index) => (
                    <div
                      key={index}
                      className="bg-navy-800/60 p-3 rounded-lg border border-navy-700 text-xs flex justify-between items-center"
                    >
                      <div>
                        <p className="text-white font-medium text-sm">
                          {item.servico}
                        </p>
                        <p className="text-slate-400 flex items-center gap-1 mt-0.5">
                          <Calendar size={12} /> {item.data}
                        </p>
                      </div>
                      <span className="text-gold-400 font-bold">
                        {Number(item.valor || 0).toLocaleString("pt-BR", {
                          style: "currency",
                          currency: "BRL",
                        })}
                      </span>
                    </div>
                  ))
                );
              })()}
            </div>

            <button
              onClick={() => setModalHistoricoAberto(false)}
              className="w-full mt-5 py-2.5 bg-navy-800 hover:bg-navy-700 text-white font-semibold rounded-xl text-xs transition"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* MODAL: Adicionar Novo Cliente */}
      {modalAdicionarAberto && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-navy-900 border border-navy-800 p-6 rounded-2xl w-full max-w-md relative shadow-2xl">
            <button
              onClick={() => setModalAdicionarAberto(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white font-bold"
            >
              ✕
            </button>
            <h2 className="text-xl font-bold text-white mb-4">
              Adicionar Novo Cliente
            </h2>

            <form onSubmit={handleSalvarNovoCliente} className="space-y-4">
              <div>
                <label className="text-xs text-slate-400">Nome Completo</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Carlos Eduardo"
                  value={novoNome}
                  onChange={(e) => setNovoNome(e.target.value)}
                  className="w-full mt-1 p-3 rounded-lg bg-navy-800 border border-navy-700 text-white text-sm outline-none focus:border-gold-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">
                  WhatsApp (com DDD)
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: 11988887777"
                  value={novoWhatsapp}
                  onChange={(e) => setNovoWhatsapp(e.target.value)}
                  className="w-full mt-1 p-3 rounded-lg bg-navy-800 border border-navy-700 text-white text-sm outline-none focus:border-gold-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">E-mail</label>
                <input
                  type="email"
                  required
                  placeholder="Ex: carlos@email.com"
                  value={novoEmail}
                  onChange={(e) => setNovoEmail(e.target.value)}
                  className="w-full mt-1 p-3 rounded-lg bg-navy-800 border border-navy-700 text-white text-sm outline-none focus:border-gold-500"
                />
              </div>
              <button
                type="submit"
                disabled={salvandoCliente || !empresaId}
                className="w-full py-3 bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-navy-900 font-bold rounded-xl transition mt-2"
              >
                {salvandoCliente ? "Cadastrando..." : "Cadastrar Cliente"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Editar Cliente */}
      {modalEditarAberto && clienteSelecionado && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-navy-900 border border-navy-800 p-6 rounded-2xl w-full max-w-md relative shadow-2xl">
            <button
              onClick={() => setModalEditarAberto(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white font-bold"
            >
              ✕
            </button>
            <h2 className="text-xl font-bold text-white mb-4">
              Editar Cadastro do Cliente
            </h2>

            <form onSubmit={handleSalvarEdicao} className="space-y-4">
              <div>
                <label className="text-xs text-slate-400">Nome Completo</label>
                <input
                  type="text"
                  required
                  value={clienteSelecionado.nome}
                  onChange={(e) =>
                    setClienteSelecionado({
                      ...clienteSelecionado,
                      nome: e.target.value,
                    })
                  }
                  className="w-full mt-1 p-3 rounded-lg bg-navy-800 border border-navy-700 text-white text-sm outline-none focus:border-gold-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">
                  WhatsApp (com DDD)
                </label>
                <input
                  type="text"
                  required
                  value={clienteSelecionado.whatsapp}
                  onChange={(e) =>
                    setClienteSelecionado({
                      ...clienteSelecionado,
                      whatsapp: e.target.value,
                    })
                  }
                  className="w-full mt-1 p-3 rounded-lg bg-navy-800 border border-navy-700 text-white text-sm outline-none focus:border-gold-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">E-mail</label>
                <input
                  type="email"
                  required
                  value={clienteSelecionado.email}
                  onChange={(e) =>
                    setClienteSelecionado({
                      ...clienteSelecionado,
                      email: e.target.value,
                    })
                  }
                  className="w-full mt-1 p-3 rounded-lg bg-navy-800 border border-navy-700 text-white text-sm outline-none focus:border-gold-500"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 bg-gold-500 hover:bg-gold-600 text-navy-900 font-bold rounded-xl transition mt-2"
              >
                Salvar Alterações
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}