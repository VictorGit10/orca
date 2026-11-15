# Arquitetura do Sistema: Orça

Este documento define as premissas fundamentais da arquitetura **Local-First** do
aplicativo. Qualquer modificação no código deve respeitar rigorosamente estes
pilares.

---

## 🏛️ Paradigma Principal

**Local-First + Event Sourcing + Snapshots Mensais**

Em vez de um CRUD tradicional que edita linhas em tabelas diversas, o sistema
funciona como um log de eventos sincronizado.

### 1. Local-First Otimista

Toda ação do usuário dispara um `dispatch` que:

- Atualiza o estado na memória (`React state`) instantaneamente.
- Salva o estado consolidado no `localStorage` (`STORAGE_KEY`).
- A interface **nunca** espera uma resposta do servidor para confirmar uma ação.

A única exceção é o **portão de entrada** (`src/Portao.jsx`): quando o Supabase
está configurado, o app espera a sessão do Supabase Auth e a resposta de
`orca_sou_membro()` antes de mostrar os dados. Depois do login, o resto continua
local-first.

### 2. Event Sourcing (Tabela Append-Only)

- Não salvamos "o saldo" no Supabase. Salvamos a **mudança**.
- Todas as alterações são enviadas como eventos para uma tabela única chamada
  `events`.
- Colunas principais: `event_type`, `payload` (JSONB), `device_ts` (timestamp do
  clique), `client_id` (aparelho) e `family_id` (grupo).
- A tabela só recebe `INSERT`. Não há `UPDATE` nem `DELETE` — nem no código, nem
  nas políticas de RLS. Apagar um gasto é inserir um evento `DEL_TX`.
- Eventos novos são aditivos: `ADD_OBJ`, `UPD_OBJ`, `DEL_OBJ` (objetivos de
  poupança), `MIG_RENAME_CAT` (migração de nome) e o campo `extra` nas
  transações. Clientes antigos ignoram eventos desconhecidos pelo `default`.

### 3. Sincronização e Fila Offline

- Alterações são armazenadas em uma fila local (`QUEUE_KEY` no localStorage).
- O `triggerSync` tenta despejar essa fila no Supabase em segundo plano.
- **Regra de UI:** o estado exibido é sempre a soma do que veio do servidor + o
  que ainda está na fila local esperando envio.
- No `catchUp`, a fila local é aplicada **por último**, para que ações ainda não
  sincronizadas (um `DEL_TX`, por exemplo) não sejam desfeitas pelo servidor.

### 4. Snapshots Mensais (Performance)

- Para evitar o reprocessamento de milhares de eventos antigos, usamos a virada
  de mês (`applyRollover`).
- O rollover gera um evento especial do tipo `SNAPSHOT_MONTHLY`, cujo payload é
  o estado inteiro.
- O app carrega o snapshot escolhido como baseline e aplica apenas os eventos
  que ocorreram **depois** dele.

> ⚠️ **Semântica do snapshot — a pegadinha central desta arquitetura.**
> O `SNAPSHOT_MONTHLY` é gravado *depois* do rollover. Ou seja, seu payload já é
> o estado do mês **novo**: `payload.lastMonth` é o mês que está começando e
> `payload.bal` já foi zerado. As metas e a reserva dentro dele, porém, são as
> que vigoravam no mês que **acabou de fechar**.
>
> Por isso `histFromSnaps` rotula cada snapshot com `prevYM(payload.lastMonth)`.
> Confundir os dois desloca todo o histórico em um mês.

- **Escolha do baseline (`pickBaseline`):** normalmente é o snapshot mais
  recente. Mas um aparelho que gravou um snapshot antes de terminar o catch-up
  produz um baseline incompleto, que "congela" o app num passado errado. Por
  isso um candidato é rejeitado quando um snapshot mais antigo tem mais que o
  dobro das transações dele.
- **Versão do snapshot (`schemaVersion`):** snapshots da v1.3+ carregam
  `schemaVersion: 2` e os campos novos (`objs`, `extra`, `fixTot`, `instMonth`,
  `incTot`). O `pickBaseline` prefere a maior versão. Um snapshot de cliente
  antigo não conhece esses campos e pode "sombra-los" se for o mais recente;
  por isso todos os aparelhos devem ser atualizados antes de usar objetivos e
  extraordinários. O `MIG_RENAME_CAT` se auto-corrige; `objs`/`extra` não.

### 5. Histórico Mensal (`D.hist`)

- `D.hist` guarda um registro por mês fechado:
  `{ m: 'YYYY-MM', cats: { catId: goal }, res, bal, inv }`.
- Existe porque **metas e reserva do passado não são reconstruíveis**: o log
  guarda a última alteração de cada uma, não o valor vigente em cada mês.
- O gasto por mês nunca entra no `hist` — ele é sempre recalculado a partir de
  `D.txs`, que nunca é podado.
- Snapshots da v1.2+ já carregam `hist` dentro do payload; os anteriores são
  reconstruídos pelo `histFromSnaps`.
- A partir da v1.3, cada registro de `hist` também guarda `fixTot`, `instMonth`
  e `incTot` (fixos, parcela do mês e entradas). Meses antigos não têm esses
  campos e a Análise mostra "—"; nada é inventado.

