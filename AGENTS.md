# Orça — memória técnica

App de finanças pessoais em português (BRL). React 19 + Vite, JavaScript, estilos
inline. Dados em localStorage com autosave e sincronização opcional via Supabase.
Com as variáveis do Supabase, o app pede login por e-mail + código; sem elas, roda
offline e abre direto. O detalhe histórico está em `docs/ARQUITETURA-INTERNA.md`,
`README.md`, `ARCHITECTURE.md` e `DESIGN.md`.

## Comandos (rodar em `webapp/`)

```bash
npm run dev        # Vite com HMR
npm run test       # Vitest, uma vez
npm run test:watch # Vitest em watch
npm run lint       # ESLint 9
npm run build      # build de produção
npm run preview    # preview do build
npm run backup     # baixa events do Supabase (pede login/código)
```

Antes de terminar qualquer mudança: `npm test`, `npm run lint` e
`npm run build`. Publique, faça commit e faça push só quando o autor pedir.

## Mapa

- `src/main.jsx` → renderiza `Portao`.
- `src/Portao.jsx` — login por e-mail/código, `orca_sou_membro()`, aviso de
  endereço antigo e fallback offline.
- `src/App.jsx` — shell, navegação, FAB, botão `?` e modais.
- `src/hooks/useAppData.js` — estado, localStorage, fila, catch-up, realtime e
  valores calculados.
- `src/store/reducer.js` — `reduceD`, `applyRollover` e chaves de storage.
- `src/utils.js` — funções puras de cálculo e histórico.
- `src/lib/supabase.js` — cliente, sessão persistida e `supabaseReady`.
- `src/components/` — uma aba por arquivo, mais os modais.
- `scripts/backup.mjs` — dump da tabela `events`.
- `scripts/publicar-pages.sh` — deploy do autor (endereço novo + antigo).
- `supabase/schema.sql` / `002_login.sql` — tabela `events`, Realtime, RLS e
  `orca_membros`.

## Fórmulas que não podem mudar sem consulta

**Saldo livre**

```
bal + entradas do mês + ressarcimentos pendentes
− gastos fixos − parcelas futuras − reserva
− investAcumulado − objsSaved
= SALDO LIVRE
```

A dedução é `investAcumulado` (o pote acumulado), não `investGoal` (a meta do
mês). O rollover soma `investGoal` ao pote. Ressarcimentos só entram a partir do
mês seguinte ao cadastro; no rollover, os recebidos são removidos. `bal` é o
total em todas as contas, inclusive a reserva; `res` é uma marcação dentro desse
total e por isso é subtraído. A reserva não é conta fora do saldo.

**Home — Restante do Mês**

```
calcGoalsRemaining(cats, spent) = soma das metas − gastos registrados nas metas
```

Esse é o número grande da Home. É o restante do valor alocado às categorias (o
"livre"), **não** o saldo livre. Gastos nas categorias consomem as metas; não
mudam o saldo livre. Investimento, objetivos e não distribuído ficam à parte.
Extraordinários aparecem em "Fora do padrão" e não entram. Não redefina como
`saldo − monthTotal` nem subtraia `investGoal`/`objsMonthly`; isso já foi tentado
e não bateu com a soma das categorias.

**Gastos**

- `calcSpent` — metas: exclui extraordinários (`extra`), reembolsáveis
  (`reemb`) e investimento (`cat === -1`).
- `calcMonthTotal` — caixa da Análise: inclui extraordinários, mas não
  reembolsáveis nem investimento.
- `calcUnalloc` — `saldo − metas − investGoal − objsMonthly`; é o "disponível
  para alocar", não o número da Home.
- `ehExtraordinario` / `extrasDoMes` — regra única do extraordinário que conta
  (`extra && cat !== -1 && !reemb`), usada por `calcExtraTotal`, pelo total e
  pelo filtro "Extraordinários" do Histórico. No GastoModal, reembolsável e
  extraordinário são excludentes; com extraordinário ligado a observação vira
  "O que foi?".

## Event sourcing e sincronização

- Nunca altere o banco diretamente. Toda mudança de estado é um `case` novo no
  `reduceD` e vira um evento append-only.
