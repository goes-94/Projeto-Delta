"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";

const PENDING_SIGNUP_KEY = "techlion_pending_signup";

export default function AssinaturaPage() {
  const [empresaId, setEmpresaId] = useState("");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);

    const empresaIdLimpo = empresaId.trim();
    const nomeLimpo = nome.trim();
    const emailLimpo = email.trim();

    if (!empresaIdLimpo || !nomeLimpo || !emailLimpo) {
      setErro("Preencha o ID da empresa, o nome e o e-mail.");
      return;
    }

    if (senha.length < 6) {
      setErro("A senha deve ter pelo menos 6 caracteres.");
      return;
    }

    if (senha !== confirmarSenha) {
      setErro("As senhas não conferem.");
      return;
    }

    setLoading(true);
    try {
      sessionStorage.setItem(
        PENDING_SIGNUP_KEY,
        JSON.stringify({
          empresaId: empresaIdLimpo,
          nome: nomeLimpo,
          email: emailLimpo,
          senha,
        })
      );

      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          empresaId: empresaIdLimpo,
          nome: nomeLimpo,
          email: emailLimpo,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Não foi possível iniciar o checkout.");
      }

      window.location.href = data.url;
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro inesperado.");
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-navy-950 text-neutral-100">
      <div className="w-full max-w-md rounded-xl border border-navy-800 bg-navy-900 p-6 shadow-2xl space-y-5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold-500/10 border border-gold-500/30 text-gold-400 text-xs font-medium mb-3">
            <Sparkles size={14} />
            <span>Os primeiros 7 dias são gratuitos</span>
          </div>
          <h1 className="text-xl font-semibold text-white">
            Criar Conta e Assinatura
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Preencha os dados da empresa e sua senha de acesso antes de ir para o checkout.
          </p>
        </div>

        <form onSubmit={handleCheckout} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              ID da Empresa
            </label>
            <input
              type="text"
              value={empresaId}
              onChange={(e) => setEmpresaId(e.target.value)}
              placeholder="ex: empresa_001"
              className="w-full rounded-lg border border-navy-700 bg-navy-800 px-3 py-2 text-sm text-white outline-none focus:border-gold-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Nome da Empresa ou Responsável
            </label>
            <input
              type="text"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Tech Lion Gestão"
              className="w-full rounded-lg border border-navy-700 bg-navy-800 px-3 py-2 text-sm text-white outline-none focus:border-gold-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              E-mail de Acesso
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contato@empresa.com.br"
              className="w-full rounded-lg border border-navy-700 bg-navy-800 px-3 py-2 text-sm text-white outline-none focus:border-gold-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Criar Senha
            </label>
            <input
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="Mínimo de 6 caracteres"
              className="w-full rounded-lg border border-navy-700 bg-navy-800 px-3 py-2 text-sm text-white outline-none focus:border-gold-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Confirmar Senha
            </label>
            <input
              type="password"
              value={confirmarSenha}
              onChange={(e) => setConfirmarSenha(e.target.value)}
              placeholder="Repita a senha"
              className="w-full rounded-lg border border-navy-700 bg-navy-800 px-3 py-2 text-sm text-white outline-none focus:border-gold-500"
              required
            />
          </div>

          {erro && (
            <p className="text-sm text-red-300 bg-red-950/50 border border-red-800/60 rounded-lg p-2.5">
              {erro}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-gold-500 hover:bg-gold-600 text-navy-950 font-bold disabled:opacity-50 py-2.5 text-sm transition cursor-pointer"
          >
            {loading
              ? "Redirecionando para o Stripe..."
              : "Continuar para Assinatura (7 dias grátis)"}
          </button>
        </form>

        <div className="pt-3 border-t border-navy-800 text-center">
          <Link
            href="/login"
            className="text-xs text-slate-400 hover:text-gold-400 transition"
          >
            Já tem conta? Fazer login
          </Link>
        </div>
      </div>
    </main>
  );
}