### 5.1 Objetivos de poupança e extraordinários

- `D.objs` guarda objetivos `{ id, name, target, saved, monthly, paidYm }`.
- O `monthly` é um compromisso de fluxo (como `investGoal`); o `saved` é um pote
  protegido (como `investAcumulado`). O rollover acumula o aporte, a menos que
  `paidYm` indique que ele já foi pago no mês; ao atingir o alvo, o aporte para.
- `tx.extra` marca gastos fora do padrão: entram no caixa/hero, mas ficam fora
  de `calcSpent`, das médias e das projeções. `calcMonthTotal` inclui;
  `calcMonthRecurring`/`calcExtraTotal` separam as visões.
- Nenhuma tabela nova é necessária: `objs` viaja no `SNAPSHOT_MONTHLY` e
  `extra` dentro do payload de `ADD_TX`/`UPD_TX`.

### 6. Multi-Usuário e Login (Realtime)

- O app assina `postgres_changes` da tabela `events` via WebSocket, filtrando
  pelo `family_id`.
- Eventos criados por outro dispositivo (`client_id` diferente) são aplicados ao
  estado local imediatamente.
- Antes do Realtime, o `src/Portao.jsx` garante que existe uma sessão e que o
  usuário está em `orca_membros`. Sem isso, o app nem abre o canal.

### 7. Modelo de Segurança

- A `anon key` é pública por design e fica visível no bundle. Quem protege a
  tabela é o RLS.
- O `schema.sql` é só o passo 1: cria a tabela e o Realtime, mas com políticas
  abertas. O `002_login.sql` é o passo 2 e **substitui** essas políticas.
- Depois do 002, `events` só aceita `SELECT` e `INSERT` de usuários
  `authenticated` cujo `family_id` esteja em `orca_minhas_familias()`. Essa
  função lê `orca_membros`, que mapeia `user_id` → `family_id`.
- `orca_sou_membro()` é a checagem do portão: sem uma linha em `orca_membros`,
  o app mostra "sem acesso" em vez de abrir os dados.
- O login é por e-mail + código (`signInWithOtp` + `verifyOtp`, PKCE). O app
  não cria contas (`shouldCreateUser: false`): a pessoa precisa existir no
  Supabase Auth e em `orca_membros`.
- O `family_id` continua separando famílias, mas não é mais segredo: ele vai no
  bundle. Use um UUID aleatório para evitar colisão e deixar o escopo claro.
- Não há políticas de `UPDATE` nem de `DELETE`: o log é append-only.
- Consequência prática: quem tem o link do site vê a tela de login, não os
  dados. Quem tem a `anon key` mas não é membro também não lê nem grava.

---

## 🗺️ Onde fica o quê

| Arquivo | Responsabilidade |
| --- | --- |
| `src/Portao.jsx` | Login por e-mail + código, checagem de `orca_membros` e aviso de endereço antigo |
| `src/store/reducer.js` | `reduceD` (o reducer), `applyRollover` e as chaves de storage |
| `src/hooks/useAppData.js` | Estado, sync, fila, catch-up e realtime |
| `src/lib/supabase.js` | Cliente Supabase, sessão persistida e a flag `supabaseReady` |
| `src/utils.js` | Funções puras de cálculo e de histórico |
| `src/components/AnaliseTab.jsx` | Shell de `Histórico | Planejar` |
| `src/components/AnaliseHistSection.jsx` | Histórico, saída do mês, top 5 e reserva |
| `src/components/AnalisePlanSection.jsx` | Projeção e objetivos de poupança |
| `src/components/` | Demais UI (uma aba por arquivo, mais os modais) |
| `supabase/schema.sql` | Passo 1: tabela `events`, Realtime e políticas abertas |
| `supabase/002_login.sql` | Passo 2: `orca_membros`, funções de acesso e RLS por membro |
| `scripts/publicar-pages.sh` | Publica o build com login no endereço novo e o aviso no antigo |

---

## 🚨 Regra de Ouro para Desenvolvimento

> **Nunca altere o banco de dados diretamente.**
> Qualquer mudança de estado deve ser implementada como um novo `case` no
> reducer (`src/store/reducer.js`), garantindo que a ação gere um evento
> rastreável que possa ser replicado em outros dispositivos.

Corolários:

- Nunca remova nem mude o significado de um `event_type` existente. O log tem
  eventos de meses atrás que ainda serão reproduzidos — mudanças precisam ser
  **aditivas**. O `default: return prev` garante que uma versão antiga do app
  ignore eventos que ainda não conhece em vez de quebrar.
- Toda lógica de cálculo mora em `src/utils.js`, como função pura e testável
  sem React.
- O RLS é a última linha de defesa: toda ação nova precisa funcionar para um
  membro autenticado, sem afrouxar as políticas. Mudanças de acesso vão no
  `002_login.sql`, nunca em um `GRANT` solto no `schema.sql`.
- Mudou o formato do estado? Incremente `SCHEMA_VERSION` em `utils.js`, inclua
  os campos no snapshot e atualize todos os aparelhos antes de usar o recurso.
  Snapshots de clientes antigos não conhecem os campos novos.