- Nunca remova nem mude o significado de um `event_type` existente. Mudanças são
  aditivas; `default: return prev` faz clientes antigos ignorarem eventos novos.
- `SNAPSHOT_MONTHLY` é gravado depois do rollover. O payload já é o mês novo:
  `payload.lastMonth` é o mês que começa e as metas/reserva são as do mês que
  fechou. `histFromSnaps` usa `prevYM(payload.lastMonth)`. Snapshots v1.2+ têm
  `payload.hist` e são usados direto.
- `pickBaseline` prefere o maior `schemaVersion` e rejeita baseline com menos da
  metade das transações de um snapshot mais antigo. `mergeHist` aplica o piso
  `minM` para não criar meses fantasma.
- RLS: `002_login.sql` exige usuário autenticado e linha em `orca_membros`.
  `shouldCreateUser: false` impede cadastro sozinho. Não afrouxe as políticas
  para fazer um cliente funcionar; mudanças de acesso vão no SQL.
- O `catchUp` busca todos os snapshots, aplica eventos depois do baseline e
  depois a fila local. A fila local vence para não perder `DEL_TX` etc.

## Estado e rollover

- `D` é um objeto único: `bal`, `res`, `investGoal`, `investAcumulado`, `cats`,
  `txs`, `inc`, `fix`, `inst`, `recv`, `objs`, `calc`, `hist`, `lastMonth`,
  `schemaVersion`.
- `applyRollover` arquiva o mês em `D.hist` (metas, reserva, `bal`, pote, totais;
  cap 36), zera `bal`, limpa `calc`, remove `recv` recebidos, reseta os pendentes,
  soma `investGoal` ao pote e credita objetivos ainda não pagos. `paidYm` evita
  contar o mesmo aporte duas vezes.
- `D.objs`: `{ id, name, target, saved, monthly, paidYm }`; `monthly` é fluxo,
  `saved` é pote. `effectiveObjMonthly` ignora já pago/atingido.
- `tx.extra` existe; `UPD_TX` preserva a flag quando o payload antigo não a tem.
- `D.calc` é rascunho do mês (calculadora de saldo), não altera a fórmula.

## Convenções

- JavaScript, sem TypeScript.
- Texto de UI em português do Brasil; moeda via `BRL()`.
- Cálculo em funções puras no `utils.js`, testável sem React.
- Estilos inline; sem CSS framework. `index.css` só tem reset e animações.
- Nada de credenciais, `.env.local`, ids de família ou dados pessoais no source.
  O repositório é público; a `anon key` é pública por design.
- Não edite `../Apenas histórico/` nem os backups; são registros.
- A importação de JSON passa por `normalizarBackup`: metas ausentes viram 0,
  valores viram `Number` e lançamentos inválidos recusam o arquivo antes do
  `SNAPSHOT_MONTHLY`.
- A Home é simples: não acrescente texto explicativo embaixo do Restante do Mês
  nem mude a tela sem pedido. Informação extra vai para "Avançado" ou Análise.
  Os avisos de "a receber" e "aguardando ressarcimento" foram retirados do
  herói em 08/12/2026.
- Em dúvida de produto/UX, pergunte antes de codar.

## Estado atual e armadilhas

- Em 08/12/2026, `master` é a versão publicada (v1.3 + correção da Home).
- Existe uma worktree experimental do autor (fora deste repositório) com a
  Início avançada, a Análise e o MCP local de leitura. Em 08/12/2026 ela estava
  divergente e suja; o `HomeTab` de lá ainda usa a fórmula antiga. O MCP já foi
  corrigido: `resumo_mes` expõe `restante_das_metas` (o número da Home) e
  `saldo_livre_restante_no_caixa` (a conta antiga, separada). Não misture sem
  conferir.
- O MCP é somente leitura; o guia está em `mcp/README.md` naquela worktree. Use
  com autorização e avise quando dados pessoais forem para um modelo externo.
- O MCP depende de funções da worktree que ainda não estão no master
  (`calcTotFixDoMes`, `valorFixoDoMes`, `parcelasEmAberto`); não copie só a pasta
  `mcp/` para cá.
- O `CLAUDE.md` importa este arquivo com `@AGENTS.md`; o detalhe técnico longo
  está em `docs/ARQUITETURA-INTERNA.md`.
