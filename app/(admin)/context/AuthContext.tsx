"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, User, signOut } from "firebase/auth";
import { doc, getDoc, getFirestore } from "firebase/firestore";
import { auth } from "../../../firebaseConfig"; // Ajuste o caminho se necessário
import { useRouter, usePathname } from "next/navigation";

interface AuthContextType {
  user: User | null;
  empresaId: string | null;
  loading: boolean;
  empresaLoading: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  empresaId: null,
  loading: true,
  empresaLoading: true,
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [empresaId, setEmpresaId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [empresaLoading, setEmpresaLoading] = useState(true);

  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setLoading(false);

      const isPublicRoute =
        pathname === "/login" ||
        pathname?.startsWith("/portal") ||
        pathname?.startsWith("/assinatura");

      if (!currentUser) {
        setEmpresaId(null);
        setEmpresaLoading(false);

        if (!isPublicRoute) {
          router.push("/login");
        }
        return;
      }

      // Usuário autenticado: busca o vínculo em usuarios/{uid}
      setEmpresaLoading(true);
      try {
        const db = getFirestore(auth.app);
        const snap = await getDoc(doc(db, "usuarios", currentUser.uid));
        const data = snap.exists() ? snap.data() : null;
        const vinculoEmpresaId =
          typeof data?.empresaId === "string" && data.empresaId.trim()
            ? data.empresaId.trim()
            : null;

        setEmpresaId(vinculoEmpresaId);
      } catch (err) {
        console.error("Erro ao buscar empresaId em usuarios/{uid}:", err);
        setEmpresaId(null);
      } finally {
        setEmpresaLoading(false);
      }

      if (pathname === "/login") {
        router.push("/");
      }
    });

    return () => unsubscribe();
  }, [pathname, router]);

  const logout = async () => {
    await signOut(auth);
    setEmpresaId(null);
    router.push("/login");
  };

  return (
    <AuthContext.Provider
      value={{ user, empresaId, loading, empresaLoading, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);