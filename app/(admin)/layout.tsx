"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/app/(admin)/context/AuthContext";
import Sidebar from "@/components/layout/Sidebar";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  // Rotas públicas que não devem passar pela guarda de autenticação do admin
  const isPublicRoute =
    pathname.startsWith("/portal") ||
    pathname === "/login" ||
    pathname.startsWith("/assinatura");

  useEffect(() => {
    if (isPublicRoute) return;

    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, isPublicRoute, router]);

  if (isPublicRoute) {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0f1e] flex items-center justify-center text-gold-500">
        Carregando Tech Lion...
      </div>
    );
  }

  if (!user) return null;

  // Painel Administrativo com Sidebar (apenas para rotas protegidas)
  return (
    <div className="flex min-h-screen bg-[#0a0f1e] text-white">
      <Sidebar />
      <main className="flex-1 p-8 overflow-y-auto">
        {children}
      </main>
    </div>
  );
}