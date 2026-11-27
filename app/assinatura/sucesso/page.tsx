"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { doc, setDoc, getFirestore } from "firebase/firestore";
import { auth } from "../../../firebaseConfig"; // Ajuste o caminho se necessário

const PENDING_SIGNUP_KEY = "techlion_pending_signup";

interface PendingSignup {
  empresaId: string;
  nome: string;
  email: string;
  senha: string;
}

function SucessoContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const sessionId = searchParams.get("session_id");

  const [empresaId, setEmpresaId] = useState("");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senhaManual, setSenhaManual] = useState("");
  const [precisaSenhaManual, setPrecisaSenhaManual] = useState(false);

  const [statusMsg, setStatusMsg] = useState("Validando sua assinatura...");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function concluirCadastro(params: {
    empId: string;
    nomeEmpresa: string;
    emailUsuario: string;
    senhaUsuario: string;
  }) {
    setSalvando(true);
    setErro(null);
    setStatusMsg("Criando sua conta de acesso e vinculando à empresa...");

    try {
      const db = getFirestore(auth.app);
      let uid = "";

      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          params.emailUsuario,
          params.senhaUsuario
        );
        uid = cred.user.uid;
      } catch (authErr: any) {
        if (authErr?.code === "auth/email-already-in-use") {
          const cred = await signInWithEmailAndPassword(
            auth,
            params.emailUsuario,
            params.senhaUsuario
          );
          uid = cred.user.uid;
        } else {
          throw authErr;
        }
      }

      if (uid) {
        await setDoc(
          doc(db, "usuarios", uid),
          {
            uid,
            empresaId: params.empId,
            email: params.emailUsuario,
            nome: params.nomeEmpresa,
            role: "admin",
            atualizadoEm: new Date().toISOString(),
          },
          { merge: true }
        );
      }

      if (params.empId) {
        await setDoc(
          doc(db, "empresas", params.empId),
          {
            ...(params.nomeEmpresa ? { nome: params.nomeEmpresa } : {}),
            ...(params.emailUsuario ? { email: params.emailUsuario } : {}),
            ...(uid ? { uidAdmin: uid } : {}),
            atualizadoEm: new Date().toISOString(),
          },
          { merge: true }
        );
      }

      sessionStorage.removeItem(PENDING_SIGNUP_KEY);
      setStatusMsg("Tudo pronto! Redirecionando para o painel...");
      router.push("/");
    } catch (err: any) {
      console.error(err);
      setErro(
        err?.message ||
          "Não foi possível concluir a criação da conta. Verifique e tente novamente."
      );
      setSalvando(false);
    }
  }

  useEffect(() => {
    let ativo = true;

    async function iniciar() {
      if (!sessionId) {
        if (ativo) {
          setErro("Sessão de checkout não informada.");
          setStatusMsg("");
        }
        return;
      }

      try {
        const res = await fetch(
          `/api/stripe/session-status?session_id=${encodeURIComponent(sessionId)}`
        );
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Falha ao validar sessão no Stripe.");
        }

        const empId = data.empresaId || "";
        const nomeEmp = data.nome || "";
        const emailCli = data.email || "";

        if (!ativo) return;
        setEmpresaId(empId);
        setNome(nomeEmp);
        setEmail(emailCli);

        const rawPending = sessionStorage.getItem(PENDING_SIGNUP_KEY);
        if (rawPending) {
          const pending: PendingSignup = JSON.parse(rawPending);
          if (pending.senha && pending.email === emailCli) {
            await concluirCadastro({
              empId: empId || pending.empresaId,
              nomeEmpresa: nomeEmp || pending.nome,
              emailUsuario: emailCli,
              senhaUsuario: pending.senha,
            });
            return;
          }
        }

        setStatusMsg("Assinatura confirmada! Defina sua senha para acessar.");
        setPrecisaSenhaManual(true);
      } catch (err) {
        if (ativo) {
          setErro(
            err instanceof Error ? err.message : "Erro ao confirmar assinatura."
          );
          setStatusMsg("");
        }
      }
    }

    iniciar();
    return () => {
      ativo = false;
    };
  }, [sessionId]);

  async function handleFormSenha(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !empresaId) {
      setErro("Dados da empresa ou e-mail não encontrados na sessão.");
      return;
    }
    if (senhaManual.length < 6) {
      setErro("A senha deve ter pelo menos 6 caracteres.");
      return;
    }

    await concluirCadastro({
      empId: empresaId,
      nomeEmpresa: nome,
      emailUsuario: email,
      senhaUsuario: senhaManual,
    });
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-navy-950 text-neutral-100">
      <div className="w-full max-w-md rounded-xl border border-navy-800 bg-navy-900 p-6 shadow-2xl space-y-4 text-center">
        <h1 className="text-xl font-bold text-gold-400">
          Assinatura Confirmada
        </h1>

        {statusMsg && !erro && (
          <p className="text-sm text-slate-300">{statusMsg}</p>
        )}

        {erro && (
          <div className="text-sm text-red-300 bg-red-950/50 border border-red-800/60 rounded-lg p-3">
            {erro}
          </div>
        )}

        {precisaSenhaManual && (
          <form onSubmit={handleFormSenha} className="space-y-3 text-left pt-2">
            <p className="text-xs text-slate-400">
              E-mail: <strong className="text-white">{email}</strong> | Empresa:{" "}
              <strong className="text-white">{empresaId}</strong>
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Crie sua Senha
              </label>
              <input
                type="password"
                value={senhaManual}
                onChange={(e) => setSenhaManual(e.target.value)}
                placeholder="Mínimo de 6 caracteres"
                required
                className="w-full rounded-lg border border-navy-700 bg-navy-800 px-3 py-2 text-sm text-white outline-none focus:border-gold-500"
              />
            </div>
            <button
              type="submit"
              disabled={salvando}
              className="w-full rounded-lg bg-gold-500 hover:bg-gold-600 text-navy-950 font-bold py-2.5 text-sm transition disabled:opacity-50"
            >
              {salvando ? "Finalizando..." : "Criar Conta e Acessar Painel"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function AssinaturaSucessoPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center p-6 bg-navy-950 text-slate-300">
          Carregando confirmação...
        </main>
      }
    >
      <SucessoContent />
    </Suspense>
  );
}