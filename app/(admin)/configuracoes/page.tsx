"use client";

import { useEffect, useState } from "react";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../../firebaseConfig";
import { useAuth } from "../context/AuthContext";
import { Settings, Store, Clock, Bell, Save } from "lucide-react";

interface ConfigEmpresa {
  nomeEmpresa: string;
  cnpj: string;
  telefone: string;
  email: string;
  endereco: string;
  horarioAbertura: string;
  horarioFechamento: string;
  notifWhatsapp: boolean;
  notifEmail: boolean;
}

const CONFIG_PADRAO: ConfigEmpresa = {
  nomeEmpresa: "",
  cnpj: "",
  telefone: "",
  email: "",
  endereco: "",
  horarioAbertura: "09:00",
  horarioFechamento: "20:00",
  notifWhatsapp: true,
  notifEmail: false,
};

export default function ConfiguracoesPage() {
  const { user, empresaId, empresaLoading } = useAuth();

  const [config, setConfig] = useState<ConfigEmpresa>(CONFIG_PADRAO);
  const [abaAtiva, setAbaAtiva] = useState<"geral" | "horarios" | "notificacoes">("geral");
  const [carregandoDados, setCarregandoDados] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let ativo = true;

    async function carregarConfiguracoesEmpresa() {
      if (empresaLoading) return;

      if (!user || !empresaId) {
        if (ativo) {
          setConfig(CONFIG_PADRAO);
          setCarregandoDados(false);
        }
        return;
      }

      if (ativo) setCarregandoDados(true);

      try {
        const empresaRef = doc(db, "empresas", empresaId);
        const snap = await getDoc(empresaRef);

        if (!ativo) return;

        if (snap.exists()) {
          const data = snap.data();
          setConfig({
            nomeEmpresa: data.nomeEmpresa || data.nome || "",
            cnpj: data.cnpj || "",
            telefone: data.telefone || "",
            email: data.email || user.email || "",
            endereco: data.endereco || "",
            horarioAbertura: data.horarioAbertura || "09:00",
            horarioFechamento: data.horarioFechamento || "20:00",
            notifWhatsapp:
              typeof data.notifWhatsapp === "boolean" ? data.notifWhatsapp : true,
            notifEmail:
              typeof data.notifEmail === "boolean" ? data.notifEmail : false,
          });
        } else {
          setConfig({
            ...CONFIG_PADRAO,
            email: user.email || "",
          });
        }
      } catch (error) {
        console.error("Erro ao carregar configurações da empresa:", error);
      } finally {
        if (ativo) setCarregandoDados(false);
      }
    }

    carregarConfiguracoesEmpresa();

    return () => {
      ativo = false;
    };
  }, [user, empresaId, empresaLoading]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user || !empresaId) {
      alert("Nenhuma empresa vinculada a este usuário para salvar as configurações.");
      return;
    }

    setSalvando(true);

    try {
      const empresaRef = doc(db, "empresas", empresaId);
      await setDoc(
        empresaRef,
        {
          nome: config.nomeEmpresa,
          nomeEmpresa: config.nomeEmpresa,
          cnpj: config.cnpj,
          telefone: config.telefone,
          email: config.email,
          endereco: config.endereco,
          horarioAbertura: config.horarioAbertura,
          horarioFechamento: config.horarioFechamento,
          notifWhatsapp: config.notifWhatsapp,
          notifEmail: config.notifEmail,
          atualizadoPorUid: user.uid,
          atualizadoEm: serverTimestamp(),
        },
        { merge: true }
      );

      alert("Configurações salvas com sucesso!");
    } catch (error) {
      console.error("Erro ao salvar configurações:", error);
      alert("Erro ao salvar configurações. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Cabeçalho */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Settings className="text-gold-500" size={28} />
            Configurações do Sistema
          </h1>
          <p className="text-slate-400">
            Gerencie as preferências gerais e operacionais do seu estabelecimento.
          </p>
        </div>
      </div>

      {!empresaLoading && !empresaId && (
        <div className="bg-amber-950/40 border border-amber-700/50 text-amber-300 p-4 rounded-xl text-sm">
          Nenhuma empresa vinculada a este usuário ainda.
        </div>
      )}

      {/* Navegação por Abas */}
      <div className="flex border-b border-navy-800 gap-4">
        <button
          type="button"
          onClick={() => setAbaAtiva("geral")}
          className={`pb-3 px-2 font-medium text-sm flex items-center gap-2 border-b-2 transition-all ${
            abaAtiva === "geral"
              ? "border-gold-500 text-gold-500"
              : "border-transparent text-slate-400 hover:text-white"
          }`}
        >
          <Store size={18} /> Dados da Empresa
        </button>
        <button
          type="button"
          onClick={() => setAbaAtiva("horarios")}
          className={`pb-3 px-2 font-medium text-sm flex items-center gap-2 border-b-2 transition-all ${
            abaAtiva === "horarios"
              ? "border-gold-500 text-gold-500"
              : "border-transparent text-slate-400 hover:text-white"
          }`}
        >
          <Clock size={18} /> Horários
        </button>
        <button
          type="button"
          onClick={() => setAbaAtiva("notificacoes")}
          className={`pb-3 px-2 font-medium text-sm flex items-center gap-2 border-b-2 transition-all ${
            abaAtiva === "notificacoes"
              ? "border-gold-500 text-gold-500"
              : "border-transparent text-slate-400 hover:text-white"
          }`}
        >
          <Bell size={18} /> Notificações
        </button>
      </div>

      {/* Conteúdo do Formulário */}
      <form
        onSubmit={handleSubmit}
        className="bg-navy-900 border border-navy-800 p-6 rounded-xl space-y-6"
      >
        {empresaLoading || carregandoDados ? (
          <p className="text-slate-400 text-sm py-4">
            Carregando configurações da empresa...
          </p>
        ) : (
          <>
            {/* ABA 1: GERAL */}
            {abaAtiva === "geral" && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-white mb-4">
                  Informações do Estabelecimento
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Nome do Negócio
                    </label>
                    <input
                      type="text"
                      value={config.nomeEmpresa}
                      onChange={(e) =>
                        setConfig({ ...config, nomeEmpresa: e.target.value })
                      }
                      placeholder="Ex: Tech Lion Studio"
                      className="w-full p-2.5 rounded bg-navy-800 border border-navy-700 text-white focus:border-gold-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      CNPJ / CPF
                    </label>
                    <input
                      type="text"
                      value={config.cnpj}
                      onChange={(e) =>
                        setConfig({ ...config, cnpj: e.target.value })
                      }
                      placeholder="00.000.000/0001-00"
                      className="w-full p-2.5 rounded bg-navy-800 border border-navy-700 text-white focus:border-gold-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Telefone Comercial
                    </label>
                    <input
                      type="text"
                      value={config.telefone}
                      onChange={(e) =>
                        setConfig({ ...config, telefone: e.target.value })
                      }
                      placeholder="(11) 99999-9999"
                      className="w-full p-2.5 rounded bg-navy-800 border border-navy-700 text-white focus:border-gold-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      E-mail de Contato
                    </label>
                    <input
                      type="email"
                      value={config.email}
                      onChange={(e) =>
                        setConfig({ ...config, email: e.target.value })
                      }
                      placeholder="contato@suaempresa.com"
                      className="w-full p-2.5 rounded bg-navy-800 border border-navy-700 text-white focus:border-gold-500 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Endereço Completo
                  </label>
                  <input
                    type="text"
                    value={config.endereco}
                    onChange={(e) =>
                      setConfig({ ...config, endereco: e.target.value })
                    }
                    placeholder="Rua Principal, 100 - Cidade, UF"
                    className="w-full p-2.5 rounded bg-navy-800 border border-navy-700 text-white focus:border-gold-500 outline-none"
                  />
                </div>
              </div>
            )}

            {/* ABA 2: HORÁRIOS */}
            {abaAtiva === "horarios" && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-white mb-4">
                  Expediente de Atendimento
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Horário de Abertura
                    </label>
                    <input
                      type="time"
                      value={config.horarioAbertura}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          horarioAbertura: e.target.value,
                        })
                      }
                      className="w-full p-2.5 rounded bg-navy-800 border border-navy-700 text-white focus:border-gold-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Horário de Fechamento
                    </label>
                    <input
                      type="time"
                      value={config.horarioFechamento}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          horarioFechamento: e.target.value,
                        })
                      }
                      className="w-full p-2.5 rounded bg-navy-800 border border-navy-700 text-white focus:border-gold-500 outline-none"
                    />
                  </div>
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  Estes horários servem como base para a escala e marcação de
                  novos agendamentos.
                </p>
              </div>
            )}

            {/* ABA 3: NOTIFICAÇÕES */}
            {abaAtiva === "notificacoes" && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-white mb-4">
                  Preferências de Alertas
                </h2>

                <div className="space-y-3">
                  <label className="flex items-center gap-3 p-3 bg-navy-800/60 border border-navy-700 rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.notifWhatsapp}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          notifWhatsapp: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-gold-500 rounded"
                    />
                    <div>
                      <p className="text-sm font-medium text-white">
                        Lembretes via WhatsApp
                      </p>
                      <p className="text-xs text-slate-400">
                        Enviar confirmações e lembretes automáticos para os
                        clientes.
                      </p>
                    </div>
                  </label>

                  <label className="flex items-center gap-3 p-3 bg-navy-800/60 border border-navy-700 rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.notifEmail}
                      onChange={(e) =>
                        setConfig({ ...config, notifEmail: e.target.checked })
                      }
                      className="w-4 h-4 accent-gold-500 rounded"
                    />
                    <div>
                      <p className="text-sm font-medium text-white">
                        Notificações por E-mail
                      </p>
                      <p className="text-xs text-slate-400">
                        Receber relatórios diários de fechamento e comissões no
                        e-mail.
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            )}
          </>
        )}

        {/* Botão de Salvar */}
        <div className="pt-4 border-t border-navy-800 flex justify-end">
          <button
            type="submit"
            disabled={salvando || empresaLoading || carregandoDados || !empresaId}
            className="bg-gold-500 hover:bg-gold-600 text-navy-900 px-6 py-2.5 rounded-lg font-semibold flex items-center gap-2 transition-all disabled:opacity-50"
          >
            <Save size={18} />
            {salvando ? "Salvando..." : "Salvar Alterações"}
          </button>
        </div>
      </form>
    </div>
  );
}