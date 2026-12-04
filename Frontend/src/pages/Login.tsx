import { useState, type FormEvent } from "react";
import { useAuth } from "../auth/useAuth";
import { api, mensagemDeErro } from "../services/Api";

export function Login() {
  const { entrar } = useAuth();
  const [modoCadastro, setModoCadastro] = useState(false);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [nome, setNome] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [cadastroEnviado, setCadastroEnviado] = useState(false);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!email.trim() || !senha) return;

    setEnviando(true);
    setErro(null);
    try {
      if (modoCadastro) {
        await api.post("/auth/cadastro", { nome, email: email.trim(), senha });
        setCadastroEnviado(true);
      } else {
        await entrar(email.trim(), senha);
      }
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  }

  function alternarModo() {
    setModoCadastro((atual) => !atual);
    setErro(null);
    setCadastroEnviado(false);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-sidebar p-6">
      <form
        onSubmit={enviar}
        className="flex w-full max-w-sm flex-col gap-4 rounded-xl bg-white p-8 shadow-xl"
      >
        <img src="/images/logo.png" alt="UtilGás" className="mx-auto mb-2 h-12 w-auto" />
        <h1 className="text-center text-lg font-bold text-neutral-900">
          {modoCadastro ? "Solicitar acesso" : "Entrar no sistema"}
        </h1>

        {cadastroEnviado ? (
          <div className="space-y-4 text-center">
            <p role="status" className="rounded-md bg-green-50 px-3 py-3 text-sm text-green-800">
              Cadastro recebido. Aguarde a aprovação de um administrador para acessar o sistema.
            </p>
            <button
              type="button"
              onClick={alternarModo}
              className="w-full rounded-md bg-sidebar py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sidebar-ativo"
            >
              Voltar para entrar
            </button>
          </div>
        ) : (
          <>
            {modoCadastro && (
              <label className="flex flex-col gap-1 text-sm font-medium text-neutral-700">
                Nome completo
                <input
                  type="text"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={120}
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="rounded-md border border-neutral-300 px-3 py-2 font-normal outline-none focus-visible:ring-2 focus-visible:ring-verde-painel"
                />
              </label>
            )}

            <label className="flex flex-col gap-1 text-sm font-medium text-neutral-700">
              E-mail
              <input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rounded-md border border-neutral-300 px-3 py-2 font-normal outline-none focus-visible:ring-2 focus-visible:ring-verde-painel"
              />
            </label>

            <label className="flex flex-col gap-1 text-sm font-medium text-neutral-700">
              Senha
              <input
                type="password"
                autoComplete={modoCadastro ? "new-password" : "current-password"}
                minLength={modoCadastro ? 6 : undefined}
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="rounded-md border border-neutral-300 px-3 py-2 font-normal outline-none focus-visible:ring-2 focus-visible:ring-verde-painel"
              />
            </label>

            {erro && (
              <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                {erro}
              </p>
            )}

            <button
              type="submit"
              disabled={enviando}
              className="rounded-md bg-sidebar py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sidebar-ativo disabled:opacity-60"
            >
              {enviando
                ? modoCadastro
                  ? "Enviando..."
                  : "Entrando..."
                : modoCadastro
                  ? "Solicitar acesso"
                  : "Entrar"}
            </button>
            <button
              type="button"
              onClick={alternarModo}
              className="text-sm font-medium text-sidebar underline-offset-2 hover:underline"
            >
              {modoCadastro ? "Já tenho acesso" : "Criar cadastro"}
            </button>
          </>
        )}
      </form>
    </main>
  );
}
